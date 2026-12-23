import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { PAGAMENTO_ORIGENS, toTrimmedString } from "@/lib/pagamentos";
import {
  SINDICANCIAS_COLLECTION,
  TICKETS_COLLECTION,
  authorizeOrigemAccess,
  buildControlePagamentos,
  canLiberarPagamentos,
  resolveOrigemContext,
} from "@/lib/pagamentos-server";
import { isTerminalStatus as isSindicanciaTerminalStatus } from "@/lib/sindicancia-tratar";
import { isGlobalTerminalStatus as isTicketTerminalStatus } from "@/lib/solicitacao-trilha";

// PATCH /api/pagamentos/liberar
// Permite a um gestor (permissão estrita 'pode_liberar_pagamentos') liberar (1 uso) ou revogar
// a liberação excepcional de pagamento em uma sindicância ou ticket já encerrado.
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { code: "INVALID_BODY", error: "Payload inválido." },
        { status: 400 }
      );
    }

    const origem = toTrimmedString(body.origem);
    const referenciaId = toTrimmedString(body.referenciaId);
    const liberar = Boolean(body.liberar);

    if (
      origem !== PAGAMENTO_ORIGENS.SINDICANCIA &&
      origem !== PAGAMENTO_ORIGENS.TICKET
    ) {
      return NextResponse.json(
        {
          code: "INVALID_ORIGIN",
          error:
            "A liberação excepcional de pagamento está disponível apenas para sindicâncias e tickets.",
        },
        { status: 400 }
      );
    }

    if (!referenciaId) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificador do registro é obrigatório.",
        },
        { status: 400 }
      );
    }

    const auth = await authorizeOrigemAccess(request, origem);
    if (!auth.ok) return auth.response;

    if (!canLiberarPagamentos(auth.access)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui a permissão pode_liberar_pagamentos para liberar pagamentos em registros encerrados.",
        },
        { status: 403 }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const recordCollection =
      origem === PAGAMENTO_ORIGENS.SINDICANCIA
        ? SINDICANCIAS_COLLECTION
        : TICKETS_COLLECTION;
    const recordRef = adminDb.collection(recordCollection).doc(referenciaId);
    const userRef = adminDb.collection("usuarios").doc(auth.access.uid);

    const [recordSnap, userSnap] = await Promise.all([
      recordRef.get(),
      userRef.get(),
    ]);

    if (!recordSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          error:
            origem === PAGAMENTO_ORIGENS.SINDICANCIA
              ? "Sindicância não encontrada."
              : "Ticket não encontrado.",
        },
        { status: 404 }
      );
    }

    const recData = recordSnap.data() || {};
    const currentStatus =
      origem === PAGAMENTO_ORIGENS.SINDICANCIA
        ? toTrimmedString(recData.status) || "pendente"
        : toTrimmedString(recData.statusTicket) ||
          toTrimmedString(recData.status) ||
          "pendente";

    const isClosed =
      origem === PAGAMENTO_ORIGENS.SINDICANCIA
        ? isSindicanciaTerminalStatus(currentStatus)
        : isTicketTerminalStatus(currentStatus);

    if (!isClosed) {
      return NextResponse.json(
        {
          code: "RECORD_NOT_CLOSED",
          error:
            "Este registro ainda está aberto e já aceita solicitações de pagamento normalmente.",
        },
        { status: 400 }
      );
    }

    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const gestorNome =
      toTrimmedString(userData.nome) ||
      toTrimmedString(userData.email) ||
      toTrimmedString(auth.access.email) ||
      "Gestor";

    const agora = Timestamp.now();
    const updatePayload = liberar
      ? {
          pagamentoLiberado: true,
          pagamentoLiberadoPorUid: auth.access.uid,
          pagamentoLiberadoPorNome: gestorNome,
          pagamentoLiberadoEm: agora,
          atualizadoEm: agora,
        }
      : {
          pagamentoLiberado: false,
          pagamentoLiberadoPorUid: null,
          pagamentoLiberadoPorNome: null,
          pagamentoLiberadoEm: null,
          atualizadoEm: agora,
        };

    if (origem === PAGAMENTO_ORIGENS.TICKET) {
      updatePayload.ultimaAtualizacao = agora;
    }

    await recordRef.update(updatePayload);

    await auditLog(
      liberar ? "pagamento_excepcional_liberado" : "pagamento_excepcional_revogado",
      {
        ip,
        uid: auth.access.uid,
        gestorNome,
        origem,
        referenciaId,
        liberar,
      }
    );

    const contextRes = await resolveOrigemContext({ origem, referenciaId });
    const controle = contextRes.ok
      ? buildControlePagamentos({
          origem,
          context: contextRes,
          access: auth.access,
        })
      : null;

    return NextResponse.json({
      success: true,
      pagamentoLiberado: liberar,
      pagamentoLiberadoPorNome: liberar ? gestorNome : "",
      pagamentoLiberadoEm: liberar ? agora.toDate().toISOString() : null,
      controle,
    });
  } catch (error) {
    console.error("[PAGAMENTOS_LIBERAR_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar a liberação de pagamento.",
      },
      { status: 500 }
    );
  }
}
