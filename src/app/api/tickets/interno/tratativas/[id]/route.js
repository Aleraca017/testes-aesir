import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { hasPermission } from "@/lib/access";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

function normalizeTicketStatus(rawStatus) {
  const norm = String(rawStatus || "pendente")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (!norm || norm === "pendente" || norm === "aberto") return "pendente";
  if (
    norm.includes("analise") ||
    norm.includes("tratativa") ||
    norm.includes("andamento")
  ) {
    return "análise";
  }
  if (norm.includes("campo")) return "campo";
  if (norm === "concluido" || norm === "concluida" || norm === "finalizado") {
    return "concluído";
  }
  if (norm.includes("cancelad") && norm.includes("cliente")) {
    return "cancelado cliente";
  }
  if (norm.includes("cancelad") && norm.includes("interno")) {
    return "cancelado interno";
  }
  if (norm.includes("cancelad")) return "cancelado interno";
  return "pendente";
}

function getStatusRank(normalizedStatus) {
  if (normalizedStatus === "pendente") return 0;
  if (normalizedStatus === "análise") return 1;
  if (normalizedStatus === "campo") return 2;
  return 3; // concluído, cancelado interno, cancelado cliente
}

function toIsoStringOrNull(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") {
    return val.toDate().toISOString();
  }
  if (typeof val === "string") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

