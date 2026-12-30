import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { getSession } from "@/lib/session";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import {
  PERMISSAO_DIPS,
  PERMISSAO_DOP,
  normalizeDiretoriaEscopo,
  resolvePermissaoDiretoria,
  resolveDiretoriaAccess,
  canAccessDiretoriaEscopo,
} from "@/lib/diretorias-permissoes";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

function getStrictDiretoriaAccess(access) {
  return resolveDiretoriaAccess({
    [PERMISSAO_DIPS]: hasPermission(access, PERMISSAO_DIPS, { strict: true }),
    [PERMISSAO_DOP]: hasPermission(access, PERMISSAO_DOP, { strict: true }),
  });
}


function normalizePermissaoId(input) {
  if (!input || typeof input !== "string") return "";
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_.-]/g, "_")
    .replace(/_+/g, "_");
}

// GET /api/gerencia/usuarios/grupos-acesso/catalogo-permissoes
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: "gerencia-usuarios-grupos-acesso",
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

    const dirAccess = getStrictDiretoriaAccess(auth.access);

    const snap = await adminDb.collection("permissoes_sistema").get();
    const permissoes = [];

    snap.forEach((doc) => {
      const data = doc.data();
      const diretoria = resolvePermissaoDiretoria(doc.id, data);
      if (!canAccessDiretoriaEscopo(diretoria, dirAccess)) return;

      permissoes.push({
        id: doc.id,
        descricao: data.descricao || "",
        categoria: data.categoria || "Geral",
        diretoria,
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
      });
    });

    permissoes.sort((a, b) => {
      const catComp = a.categoria.localeCompare(b.categoria, "pt-BR");
      if (catComp !== 0) return catComp;
      return a.id.localeCompare(b.id, "pt-BR");
    });

    return NextResponse.json({
      success: true,
      permissoes,
      total: permissoes.length,
    });
  } catch (error) {
    console.error("Erro ao listar catálogo de permissões:", error);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Falha interna ao consultar permissões." },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/usuarios/grupos-acesso/catalogo-permissoes
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    // Alterar o catálogo exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios-grupos-acesso",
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

    const dirAccess = getStrictDiretoriaAccess(auth.access);
    const body = await request.json();

    // Cadastro individual de permissão
    const rawId = body?.id;
    const descricao = body?.descricao?.trim?.() || "";
    const categoria = body?.categoria?.trim?.() || "Geral";
    const diretoria = normalizeDiretoriaEscopo(body?.diretoria);

    const id = normalizePermissaoId(rawId);

    if (!id || id.length < 2) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error:
            "O identificador (ID) da permissão deve conter pelo menos 2 caracteres válidos (ex.: criar_usuario).",
        },
        { status: 400 }
      );
    }

    if (!descricao || descricao.length < 3) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error:
            "A descrição da permissão deve conter pelo menos 3 caracteres explicando o que o usuário pode fazer.",
        },
        { status: 400 }
      );
    }

    if (!diretoria) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error:
            "Selecione a diretoria da permissão (Inteligência/DIPS, Operação/DOP ou Ambas).",
        },
        { status: 400 }
      );
    }

    if (!canAccessDiretoriaEscopo(diretoria, dirAccess)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui permissão para cadastrar permissões nesta diretoria.",
        },
        { status: 403 }
      );
    }

    const docRef = adminDb.collection("permissoes_sistema").doc(id);
    const docSnap = await docRef.get();

    if (docSnap.exists) {
      return NextResponse.json(
        {
          code: "ALREADY_EXISTS",
          error: `A permissão com o identificador "${id}" já está cadastrada no sistema.`,
        },
        { status: 409 }
      );
    }

    const novaPermissao = {
      id,
      descricao,
      categoria,
      diretoria,
      criadoEm: Timestamp.now(),
      atualizadoEm: Timestamp.now(),
    };

    await docRef.set(novaPermissao);

    await auditLog("permissao_sistema_criada", {
      ip,
      criadoPorUid: session.uid,
      permissaoId: id,
      descricao,
      categoria,
      diretoria,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Permissão cadastrada com sucesso no catálogo do sistema.",
        permissao: {
          id,
          descricao,
          categoria,
          diretoria,
          criadoEm: novaPermissao.criadoEm.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro ao cadastrar permissão no catálogo:", error);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Falha interna ao cadastrar permissão." },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/usuarios/grupos-acesso/catalogo-permissoes?id=...
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    // Alterar o catálogo exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios-grupos-acesso",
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

    const dirAccess = getStrictDiretoriaAccess(auth.access);

    const { searchParams } = new URL(request.url);
    const id = normalizePermissaoId(searchParams.get("id"));

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador (ID) é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection("permissoes_sistema").doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Permissão não encontrada no catálogo." },
        { status: 404 }
      );
    }

    const existingDiretoria = resolvePermissaoDiretoria(id, docSnap.data());
    if (!canAccessDiretoriaEscopo(existingDiretoria, dirAccess)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui permissão para remover permissões desta diretoria.",
        },
        { status: 403 }
      );
    }

    await docRef.delete();

    await auditLog("permissao_sistema_removida", {
      ip,
      removidoPorUid: session.uid,
      permissaoId: id,
    });

    return NextResponse.json({
      success: true,
      message: `Permissão "${id}" removida com sucesso do catálogo.`,
      id,
    });
  } catch (error) {
    console.error("Erro ao remover permissão do catálogo:", error);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Falha interna ao excluir permissão." },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/usuarios/grupos-acesso/catalogo-permissoes
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    // Alterar o catálogo exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios-grupos-acesso",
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

    const dirAccess = getStrictDiretoriaAccess(auth.access);

    const body = await request.json();
    const id = normalizePermissaoId(body?.id);
    const descricao = body?.descricao?.trim?.() || "";
    const categoria = body?.categoria?.trim?.() || "Geral";

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador (ID) é obrigatório." },
        { status: 400 }
      );
    }

    if (!descricao) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Descrição da permissão é obrigatória." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection("permissoes_sistema").doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Permissão não encontrada no catálogo." },
        { status: 404 }
      );
    }

    const existingData = docSnap.data() || {};
    const existingDiretoria = resolvePermissaoDiretoria(id, existingData);
    if (!canAccessDiretoriaEscopo(existingDiretoria, dirAccess)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui permissão para editar permissões desta diretoria.",
        },
        { status: 403 }
      );
    }

    const nextDiretoria =
      body?.diretoria !== undefined
        ? normalizeDiretoriaEscopo(body.diretoria)
        : existingDiretoria;

    if (!nextDiretoria) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error:
            "Selecione uma diretoria válida (Inteligência/DIPS, Operação/DOP ou Ambas).",
        },
        { status: 400 }
      );
    }

    if (!canAccessDiretoriaEscopo(nextDiretoria, dirAccess)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui permissão para atribuir permissões a esta diretoria.",
        },
        { status: 403 }
      );
    }

    await docRef.update({
      descricao,
      categoria,
      diretoria: nextDiretoria,
      atualizadoEm: Timestamp.now(),
    });

    await auditLog("permissao_sistema_editada", {
      ip,
      editadoPorUid: session.uid,
      permissaoId: id,
      descricao,
      categoria,
      diretoria: nextDiretoria,
    });

    return NextResponse.json({
      success: true,
      message: "Permissão atualizada com sucesso.",
      permissao: { id, descricao, categoria, diretoria: nextDiretoria },
    });
  } catch (error) {
    console.error("Erro ao atualizar permissão do catálogo:", error);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Falha interna ao atualizar permissão." },
      { status: 500 }
    );
  }
}

