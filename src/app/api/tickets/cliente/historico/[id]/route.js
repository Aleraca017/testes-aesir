import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  canContextAccessTicket,
  isTicketFinalized,
  normalizeTicketStatus,
  resolveClienteHistoricoContext,
  serializeTicketForClient,
} from "@/lib/tickets-cliente";

// GET /api/tickets/cliente/historico/[id] -> Retorna detalhes seguros de uma solicitação para o cliente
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

    const { searchParams } = new URL(request.url);
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";

    const [ctx, ticketSnap] = await Promise.all([
      resolveClienteHistoricoContext({ auth, queryClienteId }),
      adminDb.collection("tickets").doc(ticketId).get(),
    ]);

    if (!ticketSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Solicitação não encontrada." },
        { status: 404 }
      );
    }

    const ticketData = ticketSnap.data() || {};

    if (!canContextAccessTicket(ctx, ticketData)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não tem permissão para visualizar esta solicitação.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      ticket: serializeTicketForClient(ticketSnap.id, ticketData, {
        includeDetails: true,
      }),
      usuario: ctx.usuario,
      cliente: ctx.cliente,
    });
  } catch (error) {
    console.error(
      "[TICKETS_CLIENTE_HISTORICO_ID_GET]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar os detalhes da solicitação.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/tickets/cliente/historico/[id] -> Permite ao cliente cancelar sua solicitação ("cancelado cliente")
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

    const body = await request.json().catch(() => ({}));
    const { acao, motivo } = body ?? {};

    if (acao !== "cancelar") {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Ação inválida para esta solicitação.",
        },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";

    const ticketRef = adminDb.collection("tickets").doc(ticketId);
    const [ctx, ticketSnap] = await Promise.all([
      resolveClienteHistoricoContext({ auth, queryClienteId }),
      ticketRef.get(),
    ]);

    if (!ticketSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Solicitação não encontrada." },
        { status: 404 }
      );
    }

    const ticketData = ticketSnap.data() || {};

    if (!canContextAccessTicket(ctx, ticketData)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não tem permissão para alterar esta solicitação.",
        },
        { status: 403 }
      );
    }

    const currentStatusNorm = normalizeTicketStatus(
      ticketData.statusTicket || ticketData.status || "pendente"
    );

    if (isTicketFinalized(currentStatusNorm)) {
      return NextResponse.json(
        {
          code: "INVALID_TRANSITION",
          error:
            "Solicitações já concluídas ou canceladas não podem ser canceladas.",
        },
        { status: 400 }
      );
    }

    const motivoLimpo =
      typeof motivo === "string" ? motivo.trim().slice(0, 1000) : "";
    const agora = Timestamp.now();

    const updatePayload = {
      statusTicket: "cancelado cliente",
      status: "cancelado cliente",
      statusConclusao: null,
      canceladoPorUid: ctx.usuario.uid,
      canceladoPorNome: ctx.usuario.nome,
      canceladoEm: agora,
      ultimaAtualizacao: agora,
      atualizadoEm: agora,
      ...(motivoLimpo ? { motivoCancelamentoCliente: motivoLimpo } : {}),
    };

    await ticketRef.update(updatePayload);

    // Se o cliente informou um motivo, registra também no chat para visibilidade imediata dos analistas
    if (motivoLimpo) {
      await ticketRef.collection("checkpoints").add({
        texto: `Solicitação cancelada pelo cliente.\nMotivo: ${motivoLimpo}`,
        autorUid: ctx.usuario.uid,
        autorNome: ctx.usuario.nome,
        autorEmail: ctx.usuario.email || "",
        autorRole: ctx.usuario.role || "cliente",
        autorOrigem: ctx.usuario.isUsuarioCliente ? "cliente" : "interno",
        autorCargo: ctx.usuario.cargo || "",
        autorTimeCliente:
          ctx.usuario.timeCliente || ticketData.timeCliente || "",
        imagens: [],
        arquivos: [],
        audio: null,
        replyTo: null,
        marco: null,
        criadoEm: agora,
      });
    }

    await auditLog("ticket_cancelado_cliente", {
      ip,
      canceladoPorUid: ctx.usuario.uid,
      ticketId,
      clienteId: ticketData.clienteId || "",
      timeCliente: ticketData.timeCliente || null,
      statusAnterior: currentStatusNorm,
      statusNovo: "cancelado cliente",
      temMotivo: Boolean(motivoLimpo),
    });

    const updatedTicket = serializeTicketForClient(
      ticketId,
      {
        ...ticketData,
        ...updatePayload,
      },
      { includeDetails: true }
    );

    return NextResponse.json({
      success: true,
      ticket: updatedTicket,
    });
  } catch (error) {
    console.error(
      "[TICKETS_CLIENTE_HISTORICO_ID_PATCH]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível cancelar a solicitação no momento.",
      },
      { status: 500 }
    );
  }
}