// GET /api/tickets/interno/tratativas/[id] -> Retorna os dados completos do ticket para a tela de tratativa
export async function GET(request, context) {
  try {
    const auth = await authorize({
      rota: "tickets-interno-tratativas",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados (db interno) indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket inválido." },
        { status: 400 }
      );
    }

    const uid = auth.access.uid;
    const [ticketSnap, userSnap] = await Promise.all([
      adminDb.collection("tickets").doc(ticketId).get(),
      adminDb.collection("usuarios").doc(uid).get(),
    ]);

    if (!ticketSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          error: "Solicitação não encontrada no banco de dados.",
        },
        { status: 404 }
      );
    }

    const data = ticketSnap.data() || {};
    const userData = userSnap.exists ? userSnap.data() || {} : {};

    // Busca os tiposConclusao e checklist do modelo de solicitação (caso exista solicitacaoId)
    let tiposConclusaoModelo = [];
    if (data.solicitacaoId) {
      const solicSnap = await adminDb
        .collection("config_solicitacoes")
        .doc(data.solicitacaoId)
        .get();
      if (solicSnap.exists) {
        const sData = solicSnap.data() || {};
        tiposConclusaoModelo = Array.isArray(sData.tiposConclusao)
          ? sData.tiposConclusao
          : [];
      }
    }

    const rawCidade = data.cidade || data.estadoCidade?.cidade || "";
    const rawUf = data.uf || data.estadoCidade?.uf || "";
    const cidade = typeof rawCidade === "string" ? rawCidade.trim() : "";
    const uf = typeof rawUf === "string" ? rawUf.trim().toUpperCase() : "";

    const dataAberturaIso =
      toIsoStringOrNull(data.dataAbertura) || toIsoStringOrNull(data.criadoEm);
    const ultimaAtualizacaoIso =
      toIsoStringOrNull(data.ultimaAtualizacao) ||
      toIsoStringOrNull(data.atualizadoEm);

    const rawStatusTicket =
      typeof data.statusTicket === "string" && data.statusTicket.trim()
        ? data.statusTicket.trim()
        : typeof data.status === "string" && data.status.trim()
        ? data.status.trim()
        : "pendente";

    const rawStatusConclusao =
      typeof data.statusConclusao === "string" && data.statusConclusao.trim()
        ? data.statusConclusao.trim()
        : typeof data.statusConclusão === "string" &&
          data.statusConclusão.trim()
        ? data.statusConclusão.trim()
        : "";

    return NextResponse.json({
      ticket: {
        id: ticketSnap.id,
        protocolo: data.protocolo || ticketSnap.id.slice(0, 8).toUpperCase(),
        titulo: data.titulo || "Sem título informado",
        clienteId: data.clienteId || "",
        clienteNome: data.clienteNome || "Cliente não informado",
        clienteCor: data.clienteCor || "#3b82f6",
        timeCliente: data.timeCliente || "",
        solicitacaoId: data.solicitacaoId || "",
        solicitacaoNome: data.solicitacaoNome || data.categoria || "Geral",
        categoria: data.solicitacaoNome || data.categoria || "Geral",
        cidade,
        uf,
        cidadeUf: cidade && uf ? `${cidade} - ${uf}` : cidade || uf || "-",
        tratadoPorUid: data.tratadoPorUid || null,
        tratadoPorNome: data.tratadoPorNome || null,
        dataAbertura: dataAberturaIso,
        ultimaAtualizacao: ultimaAtualizacaoIso,
        statusTicket: rawStatusTicket,
        statusConclusao: rawStatusConclusao || null,
        slaHoras: typeof data.slaHoras === "number" ? data.slaHoras : 24,
        valor: typeof data.valor === "number" ? data.valor : 0,
        uenId: data.uenId || "",
        uenNome: data.uenNome || "",
        diretoriaId: data.diretoriaId || "",
        diretoriaNome: data.diretoriaNome || "",
        criadoPorUid: data.criadoPorUid || "",
        criadoPorNome: data.criadoPorNome || "",
        criadoPorEmail: data.criadoPorEmail || "",
        respostas: Array.isArray(data.respostas) ? data.respostas : [],
        anexos: Array.isArray(data.anexos) ? data.anexos : [],
        resourcesAtivos: data.resourcesAtivos || {},
        blocoNotasInterno:
          typeof data.blocoNotasInterno === "string"
            ? data.blocoNotasInterno
            : "",
        tiposConclusaoModelo,
      },
      usuario: {
        uid,
        nome: userData.nome || userData.email || "Analista",
        email: userData.email || "",
        role: auth.access.role,
        isAdmin: auth.access.isAdmin,
        permissoes: {
          controlar_status_solicitacoes: hasPermission(
            auth.access,
            "controlar_status_solicitacoes",
            { strict: true }
          ),
          editar_mensagem_full: hasPermission(
            auth.access,
            "editar_mensagem_full",
            { strict: true }
          ),
        },
      },
    });
  } catch (error) {
    console.error("[TICKET_DETALHE_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar os detalhes da solicitação.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/tickets/interno/tratativas/[id] -> Atualiza bloco de notas interno, status ou analista responsável
export async function PATCH(request, context) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "tickets-interno-tratativas",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados (db interno) indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket inválido." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const {
      blocoNotasInterno,
      statusTicket,
      statusConclusao,
      assumirTratativa,
    } = body ?? {};

    const uid = auth.access.uid;
    const ticketRef = adminDb.collection("tickets").doc(ticketId);
    const [ticketSnap, userSnap] = await Promise.all([
      ticketRef.get(),
      adminDb.collection("usuarios").doc(uid).get(),
    ]);

    if (!ticketSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          error: "Solicitação não encontrada no banco de dados.",
        },
        { status: 404 }
      );
    }

    const currentData = ticketSnap.data() || {};
    const currentStatusNorm = normalizeTicketStatus(
      currentData.statusTicket || currentData.status || "pendente"
    );
    const currentRank = getStatusRank(currentStatusNorm);
    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const userName = userData.nome || userData.email || "Analista";

    const agora = Timestamp.now();
    const updatePayload = {
      ultimaAtualizacao: agora,
      atualizadoEm: agora,
    };

    if (typeof blocoNotasInterno === "string") {
      updatePayload.blocoNotasInterno = blocoNotasInterno;
    }

    const canControlStatus = hasPermission(
      auth.access,
      "controlar_status_solicitacoes",
      { strict: true }
    );

    if (assumirTratativa === true) {
      if (currentRank >= 3 && !canControlStatus) {
        return NextResponse.json(
          {
            code: "INVALID_TRANSITION",
            error:
              "Solicitações já concluídas ou canceladas não podem ser assumidas.",
          },
          { status: 400 }
        );
      }

      updatePayload.tratadoPorUid = uid;
      updatePayload.tratadoPorNome = userName;

      if (currentStatusNorm === "pendente") {
        updatePayload.statusTicket = "análise";
        updatePayload.status = "análise";
      }
    } else if (typeof statusTicket === "string" && statusTicket.trim()) {
      const nextStatusNorm = normalizeTicketStatus(statusTicket);
      const nextRank = getStatusRank(nextStatusNorm);

      if (!canControlStatus) {
        if (!currentData.tratadoPorUid || currentStatusNorm === "pendente") {
          return NextResponse.json(
            {
              code: "ASSUME_REQUIRED",
              error: "Assuma a tratativa do ticket antes de alterar o status.",
            },
            { status: 400 }
          );
        }

        if (currentRank >= 3 && nextStatusNorm !== currentStatusNorm) {
          return NextResponse.json(
            {
              code: "INVALID_TRANSITION",
              error:
                "Solicitações concluídas ou canceladas não podem ter o status revertido.",
            },
            { status: 400 }
          );
        }

        if (nextRank < currentRank) {
          return NextResponse.json(
            {
              code: "INVALID_TRANSITION",
              error: "Não é permitido voltar para um status anterior.",
            },
            { status: 400 }
          );
        }
      }

      if (nextStatusNorm !== "concluído") {
        updatePayload.statusConclusao = null;
      }

      if (nextStatusNorm === "concluído" && currentData.solicitacaoId) {
        const solicSnap = await adminDb
          .collection("config_solicitacoes")
          .doc(currentData.solicitacaoId)
          .get();
        const tiposConclusao = solicSnap.exists
          ? solicSnap.data()?.tiposConclusao
          : [];
        const hasTipos =
          Array.isArray(tiposConclusao) && tiposConclusao.length > 0;

        if (hasTipos) {
          if (typeof statusConclusao !== "string" || !statusConclusao.trim()) {
            return NextResponse.json(
              {
                code: "CONCLUSAO_REQUIRED",
                error:
                  "Selecione o tipo de conclusão para finalizar esta solicitação.",
              },
              { status: 400 }
            );
          }
        } else {
          updatePayload.statusConclusao = null;
        }
      }

      updatePayload.statusTicket = nextStatusNorm;
      updatePayload.status = nextStatusNorm;
    }

    if (
      statusConclusao !== undefined &&
      updatePayload.statusConclusao === undefined
    ) {
      updatePayload.statusConclusao =
        typeof statusConclusao === "string" && statusConclusao.trim()
          ? statusConclusao.trim()
          : null;
    }

    await ticketRef.update(updatePayload);

    await auditLog("ticket_tratativa_atualizada", {
      ip,
      atualizadoPorUid: uid,
      ticketId,
      assumirTratativa: Boolean(assumirTratativa),
      statusTicket: updatePayload.statusTicket,
      editouNotas: typeof blocoNotasInterno === "string",
    });

    return NextResponse.json({
      success: true,
      ultimaAtualizacao: agora.toDate().toISOString(),
      tratadoPorUid: updatePayload.tratadoPorUid,
      tratadoPorNome: updatePayload.tratadoPorNome,
      statusTicket: updatePayload.statusTicket,
      statusConclusao: updatePayload.statusConclusao,
    });
  } catch (error) {
    console.error("[TICKET_DETALHE_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar as alterações da tratativa.",
      },
      { status: 500 }
    );
  }
}
