import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { getSession } from "@/lib/session";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const PERMISSOES_SUGERIDAS = [
  {
    id: "criar_usuario",
    descricao: "Criar e cadastrar novos colaboradores no sistema",
    categoria: "Usuários",
  },
  {
    id: "editar_usuario",
    descricao: "Editar informações de perfil, cargo e dados de usuários",
    categoria: "Usuários",
  },
  {
    id: "bloquear_usuarios",
    descricao: "Bloquear ou desbloquear o acesso de usuários ao sistema",
    categoria: "Usuários",
  },
  {
    id: "excluir_usuario",
    descricao: "Excluir ou desativar contas de colaboradores e clientes",
    categoria: "Usuários",
  },
  {
    id: "gerenciar_permissoes",
    descricao: "Alterar grupos de acesso e permissões individuais de usuários",
    categoria: "Usuários",
  },
  {
    id: "gerenciar_clientes",
    descricao: "Criar, editar e excluir clientes do sistema",
    categoria: "Clientes",
  },
  {
    id: "gerenciar_changelogs",
    descricao: "Criar, editar e excluir registros de changelogs e versionamento",
    categoria: "Changelogs",
  },
  {
    id: "gerenciar_escalas",
    descricao: "Criar, editar, configurar e excluir escalas de trabalho",
    categoria: "Escalas",
  },
];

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
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    const auth = await authorize({ rota: "gerencia-usuarios" });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const snap = await adminDb.collection("permissoes_sistema").get();
    const permissoes = [];

    snap.forEach((doc) => {
      const data = doc.data();
      permissoes.push({
        id: doc.id,
        descricao: data.descricao || "",
        categoria: data.categoria || "Geral",
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
      });
    });

    // Garante que permissões fundamentais estejam disponíveis no catálogo
    const idsGarantidos = [
      "bloquear_usuarios",
      "gerenciar_diretoria",
      "gerenciar_equipes",
      "gerenciar_solicitacoes",
      "gerenciar_clientes",
      "gerenciar_changelogs",
      "gerenciar_escalas",
    ];
    for (const reqId of idsGarantidos) {
      if (!permissoes.some((p) => p.id === reqId)) {
        const item = PERMISSOES_SUGERIDAS.find((p) => p.id === reqId);
        if (item) {
          await adminDb.collection("permissoes_sistema").doc(item.id).set(
            {
              id: item.id,
              descricao: item.descricao,
              categoria: item.categoria,
              criadoEm: Timestamp.now(),
              atualizadoEm: Timestamp.now(),
            },
            { merge: true }
          );
          permissoes.push({
            id: item.id,
            descricao: item.descricao,
            categoria: item.categoria,
            criadoEm: new Date().toISOString(),
          });
        }
      }
    }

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

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    // Alterar o catálogo exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios",
      acao: "gerenciar_permissoes",
    });
    if (!auth.ok) return auth.response;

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

    // Ação especial: Semear permissões sugeridas
    if (body?.action === "seed_default") {
      const batch = adminDb.batch();
      let inseridos = 0;

      for (const item of PERMISSOES_SUGERIDAS) {
        const ref = adminDb.collection("permissoes_sistema").doc(item.id);
        const docSnap = await ref.get();
        if (!docSnap.exists) {
          batch.set(ref, {
            id: item.id,
            descricao: item.descricao,
            categoria: item.categoria,
            criadoEm: Timestamp.now(),
            atualizadoEm: Timestamp.now(),
          });
          inseridos++;
        }
      }

      if (inseridos > 0) {
        await batch.commit();
        await auditLog("catalogo_permissoes_semeado", {
          ip,
          criadoPorUid: session.uid,
          totalInseridos: inseridos,
        });
      }

      return NextResponse.json({
        success: true,
        message: `${inseridos} permissões sugeridas foram adicionadas com sucesso.`,
        inseridos,
      });
    }

    // Cadastro individual de permissão
    const rawId = body?.id;
    const descricao = body?.descricao?.trim?.() || "";
    const categoria = body?.categoria?.trim?.() || "Geral";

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
    });

    return NextResponse.json(
      {
        success: true,
        message: "Permissão cadastrada com sucesso no catálogo do sistema.",
        permissao: {
          id,
          descricao,
          categoria,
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

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    // Alterar o catálogo exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios",
      acao: "gerenciar_permissoes",
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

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

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    // Alterar o catálogo exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios",
      acao: "gerenciar_permissoes",
    });
    if (!auth.ok) return auth.response;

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

    await docRef.update({
      descricao,
      categoria,
      atualizadoEm: Timestamp.now(),
    });

    await auditLog("permissao_sistema_editada", {
      ip,
      editadoPorUid: session.uid,
      permissaoId: id,
      descricao,
      categoria,
    });

    return NextResponse.json({
      success: true,
      message: "Permissão atualizada com sucesso.",
      permissao: { id, descricao, categoria },
    });
  } catch (error) {
    console.error("Erro ao atualizar permissão do catálogo:", error);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Falha interna ao atualizar permissão." },
      { status: 500 }
    );
  }
}

