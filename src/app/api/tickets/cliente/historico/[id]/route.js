import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  authorizeClientTicketAccess,
  normalizeTicketStatus,
  resolveClientHistoryContext,
  toIsoStringOrNull,
} from "@/lib/tickets-cliente-access";

// GET /api/tickets/cliente/historico/[id] -> Detalhes do ticket para o cliente (ou observador interno)
export async function GET(request, context) {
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

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket inválido." },
        { status: 400 }
      );
    }

    const ctx = await resolveClientHistoryContext(auth.access);
    if (!ctx.ok) {
      return NextResponse.json(
        { code: ctx.code, error: ctx.error },
        { status: ctx.status }
      );
    }

    const accessCheck = await authorizeClientTicketAccess({
      context: ctx,
      ticketId,
    });
    if (!accessCheck.ok) {
      return NextResponse.json(
        { code: accessCheck.code, error: accessCheck.error },
        { status: accessCheck.status }
      );
    }

    const { ticketSnap, ticketData, clienteData } = accessCheck;

    const rawCidade =
      ticketData.cidade || ticketData.estadoCidade?.cidade || "";
    const rawUf = ticketData.uf || ticketData.estadoCidade?.uf || "";
    const cidade = typeof rawCidade === "string" ? rawCidade.trim() : "";
    const uf = typeof rawUf === "string" ? rawUf.trim().toUpperCase() : "";

    const rawStatusTicket =
      typeof ticketData.statusTicket === "string" && ticketData.statusTicket.trim()
        ? ticketData.statusTicket.trim()
        : typeof ticketData.status === "string" && ticketData.status.trim()
        ? ticketData.status.trim()
        : "pendente";

    const rawStatusConclusao =
      typeof ticketData.statusConclusao === "string" &&
      ticketData.statusConclusao.trim()
        ? ticketData.statusConclusao.trim()
        : typeof ticketData.statusConclusão === "string" &&
          ticketData.statusConclusão.trim()
        ? ticketData.statusConclusão.trim()
        : "";

    return NextResponse.json({
      ticket: {
        id: ticketSnap.id,
        protocolo:
          ticketData.protocolo || ticketSnap.id.slice(0, 8).toUpperCase(),
        titulo: ticketData.titulo || "Sem título informado",
        clienteId: ticketData.clienteId || "",
        clienteNome:
          ticketData.clienteNome || clienteData?.nome || "Cliente",
        clienteCor:
          ticketData.clienteCor || clienteData?.corSistema || "#3b82f6",
        timeCliente: ticketData.timeCliente || "",
        solicitacaoId: ticketData.solicitacaoId || "",
        solicitacaoNome:
          ticketData.solicitacaoNome || ticketData.categoria || "Geral",
        cidade,
        uf,
        cidadeUf: cidade && uf ? `${cidade} - ${uf}` : cidade || uf || "-",
        tratadoPorNome: ticketData.tratadoPorNome || null,
        dataAbertura:
          toIsoStringOrNull(ticketData.dataAbertura) ||
          toIsoStringOrNull(ticketData.criadoEm),
        ultimaAtualizacao:
          toIsoStringOrNull(ticketData.ultimaAtualizacao) ||
          toIsoStringOrNull(ticketData.atualizadoEm),
        statusTicket: rawStatusTicket,
        statusConclusao: rawStatusConclusao || null,
        slaHoras:
          typeof ticketData.slaHoras === "number" ? ticketData.slaHoras : 24,
        criadoPorUid: ticketData.criadoPorUid || "",
        criadoPorNome: ticketData.criadoPorNome || "",
        criadoPorEmail: ticketData.criadoPorEmail || "",
        respostas: Array.isArray(ticketData.respostas)
          ? ticketData.respostas
          : [],
        anexos: Array.isArray(ticketData.anexos) ? ticketData.anexos : [],
        resourcesAtivos: ticketData.resourcesAtivos || {},
      },
      usuario: {
        uid: ctx.uid,
        nome: ctx.userNome,
        email: ctx.userEmail,
        clienteId: ctx.userClienteId,
        timeCliente: ctx.userTimeCliente,
        isClientUser: ctx.isClientUser,
        isReadOnlyObserver: ctx.isReadOnlyObserver,
        canInteract: ctx.canInteract,
      },
    });
  } catch (error) {
    console.error("[TICKET_CLIENTE_DETALHE_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar os detalhes da solicitação.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/tickets/cliente/historico/[id] -> Cliente cancela a própria solicitação (salva sempre como 'cancelado cliente')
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

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket inválido." },
        { status: 400 }
      );
    }

    const ctx = await resolveClientHistoryContext(auth.access);
    if (!ctx.ok) {
      return NextResponse.json(
        { code: ctx.code, error: ctx.error },
        { status: ctx.status }
      );
    }

    if (!ctx.canInteract) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Usuários internos em modo de visualização não podem alterar o status da solicitação.",
        },
        { status: 403 }
      );
    }

    const accessCheck = await authorizeClientTicketAccess({
      context: ctx,
      ticketId,
    });
    if (!accessCheck.ok) {
      return NextResponse.json(
        { code: accessCheck.code, error: accessCheck.error },
        { status: accessCheck.status }
      );
    }

    const body = await request.json();
    const rawTarget = String(body?.statusTicket || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    if (rawTarget !== "cancelado cliente" && rawTarget !== "cancelado") {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Clientes só podem alterar o status para cancelamento.",
        },
        { status: 403 }
      );
    }

    const { ticketSnap, ticketData } = accessCheck;
    const currentStatusNorm = normalizeTicketStatus(
      ticketData.statusTicket || ticketData.status || "pendente"
    );

    if (
      currentStatusNorm === "concluído" ||
      currentStatusNorm === "cancelado interno" ||
      currentStatusNorm === "cancelado cliente"
    ) {
      return NextResponse.json(
        {
          code: "INVALID_TRANSITION",
          error:
            "Esta solicitação já foi finalizada e não pode mais ser cancelada.",
        },
        { status: 400 }
      );
    }

    const agora = Timestamp.now();

    await ticketSnap.ref.update({
      statusTicket: "cancelado cliente",
      status: "cancelado cliente",
      ultimaAtualizacao: agora,
      atualizadoEm: agora,
      canceladoPorUid: ctx.uid,
      canceladoPorNome: ctx.userNome,
    });

    await auditLog("ticket_cancelado_pelo_cliente", {
      ip,
      canceladoPorUid: ctx.uid,
      canceladoPorNome: ctx.userNome,
      clienteId: ctx.userClienteId,
      ticketId,
      statusAnterior: currentStatusNorm,
    });

    return NextResponse.json({
      success: true,
      statusTicket: "cancelado cliente",
      ultimaAtualizacao: agora.toDate().toISOString(),
    });
  } catch (error) {
    console.error("[TICKET_CLIENTE_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível cancelar a solicitação.",
      },
      { status: 500 }
    );
  }
}
