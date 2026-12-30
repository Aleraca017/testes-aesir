import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  PAGAMENTO_ORIGENS,
  isValidPagamentoOrigem,
  toTrimmedString,
} from "@/lib/pagamentos";
import {
  AGENTES_COLLECTION,
  PAGAMENTOS_COLLECTION,
  SINDICANCIAS_COLLECTION,
  TICKETS_COLLECTION,
  authorizeOrigemAccess,
  buildControlePagamentos,
  formatPagamentoResponse,
  listApoiosAtivos,
  listPagamentosPorReferencia,
  notificarPowerAutomatePagamento,
  resolveOrigemContext,
  validateAndBuildPagamentoDocument,
} from "@/lib/pagamentos-server";
import {
  buildAgenteRatingTransactionUpdate,
  resolveRatingConfigForUen,
} from "@/lib/agente-rating-server";
import { isTerminalStatus as isSindicanciaTerminalStatus } from "@/lib/sindicancia-tratar";
import { isGlobalTerminalStatus as isTicketTerminalStatus } from "@/lib/solicitacao-trilha";

// GET /api/pagamentos
// - ?scope=apoios[&origem=...] -> lista apoios ativos de 'agentes_campo'
// - ?origem=sindicancia|ticket|relatorio_manutencao&referenciaId=... -> lista pagamentos + controle/contexto
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = toTrimmedString(searchParams.get("scope")).toLowerCase();
    const origem = toTrimmedString(searchParams.get("origem"));

    if (scope === "apoios") {
      const auth = await authorizeOrigemAccess(request, origem || null);
      if (!auth.ok) return auth.response;

      if (!adminDb) {
        return NextResponse.json(
          { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
          { status: 503 }
        );
      }

      const apoios = await listApoiosAtivos();
      return NextResponse.json({ apoios });
    }

    if (!isValidPagamentoOrigem(origem)) {
      return NextResponse.json(
        { code: "INVALID_ORIGIN", error: "Origem de pagamento inválida." },
        { status: 400 }
      );
    }

    const auth = await authorizeOrigemAccess(request, origem);
    if (!auth.ok) return auth.response;

    const referenciaId = toTrimmedString(searchParams.get("referenciaId"));
    if (!referenciaId) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificador de referência é obrigatório.",
        },
        { status: 400 }
      );
    }

    const [contextRes, pagamentos] = await Promise.all([
      resolveOrigemContext({ origem, referenciaId }),
      listPagamentosPorReferencia({ origem, referenciaId }),
    ]);

    if (!contextRes.ok) {
      return NextResponse.json(
        { code: contextRes.code, error: contextRes.error },
        { status: contextRes.status }
      );
    }

    const ratingConfig = await resolveRatingConfigForUen({
      uenId: contextRes.uenId,
      uenNome: contextRes.uenNome,
      diretoriaId: contextRes.diretoriaId,
      diretoriaNome: contextRes.diretoriaNome,
    });

    const controle = buildControlePagamentos({
      origem,
      context: contextRes,
      pagamentos,
      access: auth.access,
    });

    return NextResponse.json({
      pagamentos,
      controle,
      ratingConfig,
      contexto: {
        origem: contextRes.origem,
        referenciaId: contextRes.referenciaId,
        status: contextRes.status,
        clienteId: contextRes.clienteId,
        clienteNome: contextRes.clienteNome,
        diretoriaId: contextRes.diretoriaId,
        diretoriaNome: contextRes.diretoriaNome,
        uenId: contextRes.uenId || ratingConfig.uenId || "",
        uenNome: contextRes.uenNome,
        defaultApoioId: contextRes.defaultApoioId,
        summaryLabel: contextRes.summaryLabel,
      },
    });
  } catch (error) {
    console.error("[PAGAMENTOS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar informações de pagamentos.",
      },
      { status: 500 }
    );
  }
}

