import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const TIPOS_VALIDOS = ["base", "migracao", "reset_config"];
const TIPOS_ALTERACAO_VALIDOS = ["add", "alt", "cancel"];

function sanitizeAlteracoes(alteracoes) {
  if (!Array.isArray(alteracoes)) return [];

  return alteracoes
    .map((item) => {
      const descricao =
        typeof item?.descricao === "string" ? item.descricao.trim() : "";
      const pagina =
        typeof item?.pagina === "string" ? item.pagina.trim() : "";
      const tipo = TIPOS_ALTERACAO_VALIDOS.includes(item?.tipo)
        ? item.tipo
        : "alt";

      return {
        descricao,
        pagina,
        tipo,
      };
    })
    .filter((a) => a.descricao.length > 0);
}

function sanitizePublicoAlvo(publicoAlvo) {
  if (!Array.isArray(publicoAlvo)) return ["todos"];
  const filtered = publicoAlvo
    .map((g) => (typeof g === "string" ? g.trim() : ""))
    .filter((g) => g.length > 0);

  return filtered.length > 0 ? filtered : ["todos"];
}

// GET /api/gerencia/changelogs -> Lista changelogs, grupos de acesso e última versão
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-changelogs", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const [changelogsSnap, gruposSnap, userSnap] = await Promise.all([
      adminDb.collection("changelogs").get(),
      adminDb.collection("grupos_acesso").get(),
      adminDb.collection("usuarios").doc(auth.access.uid).get(),
    ]);

    const gruposAcesso = [];
    const gruposMap = new Map();
    gruposSnap.forEach((doc) => {
      const data = doc.data();
      const obj = {
        id: doc.id,
        nome: data.nome || "Grupo sem nome",
        tipo: data.tipo || "interno",
        diretoria: data.diretoria || "",
      };
      gruposAcesso.push(obj);
      gruposMap.set(doc.id, obj.nome);
    });

    const changelogs = [];
    changelogsSnap.forEach((doc) => {
      const data = doc.data();
      const rawPublico = Array.isArray(data.publicoAlvo)
        ? data.publicoAlvo
        : ["todos"];

      const publicoNomes = rawPublico.includes("todos")
        ? ["Todos os Grupos"]
        : rawPublico.map((id) => gruposMap.get(id) || id);

      const rawVistoPor = Array.isArray(data.vistoPor) ? data.vistoPor : [];
      const vistoPor = rawVistoPor.map((v) => ({
        uid: v?.uid || "",
        nome: v?.nome || "Colaborador",
        data: v?.data?.toDate
          ? v.data.toDate().toISOString()
          : typeof v?.data === "string"
          ? v.data
          : null,
      }));

      changelogs.push({
        id: doc.id,
        autorNome: data.autorNome || "Colaborador",
        autorUid: data.autorUid || "",
        titulo: data.titulo || "",
        versao: data.versao || "1.0.0",
        versaoNumero: typeof data.versaoNumero === "number" ? data.versaoNumero : 0,
        tipoIncremento: data.tipoIncremento || "simples",
        tipo: TIPOS_VALIDOS.includes(data.tipo) ? data.tipo : "base",
        publicoAlvo: rawPublico,
        publicoAlvoNomes: publicoNomes,
        alteracoes: Array.isArray(data.alteracoes) ? data.alteracoes : [],
        vistoPor,
        dataCriacao: data.dataCriacao?.toDate
          ? data.dataCriacao.toDate().toISOString()
          : data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
      });
    });

    // Ordena do mais recente para o mais antigo por data de criação
    changelogs.sort((a, b) => {
      const dataA = a.dataCriacao ? new Date(a.dataCriacao).getTime() : 0;
      const dataB = b.dataCriacao ? new Date(b.dataCriacao).getTime() : 0;
      return dataB - dataA;
    });

    // Identifica a última versão registrada
    const ultimaVersao = changelogs.length > 0 ? changelogs[0].versao : "1.0.0";

    const userData = userSnap.exists ? userSnap.data() : {};
    const usuarioNome = userData.nome || "Colaborador";

    return NextResponse.json({
      changelogs,
      gruposAcesso,
      ultimaVersao,
      usuarioAtual: {
        uid: auth.access.uid,
        nome: usuarioNome,
      },
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[GERENCIA_CHANGELOGS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar lista de changelogs.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/changelogs -> Cadastra um novo changelog
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia-changelogs",
      acao: "gerenciar_changelogs",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const {
      titulo,
      versao,
      versaoNumero,
      tipoIncremento,
      tipo,
      publicoAlvo,
      alteracoes,
    } = body ?? {};

    if (typeof titulo !== "string" || !titulo.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Título obrigatório",
          error: "Informe o título descritivo do changelog.",
        },
        { status: 400 }
      );
    }

    if (typeof versao !== "string" || !versao.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Versão obrigatória",
          error: "Informe o número da versão do changelog.",
        },
        { status: 400 }
      );
    }

    const normalizedTipo = TIPOS_VALIDOS.includes(tipo) ? tipo : "base";
    const sanitizedAlteracoes = sanitizeAlteracoes(alteracoes);
    if (sanitizedAlteracoes.length === 0) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Alterações necessárias",
          error: "Adicione ao menos uma alteração detalhada para este changelog.",
        },
        { status: 400 }
      );
    }

    const sanitizedPublico = sanitizePublicoAlvo(publicoAlvo);

    // Carrega o nome do autor do banco de dados
    const userSnap = await adminDb.collection("usuarios").doc(auth.access.uid).get();
    const autorNome = userSnap.exists && userSnap.data()?.nome
      ? userSnap.data().nome.trim()
      : "Colaborador";

    const dataCriacao = Timestamp.now();

    const parsedVersaoNumero =
      typeof versaoNumero === "number" && !isNaN(versaoNumero)
        ? versaoNumero
        : parseInt(versao.replace(/[^0-9]/g, ""), 10) || 1;

    const docData = {
      titulo: titulo.trim(),
      versao: versao.trim(),
      versaoNumero: parsedVersaoNumero,
      tipoIncremento: typeof tipoIncremento === "string" ? tipoIncremento : "simples",
      tipo: normalizedTipo,
      autorNome,
      autorUid: auth.access.uid,
      publicoAlvo: sanitizedPublico,
      alteracoes: sanitizedAlteracoes,
      vistoPor: [],
      dataCriacao,
      criadoEm: dataCriacao,
    };

    const docRef = await adminDb.collection("changelogs").add(docData);

    await auditLog("changelog_criado", {
      ip,
      criadoPorUid: auth.access.uid,
      autorNome,
      changelogId: docRef.id,
      versao: docData.versao,
      titulo: docData.titulo,
      tipo: docData.tipo,
      qtdAlteracoes: docData.alteracoes.length,
    });

    return NextResponse.json(
      {
        success: true,
        changelog: {
          id: docRef.id,
          ...docData,
          dataCriacao: dataCriacao.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[GERENCIA_CHANGELOGS_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao cadastrar changelog",
        error: "Não foi possível registrar o changelog.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/changelogs -> Edita um changelog existente
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia-changelogs",
      acao: "gerenciar_changelogs",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const {
      id,
      titulo,
      versao,
      versaoNumero,
      tipoIncremento,
      tipo,
      publicoAlvo,
      alteracoes,
    } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do changelog obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection("changelogs").doc(id.trim());
    const existing = await docRef.get();
    if (!existing.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro de changelog não encontrado." },
        { status: 404 }
      );
    }

    const updatePayload = {
      ...(typeof titulo === "string" && titulo.trim()
        ? { titulo: titulo.trim() }
        : {}),
      ...(typeof versao === "string" && versao.trim()
        ? { versao: versao.trim() }
        : {}),
      ...(typeof versaoNumero === "number" ? { versaoNumero } : {}),
      ...(typeof tipoIncremento === "string" ? { tipoIncremento } : {}),
      ...(TIPOS_VALIDOS.includes(tipo) ? { tipo } : {}),
      ...(Array.isArray(publicoAlvo)
        ? { publicoAlvo: sanitizePublicoAlvo(publicoAlvo) }
        : {}),
      ...(Array.isArray(alteracoes)
        ? { alteracoes: sanitizeAlteracoes(alteracoes) }
        : {}),
      atualizadoEm: Timestamp.now(),
    };

    await docRef.update(updatePayload);

    await auditLog("changelog_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      changelogId: id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GERENCIA_CHANGELOGS_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar changelog",
        error: "Não foi possível salvar as alterações.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/changelogs -> Remove um changelog
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia-changelogs",
      acao: "gerenciar_changelogs",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { id } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do changelog obrigatório." },
        { status: 400 }
      );
    }

    await adminDb.collection("changelogs").doc(id.trim()).delete();

    await auditLog("changelog_removido", {
      ip,
      removidoPorUid: auth.access.uid,
      changelogId: id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GERENCIA_CHANGELOGS_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao excluir changelog",
        error: "Não foi possível remover o registro.",
      },
      { status: 500 }
    );
  }
}

