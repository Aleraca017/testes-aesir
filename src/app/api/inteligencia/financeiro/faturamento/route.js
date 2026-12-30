import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { toTrimmedString } from "@/lib/pagamentos";
import {
  PAGAMENTOS_COLLECTION,
  TICKETS_COLLECTION,
  formatPagamentoResponse,
} from "@/lib/pagamentos-server";
import {
  resolveTicketStatusDisplay,
  sanitizeTrilhaStatus,
} from "@/lib/solicitacao-trilha";
import {
  STATUS_FATURAMENTO_OPTIONS,
  formatDateBrSaoPaulo,
  formatDateSlugSaoPaulo,
  getDefaultStatusFaturamentoForTicket,
  isValidStatusFaturamento,
  normalizeText,
  resolveCanonicalUen,
  resolveTicketCompetencia,
  sanitizeConsideracaoFinanceira,
  toDateKeySaoPaulo,
  toIsoOrNull,
} from "@/lib/faturamento";

const ROTA_PERMISSAO = "inteligencia-financeiro-faturamento";
const PERIODO_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function buildMonthBoundsSaoPaulo(ym) {
  const [anoStr, mesStr] = ym.split("-");
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  const proxAno = mes === 12 ? ano + 1 : ano;
  const proxMes = mes === 12 ? 1 : mes + 1;
  const inicioMes = Timestamp.fromDate(
    new Date(`${ano}-${String(mes).padStart(2, "0")}-01T00:00:00.000-03:00`)
  );
  const fimMes = Timestamp.fromDate(
    new Date(
      `${proxAno}-${String(proxMes).padStart(2, "0")}-01T00:00:00.000-03:00`
    )
  );
  return { inicioMes, fimMes };
}

function buildAcoesDisponiveis(access) {
  return {
    verDetalhesAvancados: hasPermission(access, "ver_dados_sensiveis", {
      strict: true,
    }),
  };
}