// POST /api/pagamentos -> Registra nova solicitação de pagamento para Sindicância ou Ticket
export async function POST(request) {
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

    if (!isValidPagamentoOrigem(origem)) {
      return NextResponse.json(
        { code: "INVALID_ORIGIN", error: "Origem de pagamento inválida." },
        { status: 400 }
      );
    }

    const auth = await authorizeOrigemAccess(request, origem);
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    if (origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO) {
      return NextResponse.json(
        {
          code: "USE_RELATORIO_FINALIZATION",
          error:
            "O pagamento de relatório de manutenção deve ser enviado no fluxo de finalização interna do relatório.",
        },
        { status: 400 }
      );
    }

    const agora = Timestamp.now();
    const built = await validateAndBuildPagamentoDocument({
      origem,
      referenciaId,
      body,
      access: auth.access,
      nowTimestamp: agora,
    });

    if (!built.ok) {
      return NextResponse.json(
        {
          code: built.code,
          field: built.field || null,
          error: built.error,
        },
        { status: built.status }
      );
    }

    const recordCollection =
      origem === PAGAMENTO_ORIGENS.SINDICANCIA
        ? SINDICANCIAS_COLLECTION
        : TICKETS_COLLECTION;
    const recordRef = adminDb.collection(recordCollection).doc(referenciaId);
    const pagamentoRef = adminDb.collection(PAGAMENTOS_COLLECTION).doc();
    const agenteRef = adminDb
      .collection(AGENTES_COLLECTION)
      .doc(built.docData.apoioId);

    const txResult = await adminDb.runTransaction(async (tx) => {
      const shouldUpdateRating = Boolean(built.avaliacaoAgente);
      const [recordSnap, agenteSnap] = await Promise.all([
        tx.get(recordRef),
        shouldUpdateRating ? tx.get(agenteRef) : Promise.resolve(null),
      ]);
      if (!recordSnap.exists) {
        return {
          ok: false,
          status: 404,
          code: "NOT_FOUND",
          error:
            origem === PAGAMENTO_ORIGENS.SINDICANCIA
              ? "Sindicância não encontrada."
              : "Ticket não encontrado.",
        };
      }

      if (shouldUpdateRating && (!agenteSnap || !agenteSnap.exists)) {
        return {
          ok: false,
          status: 404,
          code: "APOIO_NOT_FOUND",
          error: "O apoio selecionado não foi encontrado no cadastro de agentes.",
        };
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

      const pagamentoLiberado = Boolean(recData.pagamentoLiberado);

      if (isClosed && !pagamentoLiberado) {
        return {
          ok: false,
          status: 403,
          code: "RECORD_CLOSED_PAYMENT_LOCKED",
          error:
            origem === PAGAMENTO_ORIGENS.SINDICANCIA
              ? "Esta sindicância está encerrada. Solicite a um gestor (pode_liberar_pagamentos) a liberação para lançar pagamento."
              : "Este ticket está finalizado ou cancelado. Solicite a um gestor (pode_liberar_pagamentos) a liberação para lançar pagamento.",
        };
      }

      tx.set(pagamentoRef, built.docData);
      if (shouldUpdateRating && agenteSnap) {
        const ratingUpdate = buildAgenteRatingTransactionUpdate(
          agenteSnap.data() || {},
          built.avaliacaoAgente,
          agora
        );
        tx.update(agenteRef, ratingUpdate);
      }

      let liberacaoConsumida = false;
      if (isClosed && pagamentoLiberado) {
        liberacaoConsumida = true;
        const lockUpdate = {
          pagamentoLiberado: false,
          pagamentoLiberadoConsumidoEm: agora,
          pagamentoLiberadoConsumidoPorUid: auth.access.uid,
          pagamentoLiberadoConsumidoPorNome: built.criadoPorNome,
          pagamentoLiberadoUltimoPagamentoId: pagamentoRef.id,
          atualizadoEm: agora,
        };
        if (origem === PAGAMENTO_ORIGENS.TICKET) {
          lockUpdate.ultimaAtualizacao = agora;
        }
        tx.update(recordRef, lockUpdate);
      }

      return {
        ok: true,
        isClosed,
        liberacaoConsumida,
      };
    });

    if (!txResult.ok) {
      return NextResponse.json(
        { code: txResult.code, error: txResult.error },
        { status: txResult.status }
      );
    }

    await auditLog("pagamento_solicitado", {
      ip,
      uid: auth.access.uid,
      pagamentoId: pagamentoRef.id,
      origem,
      referenciaId,
      apoioId: built.docData.apoioId,
      apoioNome: built.docData.apoioNome,
      valor: built.docData.valor,
      clienteId: built.docData.clienteId,
      diretoriaId: built.docData.diretoriaId,
      uenNome: built.docData.uenNome,
      liberacaoExcepcionalConsumida: txResult.liberacaoConsumida,
    });

    const pagamento = formatPagamentoResponse(pagamentoRef.id, built.docData);

    await notificarPowerAutomatePagamento(pagamento);

    const updatedContext = {
      ...built.context,
      isClosed: txResult.isClosed,
      pagamentoLiberado: txResult.liberacaoConsumida
        ? false
        : built.context.pagamentoLiberado,
    };

    const controle = buildControlePagamentos({
      origem,
      context: updatedContext,
      access: auth.access,
    });

    return NextResponse.json(
      {
        success: true,
        pagamento,
        liberacaoConsumida: txResult.liberacaoConsumida,
        controle,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[PAGAMENTOS_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível registrar a solicitação de pagamento.",
      },
      { status: 500 }
    );
  }
}
