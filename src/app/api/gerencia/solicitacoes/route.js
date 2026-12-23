import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  sanitizeTrilhaStatus,
  sanitizeTiposConclusaoSubstatus,
} from "@/lib/solicitacao-trilha";

const TIPOS_RESPOSTA_VALIDOS = ["texto_curto", "texto_longo", "data", "link"];

const CRITICIDADES_VALIDAS = ["baixa", "media", "alta", "critica"];

const CONSIDERACAO_FINANCEIRA_OPCOES = ["inicio", "fim"];

function sanitizeConsideracaoFinanceira(valor) {
  return CONSIDERACAO_FINANCEIRA_OPCOES.includes(valor) ? valor : "inicio";
}

const RESOURCES_DISPONIVEIS = [
  "mapaInterativo",
  "yggdrasil",
  "checklistInicial",
  "estadoCidade",
];

function sanitizeResources(resources) {
  const result = {};
  for (const key of RESOURCES_DISPONIVEIS) {
    result[key] = Boolean(resources?.[key]);
  }
  return result;
}

function sanitizeChecklist(checklist) {
  if (!Array.isArray(checklist)) return [];

  return checklist
    .map((bloco, blocoIdx) => {
      const id =
        typeof bloco?.id === "string" && bloco.id.trim()
          ? bloco.id.trim()
          : `bloco_${blocoIdx + 1}`;
      const titulo =
        typeof bloco?.titulo === "string" ? bloco.titulo.trim() : "";
      const criticidade = CRITICIDADES_VALIDAS.includes(bloco?.criticidade)
        ? bloco.criticidade
        : "media";

      const perguntas = Array.isArray(bloco?.perguntas)
        ? bloco.perguntas
            .map((p, pIdx) => {
              const pId =
                typeof p?.id === "string" && p.id.trim()
                  ? p.id.trim()
                  : `perg_${blocoIdx + 1}_${pIdx + 1}`;
              const pTitulo =
                typeof p?.titulo === "string" ? p.titulo.trim() : "";
              const pCrit = CRITICIDADES_VALIDAS.includes(p?.criticidade)
                ? p.criticidade
                : "media";
              const pObrig = Boolean(p?.obrigatorio);

              return {
                id: pId,
                titulo: pTitulo,
                criticidade: pCrit,
                obrigatorio: pObrig,
                ordem: pIdx + 1,
              };
            })
            .filter((p) => p.titulo.length > 0)
            .map((p, idx) => ({ ...p, ordem: idx + 1 }))
        : [];

      return {
        id,
        titulo,
        criticidade,
        ordem: blocoIdx + 1,
        perguntas,
      };
    })
    .filter((b) => b.titulo.length > 0 || b.perguntas.length > 0)
    .map((b, idx) => ({
      ...b,
      titulo: b.titulo || `Bloco ${idx + 1}`,
      ordem: idx + 1,
    }));
}

function sanitizePerguntas(perguntas) {
  if (!Array.isArray(perguntas)) return [];

  return perguntas
    .map((p) => {
      const titulo = typeof p?.titulo === "string" ? p.titulo.trim() : "";
      const obrigatorio = Boolean(p?.obrigatorio);
      const tipoResposta = TIPOS_RESPOSTA_VALIDOS.includes(p?.tipoResposta)
        ? p.tipoResposta
        : "texto_curto";

      return {
        titulo,
        tipoResposta,
        obrigatorio,
      };
    })
    .filter((p) => p.titulo.length > 0);
}

function sanitizeTiposConclusao(tipos) {
  if (!Array.isArray(tipos)) return [];
  return tipos
    .map((t) => (typeof t === "string" ? t.trim() : ""))
    .filter((t) => t.length > 0);
}

