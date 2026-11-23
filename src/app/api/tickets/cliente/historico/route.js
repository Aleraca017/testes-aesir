import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import {
  normalizeTicketStatus,
  resolveClientHistoryContext,
  resolveVisibleTeamsForClient,
  toIsoStringOrNull,
} from "@/lib/tickets-cliente-access";

function normalizeText(str) {
  if (typeof str !== "string") return "";
  return str
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// GET /api/tickets/cliente/historico -> Lista solicitações visíveis para o cliente (travado por cliente e time)
// ou para usuário interno com permissão 'visualizar_tickets_clientes' (somente leitura)
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: "tickets-cliente-historico",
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

    const ctx = await resolveClientHistoryContext(auth.access);
    if (!ctx.ok) {
      return NextResponse.json(
        { code: ctx.code, error: ctx.error },
        { status: ctx.status }
      );
    }

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope")?.trim() || "";

    // Busca sob demanda de clientes apenas para usuário interno com permissão visualizar_tickets_clientes
    if (scope === "clientes") {
      if (!ctx.isReadOnlyObserver) {
        return NextResponse.json({ clientes: [] });
      }
      const clientesSnap = await adminDb.collection("clientes").get();
      const clientes = [];
      clientesSnap.forEach((doc) => {
        const cData = doc.data() || {};
        clientes.push({
          id: doc.id,
          nome: cData.nome || "Cliente",
          corSistema: cData.corSistema || "#3b82f6",
          times: Array.isArray(cData.times) ? cData.times : [],
        });
      });
      clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ clientes });
    }

    const queryClienteId = searchParams.get("clienteId")?.trim() || "";
    const filtroTime = searchParams.get("time")?.trim() || "";
    const filtroStatus = searchParams.get("status")?.trim() || "";
    const filtroSearch = searchParams.get("q")?.trim() || "";
    const maxLimit = Math.min(
      parseInt(searchParams.get("limit") || "20", 10) || 20,
      30
    );

    const activeClienteId = ctx.isClientUser
      ? ctx.userClienteId
      : queryClienteId || null;

    let clienteData = null;
    if (activeClienteId) {
      const clienteSnap = await adminDb
        .collection("clientes")
        .doc(activeClienteId)
        .get();
      if (clienteSnap.exists) {
        clienteData = { id: clienteSnap.id, ...(clienteSnap.data() || {}) };
      }
    }

    const teamCtx = resolveVisibleTeamsForClient({
      clienteData: clienteData || {},
      userClienteId: ctx.userClienteId,
      activeClienteId,
      userTimeCliente: ctx.userTimeCliente,
      isReadOnlyObserver: ctx.isReadOnlyObserver,
    });

    let ticketsQuery = adminDb.collection("tickets");
    if (activeClienteId) {
      ticketsQuery = ticketsQuery.where("clienteId", "==", activeClienteId);
    }

    const ticketsSnap = await ticketsQuery.get();
    const tickets = [];

    ticketsSnap.forEach((doc) => {
      const data = doc.data() || {};

      // Trava por cliente para usuários clientes
      if (ctx.isClientUser && data.clienteId !== ctx.userClienteId) {
        return;
      }

      const ticketTime =
        typeof data.timeCliente === "string" ? data.timeCliente.trim() : "";

      // Trava por time conforme visibilidadeTimes do cliente
      if (ctx.isClientUser && teamCtx.isRestrictedByTeam) {
        if (ticketTime) {
          if (!teamCtx.timesVisiveis.includes(ticketTime)) {
            return;
          }
        } else if (
          teamCtx.clienteTimes.length > 1 &&
          data.criadoPorUid !== ctx.uid
        ) {
          return;
        }
      }

      if (filtroTime && ticketTime !== filtroTime) {
        return;
      }

      const rawStatusTicket =
        typeof data.statusTicket === "string" && data.statusTicket.trim()
          ? data.statusTicket.trim()
          : typeof data.status === "string" && data.status.trim()
          ? data.status.trim()
          : "pendente";

      const normStatus = normalizeTicketStatus(rawStatusTicket);

      if (filtroStatus) {
        const fNorm = normalizeText(filtroStatus);
        if (fNorm === "cancelado") {
          if (
            normStatus !== "cancelado cliente" &&
            normStatus !== "cancelado interno"
          ) {
            return;
          }
        } else if (normalizeText(normStatus) !== fNorm) {
          return;
        }
      }

      const rawCidade = data.cidade || data.estadoCidade?.cidade || "";
      const rawUf = data.uf || data.estadoCidade?.uf || "";
      const cidade = typeof rawCidade === "string" ? rawCidade.trim() : "";
      const uf = typeof rawUf === "string" ? rawUf.trim().toUpperCase() : "";
      const cidadeUf =
        cidade && uf ? `${cidade} - ${uf}` : cidade || uf || "-";

      const categoriaTicket = (
        data.solicitacaoNome ||
        data.categoria ||
        "Geral"
      ).trim();

      if (filtroSearch) {
        const qNorm = normalizeText(filtroSearch);
        const matchId = normalizeText(doc.id).includes(qNorm);
        const matchProt = normalizeText(data.protocolo || "").includes(qNorm);
        const matchTitulo = normalizeText(data.titulo || "").includes(qNorm);
        const matchCat = normalizeText(categoriaTicket).includes(qNorm);
        const matchCid = normalizeText(cidadeUf).includes(qNorm);
        const matchCliente = normalizeText(data.clienteNome || "").includes(
          qNorm
        );

        if (
          !matchId &&
          !matchProt &&
          !matchTitulo &&
          !matchCat &&
          !matchCid &&
          !matchCliente
        ) {
          return;
        }
      }

      const dataAberturaIso =
        toIsoStringOrNull(data.dataAbertura) ||
        toIsoStringOrNull(data.criadoEm);
      const ultimaAtualizacaoIso =
        toIsoStringOrNull(data.ultimaAtualizacao) ||
        toIsoStringOrNull(data.atualizadoEm);

      const rawStatusConclusao =
        typeof data.statusConclusao === "string" && data.statusConclusao.trim()
          ? data.statusConclusao.trim()
          : typeof data.statusConclusão === "string" &&
            data.statusConclusão.trim()
          ? data.statusConclusão.trim()
          : "";

      tickets.push({
        id: doc.id,
        protocolo: data.protocolo || doc.id.slice(0, 8).toUpperCase(),
        titulo: data.titulo || "Sem título informado",
        clienteId: data.clienteId || "",
        clienteNome: data.clienteNome || clienteData?.nome || "Cliente",
        clienteCor:
          data.clienteCor || clienteData?.corSistema || "#3b82f6",
        timeCliente: ticketTime,
        solicitacaoId: data.solicitacaoId || "",
        solicitacaoNome: categoriaTicket,
        cidade,
        uf,
        cidadeUf,
        tratadoPorNome: data.tratadoPorNome || null,
        dataAbertura: dataAberturaIso,
        ultimaAtualizacao: ultimaAtualizacaoIso,
        statusTicket: rawStatusTicket,
        statusNormalizado: normStatus,
        statusConclusao: rawStatusConclusao || null,
        slaHoras: typeof data.slaHoras === "number" ? data.slaHoras : 24,
        criadoPorUid: data.criadoPorUid || "",
        criadoPorNome: data.criadoPorNome || "",
      });
    });

    tickets.sort((a, b) => {
      const dA = a.dataAbertura ? new Date(a.dataAbertura).getTime() : 0;
      const dB = b.dataAbertura ? new Date(b.dataAbertura).getTime() : 0;
      return dB - dA;
    });

    const limitedTickets = tickets.slice(0, maxLimit);

    return NextResponse.json({
      tickets: limitedTickets,
      totalEncontrados: tickets.length,
      limiteRetorno: maxLimit,
      usuario: {
        uid: ctx.uid,
        nome: ctx.userNome,
        email: ctx.userEmail,
        clienteId: ctx.userClienteId,
        timeCliente: teamCtx.effectiveUserTime || ctx.userTimeCliente,
        isClientUser: ctx.isClientUser,
        isReadOnlyObserver: ctx.isReadOnlyObserver,
        canInteract: ctx.canInteract,
      },
      cliente: clienteData
        ? {
            id: clienteData.id,
            nome: clienteData.nome || "",
            corSistema: clienteData.corSistema || "#3b82f6",
            times: teamCtx.clienteTimes,
          }
        : null,
      timesVisiveis: teamCtx.timesVisiveis,
    });
  } catch (error) {
    console.error("[TICKETS_CLIENTE_HISTORICO_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar o histórico de solicitações.",
      },
      { status: 500 }
    );
  }
}
