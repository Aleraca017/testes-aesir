import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { getSession } from "@/lib/session";
import { authorize } from "@/lib/authorize";
import { invalidateAccessCache } from "@/lib/access";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

function sanitizePermissoesMap(input) {
  const result = {};
  if (!input) return result;

  if (input && typeof input === "object" && !Array.isArray(input)) {
    for (const [key, val] of Object.entries(input)) {
      const id = typeof key === "string" ? key.trim() : "";
      if (id && id.length <= 80 && typeof val === "boolean") {
        result[id] = val;
      }
    }
  }
  return result;
}

// PATCH /api/gerencia/usuarios/grupos-acesso/permissoes-usuario
// Salva no documento do usuário em Firestore coleção 'usuarios' o mapa de permissões: { [id]: boolean }
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    // Alterar permissões exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios",
      acao: "gerenciar_permissoes",
      request,
    });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { uid, permissoes } = body ?? {};

    if (!uid || typeof uid !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "UID do usuário é obrigatório." },
        { status: 400 }
      );
    }

    // Evita autoelevação: quem não é administrador não altera as próprias permissões
    if (uid === session.uid && !auth.access.isAdmin) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não pode alterar as suas próprias permissões.",
        },
        { status: 403 }
      );
    }

    const userDocRef = adminDb.collection("usuarios").doc(uid);
    const snap = await userDocRef.get();

    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Usuário não encontrado no Firestore." },
        { status: 404 }
      );
    }

    // Só aceita ids existentes no catálogo (permissoes_sistema) ou IDs padrão do sistema
    const catalogSnap = await adminDb.collection("permissoes_sistema").get();
    const IDS_PADRAO = new Set([
      "criar_usuario",
      "editar_usuario",
      "bloquear_usuarios",
      "excluir_usuario",
      "gerenciar_permissoes",
      "gerenciar_diretoria",
      "gerenciar_equipes",
      "gerenciar_solicitacoes",
      "gerenciar_clientes",
      "gerenciar_changelogs",
      "gerenciar_escalas",
    ]);
    const idsValidos = new Set([
      ...catalogSnap.docs.map((d) => d.id),
      ...IDS_PADRAO,
    ]);
    const sanitizedPermissoes = {};
    for (const [key, value] of Object.entries(sanitizePermissoesMap(permissoes))) {
      if (idsValidos.has(key)) sanitizedPermissoes[key] = value;
    }

    // update() substitui o mapa inteiro (set+merge manteria chaves antigas)
    await userDocRef.update({
      permissoes: sanitizedPermissoes,
      atualizadoEm: Timestamp.now(),
    });

    // Invalida o cache de permissões para surtir efeito imediato
    invalidateAccessCache(uid);

    const totalHabilitadas = Object.values(sanitizedPermissoes).filter(Boolean).length;

    await auditLog("usuario_permissoes_atualizadas", {
      ip,
      atualizadoPorUid: session.uid,
      alvoUid: uid,
      totalHabilitadas,
    });

    return NextResponse.json({
      success: true,
      uid,
      permissoes: sanitizedPermissoes,
      totalHabilitadas,
    });
  } catch (error) {
    console.error("[PERMISSOES_USUARIO_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao salvar permissões",
        error: "Não foi possível atualizar as permissões do usuário.",
      },
      { status: 500 }
    );
  }
}