// GET /api/gerencia/solicitacoes -> Lista todas as configurações de solicitações
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-solicitacoes", request });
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

    const snap = await adminDb.collection("config_solicitacoes").get();
    const solicitacoes = [];

    snap.forEach((doc) => {
      const data = doc.data();
      const tiposConclusao = Array.isArray(data.tiposConclusao)
        ? data.tiposConclusao
        : [];
      const trilhaStatus = sanitizeTrilhaStatus(data.trilhaStatus);
      solicitacoes.push({
        id: doc.id,
        nome: data.nome || "",
        descricao: data.descricao || "",
        perguntas: Array.isArray(data.perguntas) ? data.perguntas : [],
        tiposConclusao,
        tiposConclusaoSubstatus: sanitizeTiposConclusaoSubstatus(
          data.tiposConclusaoSubstatus,
          tiposConclusao,
          trilhaStatus
        ),
        resources: sanitizeResources(data.resources),
        checklist: sanitizeChecklist(data.checklist),
        trilhaStatus,
        slaPadrao: typeof data.slaPadrao === "number" ? data.slaPadrao : 0,
        valorPadrao: typeof data.valorPadrao === "number" ? data.valorPadrao : 0,
        consideracaoFinanceira: sanitizeConsideracaoFinanceira(
          data.consideracaoFinanceira
        ),
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
      });
    });

    // Ordena alfabeticamente por nome
    solicitacoes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      solicitacoes,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[GERENCIA_SOLICITACOES_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao listar configurações de solicitações.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/solicitacoes -> Cria uma nova configuração de solicitação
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
      rota: "gerencia-solicitacoes",
      acao: "gerenciar_solicitacoes",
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
      nome,
      descricao,
      perguntas,
      tiposConclusao,
      tiposConclusaoSubstatus,
      resources,
      checklist,
      trilhaStatus,
      slaPadrao,
      valorPadrao,
      consideracaoFinanceira,
    } = body ?? {};

    if (typeof nome !== "string" || !nome.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Nome obrigatório",
          error: "Informe o nome da solicitação para continuar.",
        },
        { status: 400 }
      );
    }

    const normalizedNome = nome.trim();
    const normalizedDescricao =
      typeof descricao === "string" ? descricao.trim() : "";
    const parsedSla = parseInt(slaPadrao, 10);
    const normalizedSla = isNaN(parsedSla) || parsedSla < 0 ? 0 : parsedSla;
    const parsedValor = parseInt(valorPadrao, 10);
    const normalizedValor = isNaN(parsedValor) || parsedValor < 0 ? 0 : parsedValor;
    const normalizedConsideracaoFinanceira = sanitizeConsideracaoFinanceira(
      consideracaoFinanceira
    );
    const sanitizedPerguntas = sanitizePerguntas(perguntas);
    const sanitizedTiposConclusao = sanitizeTiposConclusao(tiposConclusao);
    const sanitizedResources = sanitizeResources(resources);
    const sanitizedChecklist = sanitizedResources.checklistInicial
      ? sanitizeChecklist(checklist)
      : [];
    const sanitizedTrilhaStatus = sanitizeTrilhaStatus(trilhaStatus);
    const sanitizedTiposConclusaoSubstatus = sanitizeTiposConclusaoSubstatus(
      tiposConclusaoSubstatus,
      sanitizedTiposConclusao,
      sanitizedTrilhaStatus
    );

    if (Boolean(trilhaStatus?.ativa) && sanitizedTrilhaStatus.etapas.length < 2) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Trilha incompleta",
          error:
            "Para ativar a trilha personalizada, adicione pelo menos uma etapa com substatus preenchido após 'Pendente'.",
        },
        { status: 400 }
      );
    }

    const criadoEm = Timestamp.now();
    const docData = {
      nome: normalizedNome,
      descricao: normalizedDescricao,
      perguntas: sanitizedPerguntas,
      tiposConclusao: sanitizedTiposConclusao,
      tiposConclusaoSubstatus: sanitizedTiposConclusaoSubstatus,
      resources: sanitizedResources,
      checklist: sanitizedChecklist,
      trilhaStatus: sanitizedTrilhaStatus,
      slaPadrao: normalizedSla,
      valorPadrao: normalizedValor,
      consideracaoFinanceira: normalizedConsideracaoFinanceira,
      criadoEm,
    };

    const docRef = await adminDb.collection("config_solicitacoes").add(docData);

    await auditLog("solicitacao_config_criada", {
      ip,
      criadoPorUid: auth.access.uid,
      solicitacaoId: docRef.id,
      nome: normalizedNome,
      qtdPerguntas: sanitizedPerguntas.length,
      qtdTiposConclusao: sanitizedTiposConclusao.length,
      qtdBlocosChecklist: sanitizedChecklist.length,
      trilhaStatusAtiva: sanitizedTrilhaStatus.ativa,
      qtdEtapasTrilha: sanitizedTrilhaStatus.etapas.length,
      resources: sanitizedResources,
      slaPadrao: normalizedSla,
      valorPadrao: normalizedValor,
      consideracaoFinanceira: normalizedConsideracaoFinanceira,
    });

    return NextResponse.json(
      {
        success: true,
        solicitacao: {
          id: docRef.id,
          nome: normalizedNome,
          descricao: normalizedDescricao,
          perguntas: sanitizedPerguntas,
          tiposConclusao: sanitizedTiposConclusao,
          tiposConclusaoSubstatus: sanitizedTiposConclusaoSubstatus,
          resources: sanitizedResources,
          checklist: sanitizedChecklist,
          trilhaStatus: sanitizedTrilhaStatus,
          slaPadrao: normalizedSla,
          valorPadrao: normalizedValor,
          consideracaoFinanceira: normalizedConsideracaoFinanceira,
          criadoEm: criadoEm.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[GERENCIA_SOLICITACOES_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao cadastrar",
        error: "Não foi possível concluir o cadastro da solicitação.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/solicitacoes -> Atualiza uma configuração existente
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
      rota: "gerencia-solicitacoes",
      acao: "gerenciar_solicitacoes",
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
      nome,
      descricao,
      perguntas,
      tiposConclusao,
      tiposConclusaoSubstatus,
      resources,
      checklist,
      trilhaStatus,
      slaPadrao,
      valorPadrao,
      consideracaoFinanceira,
    } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador obrigatório." },
        { status: 400 }
      );
    }

    if (typeof nome !== "string" || !nome.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Nome obrigatório",
          error: "O nome da solicitação é obrigatório.",
        },
        { status: 400 }
      );
    }

    const parsedSla = parseInt(slaPadrao, 10);
    const normalizedSla = isNaN(parsedSla) || parsedSla < 0 ? 0 : parsedSla;
    const parsedValor = parseInt(valorPadrao, 10);
    const normalizedValor = isNaN(parsedValor) || parsedValor < 0 ? 0 : parsedValor;
    const normalizedConsideracaoFinanceira = sanitizeConsideracaoFinanceira(
      consideracaoFinanceira
    );
    const sanitizedPerguntas = sanitizePerguntas(perguntas);
    const sanitizedTiposConclusao = sanitizeTiposConclusao(tiposConclusao);
    const sanitizedResources = sanitizeResources(resources);
    const sanitizedChecklist = sanitizedResources.checklistInicial
      ? sanitizeChecklist(checklist)
      : [];
    const sanitizedTrilhaStatus = sanitizeTrilhaStatus(trilhaStatus);
    const sanitizedTiposConclusaoSubstatus = sanitizeTiposConclusaoSubstatus(
      tiposConclusaoSubstatus,
      sanitizedTiposConclusao,
      sanitizedTrilhaStatus
    );

    if (Boolean(trilhaStatus?.ativa) && sanitizedTrilhaStatus.etapas.length < 2) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Trilha incompleta",
          error:
            "Para ativar a trilha personalizada, adicione pelo menos uma etapa com substatus preenchido após 'Pendente'.",
        },
        { status: 400 }
      );
    }

    const updatePayload = {
      nome: nome.trim(),
      descricao: typeof descricao === "string" ? descricao.trim() : "",
      perguntas: sanitizedPerguntas,
      tiposConclusao: sanitizedTiposConclusao,
      tiposConclusaoSubstatus: sanitizedTiposConclusaoSubstatus,
      resources: sanitizedResources,
      checklist: sanitizedChecklist,
      trilhaStatus: sanitizedTrilhaStatus,
      slaPadrao: normalizedSla,
      valorPadrao: normalizedValor,
      consideracaoFinanceira: normalizedConsideracaoFinanceira,
      atualizadoEm: Timestamp.now(),
    };

    await adminDb.collection("config_solicitacoes").doc(id).update(updatePayload);

    await auditLog("solicitacao_config_atualizada", {
      ip,
      atualizadoPorUid: auth.access.uid,
      solicitacaoId: id,
      nome: updatePayload.nome,
      trilhaStatusAtiva: sanitizedTrilhaStatus.ativa,
      qtdEtapasTrilha: sanitizedTrilhaStatus.etapas.length,
    });

    return NextResponse.json({
      success: true,
      trilhaStatus: sanitizedTrilhaStatus,
      tiposConclusaoSubstatus: sanitizedTiposConclusaoSubstatus,
    });
  } catch (error) {
    console.error("[GERENCIA_SOLICITACOES_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar",
        error: "Não foi possível salvar as alterações da solicitação.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/solicitacoes -> Remove uma configuração existente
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
      rota: "gerencia-solicitacoes",
      acao: "gerenciar_solicitacoes",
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
        { code: "INVALID_INPUT", error: "Identificador obrigatório." },
        { status: 400 }
      );
    }

    await adminDb.collection("config_solicitacoes").doc(id).delete();

    await auditLog("solicitacao_config_removida", {
      ip,
      removidoPorUid: auth.access.uid,
      solicitacaoId: id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GERENCIA_SOLICITACOES_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao excluir",
        error: "Não foi possível remover a solicitação selecionada.",
      },
      { status: 500 }
    );
  }
}
