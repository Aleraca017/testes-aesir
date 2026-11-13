import { NextResponse } from "next/server";
import { centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

// GET /api/gerencia/dop/padroes-arquivamento
// Lista documentos da coleção 'arquivamento_opcoes' (db 'centrais') com ativo !== false
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-dop", request });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error:
            "Serviço de banco de dados ('centrais') indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const snap = await centraisDb.collection("arquivamento_opcoes").get();
    const padroes = [];

    snap.forEach((doc) => {
      const data = doc.data() || {};
      // Exibimos apenas os ativos true (ou que ainda não foram inativados via soft delete)
      if (data.ativo === false) return;

      const criadoEmIso = data.criadoEm?.toDate
        ? data.criadoEm.toDate().toISOString()
        : typeof data.criadoEm === "string"
        ? data.criadoEm
        : null;

      padroes.push({
        id: doc.id,
        titulo: data.titulo || "",
        descricao: data.descricao || "",
        aprovado: data.aprovado !== false, // true para aprovados, false para sugestões
        ativo: true,
        registradoPorEmail: data.registradoPorEmail || "",
        registradoPorNome: data.registradoPorNome || "",
        criadoEm: criadoEmIso,
      });
    });

    padroes.sort((a, b) => {
      const dateA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const dateB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return dateB - dateA;
    });

    return NextResponse.json({
      padroes,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error(
      "[PADROES_ARQUIVAMENTO_GET]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar padrões de arquivamento.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/dop/padroes-arquivamento
// Cria novo documento em 'arquivamento_opcoes' com:
// criadoEm (timestamp), descricao (string), registradoPorEmail (string),
// registradoPorNome (string), aprovado (boolean), titulo (string), ativo (boolean)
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
      rota: "gerencia-dop",
      acao: "gerenciar_padrao_arquivamento",
      strict: true,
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

    if (!centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error:
            "Serviço de banco de dados ('centrais') indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { titulo, descricao, aprovado } = body ?? {};

    if (
      typeof titulo !== "string" ||
      !titulo.trim() ||
      typeof descricao !== "string" ||
      !descricao.trim()
    ) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Campos obrigatórios",
          error: "Preencha o título e a descrição do padrão de arquivamento.",
        },
        { status: 400 }
      );
    }

    const criadoEm = Timestamp.now();
    const docData = {
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      aprovado: aprovado === false ? false : true,
      ativo: true,
      registradoPorEmail: session.email || "",
      registradoPorNome: session.name || "Usuário",
      criadoEm,
    };

    const docRef = await centraisDb
      .collection("arquivamento_opcoes")
      .add(docData);

    await auditLog("dop_padrao_arquivamento_criado", {
      ip,
      criadoPorUid: session.uid,
      padraoId: docRef.id,
      titulo: docData.titulo,
      aprovado: docData.aprovado,
    });

    return NextResponse.json(
      {
        success: true,
        padrao: {
          id: docRef.id,
          ...docData,
          criadoEm: criadoEm.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "[PADROES_ARQUIVAMENTO_POST]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar o padrão de arquivamento.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/dop/padroes-arquivamento
// Suporta:
// - Soft delete: { id, ativo: false }
// - Aprovação de sugestão ou edição: { id, aprovado: true, titulo?, descricao? }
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
      rota: "gerencia-dop",
      acao: "gerenciar_padrao_arquivamento",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error:
            "Serviço de banco de dados ('centrais') indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { id, ativo, aprovado, titulo, descricao } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador obrigatório." },
        { status: 400 }
      );
    }

    const docRef = centraisDb
      .collection("arquivamento_opcoes")
      .doc(id.trim());
    const snap = await docRef.get();

    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro não encontrado." },
        { status: 404 }
      );
    }

    const updatePayload = {};
    if (typeof ativo === "boolean") {
      updatePayload.ativo = ativo;
    }
    if (typeof aprovado === "boolean") {
      updatePayload.aprovado = aprovado;
    }
    if (typeof titulo === "string" && titulo.trim()) {
      updatePayload.titulo = titulo.trim();
    }
    if (typeof descricao === "string" && descricao.trim()) {
      updatePayload.descricao = descricao.trim();
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Nenhuma alteração informada." },
        { status: 400 }
      );
    }

    await docRef.update(updatePayload);

    await auditLog("dop_padrao_arquivamento_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      padraoId: id.trim(),
      ...updatePayload,
    });

    return NextResponse.json({
      success: true,
      id: id.trim(),
      ...updatePayload,
    });
  } catch (error) {
    console.error(
      "[PADROES_ARQUIVAMENTO_PATCH]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar o registro.",
      },
      { status: 500 }
    );
  }
}

