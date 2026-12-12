import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";
import {
  canContextAccessTicket,
  normalizeText,
  resolveClienteHistoricoContext,
  serializeTicketForClient,
} from "@/lib/tickets-cliente";

// GET /api/tickets/cliente/historico -> Lista solicitações visíveis para o cliente (respeitando clienteId e visibilidadeTimes)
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

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope")?.trim() || "";
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";

    // Escopo sob demanda para operadores internos / admins selecionarem qual cliente visualizar
    if (scope === "clientes") {
      const uid = auth.access.uid;
      const userSnap = await getUsuarioDocSnapshot(uid, { role: auth.access.role });
      const userData = userSnap?.exists ? userSnap.data() || {} : {};
      const isUsuarioCliente =
        Boolean(
          typeof userData.clienteId === "string" && userData.clienteId.trim()
        ) || auth.access.role === "cliente";

      if (isUsuarioCliente) {
        return NextResponse.json({ clientesDisponiveis: [] });
      }

      const clientesSnap = await adminDb.collection("clientes").get();
      const clientesDisponiveis = [];
      clientesSnap.forEach((doc) => {
        const cData = doc.data() || {};
        clientesDisponiveis.push({
          id: doc.id,
          nome: cData.nome || "Cliente",
          corSistema: cData.corSistema || "#3b82f6",
          times: Array.isArray(cData.times) ? cData.times : [],
        });
      });
      clientesDisponiveis.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ clientesDisponiveis });
    }

    const ctx = await resolveClienteHistoricoContext({
      auth,
      queryClienteId,
    });

    if (!ctx.cliente) {
      return NextResponse.json({
        usuario: ctx.usuario,
        cliente: null,
        timesVisiveis: [],
        categoriasDisponiveis: [],
        resumo: {
          total: 0,
          emAndamento: 0,
          concluidos: 0,
          cancelados: 0,
        },
        tickets: [],
        totalEncontrados: 0,
      });
    }

    // Parâmetros de filtro enviados pela interface
    const filtroTime = searchParams.get("time")?.trim() || "";
    const filtroCategoria = searchParams.get("categoria")?.trim() || "";
    const filtroStatus = searchParams.get("status")?.trim() || "";
    const filtroDataInicio = searchParams.get("dataInicio")?.trim() || "";
    const filtroDataFim = searchParams.get("dataFim")?.trim() || "";
    const filtroSearch = searchParams.get("q")?.trim() || "";
    const maxLimit = Math.min(
      Math.max(parseInt(searchParams.get("limit") || "50", 10) || 50, 1),
      100
    );

    // Consulta apenas os tickets do cliente ativo (economia de leituras e isolamento por cliente)
    const ticketsSnap = await adminDb
      .collection("tickets")
      .where("clienteId", "==", ctx.cliente.id)
      .get();

    const dtInicioObj = filtroDataInicio
      ? new Date(`${filtroDataInicio}T00:00:00`)
      : null;
    const dtFimObj = filtroDataFim
      ? new Date(`${filtroDataFim}T23:59:59.999`)
      : null;

    const resumo = {
      total: 0,
      emAndamento: 0,
      concluidos: 0,
      cancelados: 0,
    };
    const categoriasSet = new Set();
    const ticketsFiltrados = [];

    ticketsSnap.forEach((doc) => {
      const data = doc.data() || {};

      // Regra obrigatória: cliente e visibilidade entre times (visibilidadeTimes)
      if (!canContextAccessTicket(ctx, data)) {
        return;
      }

      const serialized = serializeTicketForClient(doc.id, data, {
        includeDetails: false,
      });

      // Contabiliza resumo global sobre todas as solicitações visíveis do cliente/time
      resumo.total += 1;
      if (serialized.statusCliente === "cancelado") {
        resumo.cancelados += 1;
      } else if (serialized.statusCliente === "concluído") {
        resumo.concluidos += 1;
      } else {
        resumo.emAndamento += 1;
      }

      if (serialized.categoria) {
        categoriasSet.add(serialized.categoria);
      }

      // Filtro por Time (dentre os times visíveis)
      if (filtroTime) {
        if (
          normalizeText(serialized.timeCliente) !== normalizeText(filtroTime)
        ) {
          return;
        }
      }

      // Filtro por Categoria / Tipo de Solicitação
      if (filtroCategoria) {
        if (
          normalizeText(serialized.categoria) !==
            normalizeText(filtroCategoria) &&
          serialized.solicitacaoId !== filtroCategoria
        ) {
          return;
        }
      }

      // Filtro por Status (na visão cliente: pendente, análise, campo, concluído, cancelado)
      if (filtroStatus) {
        const stFilterNorm = normalizeText(filtroStatus);
        if (stFilterNorm === "em_andamento") {
          if (serialized.isFinalizado) return;
        } else if (
          normalizeText(serialized.statusCliente) !== stFilterNorm &&
          normalizeText(serialized.statusExibicao) !== stFilterNorm
        ) {
          return;
        }
      }

      // Filtro por Período (Data Início e Data Fim)
      if (dtInicioObj || dtFimObj) {
        if (!serialized.dataAbertura) return;
        const dtTicket = new Date(serialized.dataAbertura);
        if (isNaN(dtTicket.getTime())) return;
        if (dtInicioObj && dtTicket < dtInicioObj) return;
        if (dtFimObj && dtTicket > dtFimObj) return;
      }

      // Busca textual (ID, protocolo, título, categoria, localidade, solicitante, time)
      if (filtroSearch) {
        const qNorm = normalizeText(filtroSearch);
        const match =
          normalizeText(serialized.id).includes(qNorm) ||
          normalizeText(serialized.protocolo).includes(qNorm) ||
          normalizeText(serialized.titulo).includes(qNorm) ||
          normalizeText(serialized.categoria).includes(qNorm) ||
          normalizeText(serialized.cidadeUf).includes(qNorm) ||
          normalizeText(serialized.criadoPorNome).includes(qNorm) ||
          normalizeText(serialized.timeCliente).includes(qNorm);

        if (!match) return;
      }

      ticketsFiltrados.push(serialized);
    });

    ticketsFiltrados.sort((a, b) => {
      const dA = a.dataAbertura ? new Date(a.dataAbertura).getTime() : 0;
      const dB = b.dataAbertura ? new Date(b.dataAbertura).getTime() : 0;
      return dB - dA;
    });

    const categoriasDisponiveis = Array.from(categoriasSet).sort((a, b) =>
      a.localeCompare(b, "pt-BR")
    );

    return NextResponse.json({
      usuario: ctx.usuario,
      cliente: ctx.cliente,
      timesVisiveis: ctx.timesVisiveis,
      isRestrictedByTeam: ctx.isRestrictedByTeam,
      categoriasDisponiveis,
      resumo,
      tickets: ticketsFiltrados.slice(0, maxLimit),
      totalEncontrados: ticketsFiltrados.length,
      limiteRetorno: maxLimit,
    });
  } catch (error) {
    console.error(
      "[TICKETS_CLIENTE_HISTORICO_GET]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar o histórico de solicitações.",
      },
      { status: 500 }
    );
  }
}