function chunkArray(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function roundCurrency(val) {
  return Math.round((Number(val) || 0) * 100) / 100;
}

function resolveValorRecebimento(ticketData, clienteObj, configSolic) {
  if (typeof ticketData?.valor === "number" && Number.isFinite(ticketData.valor)) {
    return roundCurrency(ticketData.valor);
  }
  if (
    typeof ticketData?.valorServico === "number" &&
    Number.isFinite(ticketData.valorServico)
  ) {
    return roundCurrency(ticketData.valorServico);
  }
  const solicId = toTrimmedString(ticketData?.solicitacaoId);
  const valorCliente =
    solicId &&
    typeof clienteObj?.tiposPermitidos?.[solicId]?.valor === "number" &&
    Number.isFinite(clienteObj.tiposPermitidos[solicId].valor)
      ? clienteObj.tiposPermitidos[solicId].valor
      : null;
  if (valorCliente !== null) {
    return roundCurrency(valorCliente);
  }
  if (
    typeof configSolic?.valorPadrao === "number" &&
    Number.isFinite(configSolic.valorPadrao)
  ) {
    return roundCurrency(configSolic.valorPadrao);
  }
  return 0;
}

// GET /api/inteligencia/financeiro/faturamento?periodo=YYYY-MM|all
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: ROTA_PERMISSAO,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const periodo = toTrimmedString(searchParams.get("periodo"));

    if (periodo !== "all" && !PERIODO_RE.test(periodo)) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe um período válido (AAAA-MM ou 'all').",
        },
        { status: 400 }
      );
    }

    const acoesDisponiveis = buildAcoesDisponiveis(auth.access);
    const verDetalhesAvancados = Boolean(acoesDisponiveis.verDetalhesAvancados);

    // 1. Carrega configurações de solicitações, clientes e UENs em paralelo
    const [configSnap, clientesSnap, uensSnap] = await Promise.all([
      adminDb.collection("config_solicitacoes").get(),
      adminDb
        .collection("clientes")
        .select(
          "nome",
          "corSistema",
          "uenResponsavelId",
          "uenResponsavelNome",
          "tiposPermitidos"
        )
        .get(),
      adminDb
        .collection("uens")
        .select("nome", "diretoriaID", "diretoriaId")
        .get(),
    ]);

    const configById = new Map();
    const configByName = new Map();
    let hasFimConfigs = false;

    configSnap.forEach((doc) => {
      const d = doc.data() || {};
      const consideracaoFinanceira = sanitizeConsideracaoFinanceira(
        d.consideracaoFinanceira
      );
      if (consideracaoFinanceira === "fim") {
        hasFimConfigs = true;
      }
      const item = {
        id: doc.id,
        nome: toTrimmedString(d.nome),
        valorPadrao:
          typeof d.valorPadrao === "number" && Number.isFinite(d.valorPadrao)
            ? d.valorPadrao
            : 0,
        consideracaoFinanceira,
        trilhaStatus: sanitizeTrilhaStatus(d.trilhaStatus),
      };
      configById.set(doc.id, item);
      if (item.nome) {
        configByName.set(normalizeText(item.nome), item);
      }
    });

    const clientesMap = new Map();
    clientesSnap.forEach((doc) => {
      const d = doc.data() || {};
      clientesMap.set(doc.id, {
        id: doc.id,
        nome: toTrimmedString(d.nome),
        corSistema: toTrimmedString(d.corSistema) || "#3b82f6",
        uenResponsavelId: toTrimmedString(d.uenResponsavelId),
        uenResponsavelNome: toTrimmedString(d.uenResponsavelNome),
        tiposPermitidos:
          d.tiposPermitidos && typeof d.tiposPermitidos === "object"
            ? d.tiposPermitidos
            : {},
      });
    });

    const uensMap = new Map();
    uensSnap.forEach((doc) => {
      const d = doc.data() || {};
      uensMap.set(doc.id, {
        id: doc.id,
        nome: toTrimmedString(d.nome),
      });
    });

    // 2. Busca tickets candidatos com queries simples (sem exigir índices compostos)
    const candidateTicketsMap = new Map();
    if (periodo === "all") {
      const snap = await adminDb.collection(TICKETS_COLLECTION).get();
      snap.forEach((doc) => {
        candidateTicketsMap.set(doc.id, { id: doc.id, ...(doc.data() || {}) });
      });
    } else {
      const { inicioMes, fimMes } = buildMonthBoundsSaoPaulo(periodo);
      const ticketsRef = adminDb.collection(TICKETS_COLLECTION);

      const queries = [
        ticketsRef
          .where("dataAbertura", ">=", inicioMes)
          .where("dataAbertura", "<", fimMes)
          .get(),
        ticketsRef
          .where("criadoEm", ">=", inicioMes)
          .where("criadoEm", "<", fimMes)
          .get(),
      ];

      if (hasFimConfigs) {
        queries.push(
          ticketsRef
            .where("dataConclusao", ">=", inicioMes)
            .where("dataConclusao", "<", fimMes)
            .get(),
          ticketsRef
            .where("dataCancelamento", ">=", inicioMes)
            .where("dataCancelamento", "<", fimMes)
            .get(),
          ticketsRef
            .where("ultimaAtualizacao", ">=", inicioMes)
            .where("ultimaAtualizacao", "<", fimMes)
            .get()
        );
      }

      const snaps = await Promise.all(queries);
      for (const snap of snaps) {
        snap.forEach((doc) => {
          if (!candidateTicketsMap.has(doc.id)) {
            candidateTicketsMap.set(doc.id, {
              id: doc.id,
              ...(doc.data() || {}),
            });
          }
        });
      }
    }

    // 3. Aplica a regra de competência mensal (inicio | fim) em fuso de São Paulo
    const matchedTickets = [];
    for (const ticket of candidateTicketsMap.values()) {
      const solicId = toTrimmedString(ticket.solicitacaoId);
      const solicNome = toTrimmedString(
        ticket.solicitacaoNome || ticket.categoria
      );
      const configSolic =
        (solicId ? configById.get(solicId) : null) ||
        (solicNome ? configByName.get(normalizeText(solicNome)) : null) ||
        null;

      const competencia = resolveTicketCompetencia({
        ticket,
        consideracaoFinanceira: configSolic?.consideracaoFinanceira || "inicio",
      });

      if (periodo !== "all" && competencia.mesCompetencia !== periodo) {
        continue;
      }

      matchedTickets.push({
        ticket,
        configSolic,
        competencia,
      });
    }

    // 4. Carrega pagamentos vinculados aos tickets filtrados
    const pagamentosPorTicket = new Map();
    if (matchedTickets.length > 0) {
      const matchedIdSet = new Set(matchedTickets.map((item) => item.ticket.id));

      if (periodo === "all" && matchedTickets.length > 150) {
        const pagSnap = await adminDb
          .collection(PAGAMENTOS_COLLECTION)
          .where("origem", "==", "ticket")
          .get();

        pagSnap.forEach((doc) => {
          const data = doc.data() || {};
          const tId = toTrimmedString(data.ticketId);
          if (!tId || !matchedIdSet.has(tId)) return;
          if (!pagamentosPorTicket.has(tId)) {
            pagamentosPorTicket.set(tId, []);
          }
          pagamentosPorTicket.get(tId).push({
            rawStatusFaturamento: data.statusFaturamento,
            formatted: formatPagamentoResponse(doc.id, data),
          });
        });
      } else {
        const chunks = chunkArray(Array.from(matchedIdSet), 30);
        const pagSnaps = await Promise.all(
          chunks.map((chunk) =>
            adminDb
              .collection(PAGAMENTOS_COLLECTION)
              .where("ticketId", "in", chunk)
              .get()
          )
        );
        for (const snap of pagSnaps) {
          snap.forEach((doc) => {
            const data = doc.data() || {};
            const tId = toTrimmedString(data.ticketId);
            if (!tId) return;
            if (!pagamentosPorTicket.has(tId)) {
              pagamentosPorTicket.set(tId, []);
            }
            pagamentosPorTicket.get(tId).push({
              rawStatusFaturamento: data.statusFaturamento,
              formatted: formatPagamentoResponse(doc.id, data),
            });
          });
        }
      }
    }

    // 5. Ordenação cronológica ascendente para gerar seqId estável
    matchedTickets.sort((a, b) => {
      const msA =
        toIsoOrNull(
          a.competencia.dataCompetenciaIso || a.competencia.dataAberturaIso
        ) || "";
      const msB =
        toIsoOrNull(
          b.competencia.dataCompetenciaIso || b.competencia.dataAberturaIso
        ) || "";
      const tA = msA ? new Date(msA).getTime() : 0;
      const tB = msB ? new Date(msB).getTime() : 0;
      if (tA !== tB) return tA - tB;

      const abA = a.competencia.dataAberturaIso
        ? new Date(a.competencia.dataAberturaIso).getTime()
        : 0;
      const abB = b.competencia.dataAberturaIso
        ? new Date(b.competencia.dataAberturaIso).getTime()
        : 0;
      if (abA !== abB) return abA - abB;

      return a.ticket.id.localeCompare(b.ticket.id);
    });

    // 6. Monta as linhas finais
    const rows = matchedTickets.map(({ ticket, configSolic, competencia }, idx) => {
      const ticketId = ticket.id;
      const protocolo =
        toTrimmedString(ticket.protocolo) || ticketId.slice(0, 8).toUpperCase();

      const rawPagamentos = (pagamentosPorTicket.get(ticketId) || []).sort(
        (a, b) => {
          const dA =
            a.formatted.criadoEm || a.formatted.inicio
              ? new Date(a.formatted.criadoEm || a.formatted.inicio).getTime()
              : 0;
          const dB =
            b.formatted.criadoEm || b.formatted.inicio
              ? new Date(b.formatted.criadoEm || b.formatted.inicio).getTime()
              : 0;
          return dA - dB;
        }
      );

      const firstPag = rawPagamentos[0]?.formatted || null;
      const seqId =
        typeof ticket.faturamentoSeqId === "number" &&
        Number.isFinite(ticket.faturamentoSeqId)
          ? ticket.faturamentoSeqId
          : idx + 1;

      const clienteObj = ticket.clienteId
        ? clientesMap.get(String(ticket.clienteId).trim()) || null
        : null;
      const cliente =
        clienteObj?.nome ||
        toTrimmedString(ticket.clienteNome) ||
        firstPag?.clienteNome ||
        "Não informado";
      const clienteCor =
        clienteObj?.corSistema ||
        toTrimmedString(ticket.clienteCor) ||
        "#3b82f6";

      const servico =
        toTrimmedString(ticket.solicitacaoNome || ticket.categoria) ||
        configSolic?.nome ||
        firstPag?.ticketTipoNome ||
        "Não especificado";

      const rawUenId = toTrimmedString(ticket.uenId);
      const pagWithUen = rawPagamentos.find((p) => p.formatted.uenNome)?.formatted;
      const resolvedUenNome =
        (rawUenId ? uensMap.get(rawUenId)?.nome : "") ||
        toTrimmedString(ticket.uenNome) ||
        pagWithUen?.uenNome ||
        (clienteObj?.uenResponsavelId
          ? uensMap.get(clienteObj.uenResponsavelId)?.nome
          : "") ||
        clienteObj?.uenResponsavelNome ||
        "";

      const uen = resolveCanonicalUen({
        uenId: rawUenId || clienteObj?.uenResponsavelId || "",
        uenNome: resolvedUenNome,
      });

      const statusDisplayRaw = resolveTicketStatusDisplay(
        ticket,
        configSolic?.trilhaStatus || null
      );
      const statusTicketDisplay = {
        label: statusDisplayRaw.label,
        macroLabel: statusDisplayRaw.macroLabel,
        className: statusDisplayRaw.className,
        dotClass: statusDisplayRaw.colorCfg?.dotClass || "bg-zinc-400",
        isSuspenso: Boolean(statusDisplayRaw.isSuspenso),
        isTerminal: Boolean(statusDisplayRaw.isTerminal),
      };

      const valorPagoNum = roundCurrency(
        rawPagamentos.reduce(
          (acc, entry) => acc + (Number(entry.formatted.valor) || 0),
          0
        )
      );
      const valorExtraTotalNum = roundCurrency(
        rawPagamentos.reduce(
          (acc, entry) =>
            acc +
            (entry.formatted.valorExtra
              ? Number(entry.formatted.valorExtraQtd) || 0
              : 0),
          0
        )
      );
      const valorRecebimentoNum = resolveValorRecebimento(
        ticket,
        clienteObj,
        configSolic
      );

      const statusFromTicket = isValidStatusFaturamento(ticket.statusFaturamento)
        ? ticket.statusFaturamento
        : null;
      const statusFromPag =
        rawPagamentos.find((entry) =>
          isValidStatusFaturamento(entry.rawStatusFaturamento)
        )?.rawStatusFaturamento || null;
      const statusDefault = getDefaultStatusFaturamentoForTicket(
        ticket,
        configSolic?.trilhaStatus || null
      );
      const status = statusFromTicket || statusFromPag || statusDefault;

      const clienteSlug = cliente.trim().replace(/\s+/g, "_");
      const recebimentoSlug = formatDateSlugSaoPaulo(competencia.dataAberturaIso);
      const relatorioCodigo = `${seqId}_${recebimentoSlug}_${clienteSlug}_${protocolo}`;

      const pagamentosDetalhados = rawPagamentos.map((entry, pIdx) => {
        const p = entry.formatted;
        const horaQtd = Number(p.horaAdicionalQtd) || 0;
        const kmQtd = Number(p.kmAdicionalQtd) || 0;

        return {
          id: p.id,
          ordem: pIdx + 1,
          tipo: p.tipo,
          status: p.status,
          valor: roundCurrency(p.valor),
          horaAdicional: Boolean(p.horaAdicional),
          horaAdicionalQtd: horaQtd,
          horaAdicionalStr:
            p.horaAdicional && horaQtd > 0 ? `+${horaQtd}h` : "0h",
          kmAdicional: Boolean(p.kmAdicional),
          kmAdicionalQtd: kmQtd,
          kmAdicionalStr: p.kmAdicional && kmQtd > 0 ? `+${kmQtd} km` : "0 km",
          valorExtra: Boolean(p.valorExtra),
          valorExtraQtd: roundCurrency(p.valorExtraQtd),
          apoioNome: p.apoioNome || "—",
          apoioGrupo: p.apoioGrupo || "",
          ...(verDetalhesAvancados ? { apoioIdSci2: p.apoioIdSci2 } : {}),
          criadoPorNome: p.criadoPorNome || "",
          criadoPorEmail: p.criadoPorEmail || "",
          inicio: p.inicio,
          fim: p.fim,
          criadoEm: p.criadoEm,
          dataPagamentoStr: formatDateBrSaoPaulo(p.criadoEm || p.inicio, true),
          objetivo: p.objetivo || "",
          observacao: p.observacao || "",
          notaFiscalUrl: p.notaFiscalUrl || "",
          lancadoEm: p.lancadoEm,
          lancadoPor: p.lancadoPor || "",
          lancamentoTipo: p.lancamentoTipo || "",
        };
      });

      return {
        ticketId,
        seqId,
        protocolo,
        titulo: toTrimmedString(ticket.titulo),
        uenKey: uen.key,
        uenNome: uen.label,
        uenSigla: uen.sigla,
        cliente,
        clienteCor,
        servico,
        consideracaoFinanceira: competencia.consideracaoFinanceira,
        recebimentoIso: competencia.dataAberturaIso,
        recebimentoDateKey: toDateKeySaoPaulo(competencia.dataAberturaIso),
        recebimentoStr: formatDateBrSaoPaulo(competencia.dataAberturaIso),
        finalizacaoIso: competencia.dataFinalizacaoIso,
        finalizacaoStr: formatDateBrSaoPaulo(competencia.dataFinalizacaoIso),
        dataCompetenciaIso: competencia.dataCompetenciaIso,
        dataCompetenciaDateKey: competencia.dataCompetenciaDateKey,
        mesCompetencia: competencia.mesCompetencia,
        statusTicketDisplay,
        status,
        relatorioCodigo,
        valorPagoNum,
        valorRecebimentoNum,
        valorExtraTotalNum,
        quantidadePagamentos: pagamentosDetalhados.length,
        pagamentos: pagamentosDetalhados,
      };
    });

    // Exibe do mais recente para o mais antigo por padrão
    rows.reverse();

    return NextResponse.json({
      periodo,
      rows,
      acoesDisponiveis,
    });
  } catch (error) {
    console.error(
      "[INTELIGENCIA_FINANCEIRO_FATURAMENTO_GET]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar os dados de faturamento.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/financeiro/faturamento
// Body: { ticketId: string, statusFaturamento: string }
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
      rota: ROTA_PERMISSAO,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    let body = null;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { code: "INVALID_JSON", error: "Corpo da requisição inválido." },
        { status: 400 }
      );
    }

    const ticketId = toTrimmedString(body?.ticketId);
    const statusFaturamento = toTrimmedString(body?.statusFaturamento);

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket obrigatório." },
        { status: 400 }
      );
    }

    if (!STATUS_FATURAMENTO_OPTIONS.includes(statusFaturamento)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Status de faturamento inválido." },
        { status: 400 }
      );
    }

    const ticketRef = adminDb.collection(TICKETS_COLLECTION).doc(ticketId);
    const [ticketSnap, pagamentosSnap] = await Promise.all([
      ticketRef.get(),
      adminDb
        .collection(PAGAMENTOS_COLLECTION)
        .where("ticketId", "==", ticketId)
        .get(),
    ]);

    if (!ticketSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Ticket não encontrado." },
        { status: 404 }
      );
    }

    const statusAnterior = ticketSnap.data()?.statusFaturamento || null;
    const agora = Timestamp.now();
    const batch = adminDb.batch();

    // Importante: não alterar ultimaAtualizacao/atualizadoEm para preservar a competência de tickets legados
    batch.update(ticketRef, {
      statusFaturamento,
      faturamentoAtualizadoEm: agora,
      faturamentoAtualizadoPorUid: auth.access.uid,
    });

    pagamentosSnap.forEach((doc) => {
      batch.update(doc.ref, { statusFaturamento });
    });

    await batch.commit();

    await auditLog("faturamento_status_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      ticketId,
      statusAnterior,
      statusFaturamento,
      pagamentosAtualizados: pagamentosSnap.size,
    });

    return NextResponse.json({
      ok: true,
      ticketId,
      statusFaturamento,
    });
  } catch (error) {
    console.error(
      "[INTELIGENCIA_FINANCEIRO_FATURAMENTO_PATCH]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar o status de faturamento.",
      },
      { status: 500 }
    );
  }
}
