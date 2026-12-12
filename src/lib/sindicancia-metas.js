import {
  BRT_OFFSET_MS,
  isCanceladoStatus,
  isFinalizadoStatus,
  isSuspensoStatus,
  toMillis,
} from "./sindicancia-tratar.js";

export const META_RECEBIMENTO_ACRESCIMO = 0.07;
export const META_RECEBIMENTO_VALOR_BASE = 50;
export const META_SAUDE_ALVO_PCT = 98;
export const META_SAUDE_VALOR_BASE = 50;
export const ELOGIO_BONUS_VALOR = 10;
export const CRITICA_PENALIDADE_VALOR = -10;

const MONTH_KEY_RE = /^(\d{4})-(\d{2})$/;

const MESES_PT_FULL = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const MESES_PT_SHORT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

export function roundTwo(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Arredondamento inteiro para quantidade de recebimentos:
 * parte decimal <= 0,5 arredonda para baixo; parte decimal > 0,5 arredonda para cima.
 */
export function roundHalfDown(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const flo = Math.floor(num);
  const frac = num - flo;
  return frac - 0.5 > 1e-9 ? flo + 1 : flo;
}

export function getCurrentBrtMonthKey(referenceMs = Date.now()) {
  const brtDate = new Date(referenceMs - BRT_OFFSET_MS);
  const year = brtDate.getUTCFullYear();
  const month = String(brtDate.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function parseMonthKey(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = MONTH_KEY_RE.exec(trimmed);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  return {
    year,
    month,
    key: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`,
  };
}

export function shiftMonthKey(monthKey, deltaMonths) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return null;
  const totalMonths = parsed.year * 12 + (parsed.month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}`;
}

export function formatMonthLabel(monthKey, { short = false } = {}) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return monthKey || "";
  if (short) {
    return `${MESES_PT_SHORT[parsed.month - 1]}/${String(parsed.year).slice(-2)}`;
  }
  return `${MESES_PT_FULL[parsed.month - 1]} de ${parsed.year}`;
}

export function getMonthRangeUtc(monthKey) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return null;
  const nextKey = shiftMonthKey(parsed.key, 1);
  const nextParsed = parseMonthKey(nextKey);
  // 00:00:00 BRT == 03:00:00 UTC
  const startDate = new Date(Date.UTC(parsed.year, parsed.month - 1, 1, 3, 0, 0, 0));
  const endDateExclusive = new Date(
    Date.UTC(nextParsed.year, nextParsed.month - 1, 1, 3, 0, 0, 0)
  );
  return { startDate, endDateExclusive };
}

export function getMetaMonthWindow(selectedMonthKey) {
  const parsed = parseMonthKey(selectedMonthKey);
  if (!parsed) return null;

  const keys = [
    shiftMonthKey(parsed.key, -3),
    shiftMonthKey(parsed.key, -2),
    shiftMonthKey(parsed.key, -1),
    parsed.key,
  ];

  const firstRange = getMonthRangeUtc(keys[0]);
  const lastRange = getMonthRangeUtc(keys[3]);

  return {
    selectedKey: parsed.key,
    priorKeys: keys.slice(0, 3),
    allKeys: keys,
    startDateUtc: firstRange.startDate,
    endDateExclusiveUtc: lastRange.endDateExclusive,
    monthsMeta: keys.map((key, idx) => ({
      key,
      offset: idx - 3, // -3, -2, -1, 0
      labelShort: formatMonthLabel(key, { short: true }),
      labelFull: formatMonthLabel(key, { short: false }),
      isCurrentTarget: idx === 3,
    })),
  };
}

export function getMsBrtMonthKey(ts) {
  const ms = toMillis(ts);
  if (ms === null) return null;
  return getCurrentBrtMonthKey(ms);
}

export function buildSelectableMonths(
  currentMonthKey = getCurrentBrtMonthKey(),
  count = 18
) {
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const key = shiftMonthKey(currentMonthKey, -i);
    if (!key) break;
    list.push({
      key,
      label: formatMonthLabel(key),
      labelShort: formatMonthLabel(key, { short: true }),
      isCurrent: i === 0,
    });
  }
  return list;
}

export function classifySindicanciaSaude(item) {
  if (!item) {
    return {
      saudavel: true,
      foraSaude: false,
      cancelada: false,
      motivoForaSaude: null,
      diasDesvio: 0,
    };
  }

  if (isCanceladoStatus(item.status)) {
    return {
      saudavel: false,
      foraSaude: false,
      cancelada: true,
      motivoForaSaude: null,
      diasDesvio: 0,
    };
  }

  if (isFinalizadoStatus(item.status)) {
    if (item.entregueNoPrazo === false) {
      const desvio =
        typeof item.diasRestantes === "number" && item.diasRestantes < 0
          ? Math.abs(item.diasRestantes)
          : 0;
      return {
        saudavel: false,
        foraSaude: true,
        cancelada: false,
        motivoForaSaude: "finalizada_fora_prazo",
        diasDesvio: desvio,
      };
    }
    return {
      saudavel: true,
      foraSaude: false,
      cancelada: false,
      motivoForaSaude: null,
      diasDesvio: 0,
    };
  }

  if (isSuspensoStatus(item.status)) {
    return {
      saudavel: true,
      foraSaude: false,
      cancelada: false,
      motivoForaSaude: null,
      diasDesvio: 0,
    };
  }

  if (typeof item.diasRestantes === "number" && item.diasRestantes < 0) {
    return {
      saudavel: false,
      foraSaude: true,
      cancelada: false,
      motivoForaSaude: "atrasada_em_aberto",
      diasDesvio: Math.abs(item.diasRestantes),
    };
  }

  return {
    saudavel: true,
    foraSaude: false,
    cancelada: false,
    motivoForaSaude: null,
    diasDesvio: 0,
  };
}

export function calculateSindicanciaMetas({
  selectedMonthKey,
  windowSindicancias = [],
  feedbacks = [],
}) {
  const windowInfo = getMetaMonthWindow(selectedMonthKey);
  if (!windowInfo) {
    throw new Error("Mês selecionado inválido.");
  }

  const byMonthCount = new Map(windowInfo.allKeys.map((k) => [k, 0]));
  const byMonthValidCount = new Map(windowInfo.allKeys.map((k) => [k, 0]));
  const currentMonthItems = [];

  for (const item of windowSindicancias) {
    const mKey = getMsBrtMonthKey(item?.dataSindicancia);
    if (!mKey || !byMonthCount.has(mKey)) continue;
    byMonthCount.set(mKey, byMonthCount.get(mKey) + 1);
    if (!isCanceladoStatus(item?.status)) {
      byMonthValidCount.set(mKey, byMonthValidCount.get(mKey) + 1);
    }
    if (mKey === windowInfo.selectedKey) {
      currentMonthItems.push(item);
    }
  }

  // Pilar 1: Recebimento (média M-3..M-1 sem o atual + 7% = 100% de R$ 50,00; proporcional sem teto)
  const m3 = byMonthCount.get(windowInfo.priorKeys[0]) || 0;
  const m2 = byMonthCount.get(windowInfo.priorKeys[1]) || 0;
  const m1 = byMonthCount.get(windowInfo.priorKeys[2]) || 0;
  const m0 = byMonthCount.get(windowInfo.selectedKey) || 0;

  const mediaUltimos3MesesRaw = (m3 + m2 + m1) / 3;
  const metaRecebimentoRaw =
    mediaUltimos3MesesRaw * (1 + META_RECEBIMENTO_ACRESCIMO);
  const metaQuantidade = roundHalfDown(metaRecebimentoRaw);

  const percentualMetaRecebimentoRaw =
    metaQuantidade > 0
      ? (m0 / metaQuantidade) * 100
      : m0 > 0
      ? 100
      : 0;
  const valorRecebimento = roundTwo(
    (percentualMetaRecebimentoRaw / 100) * META_RECEBIMENTO_VALOR_BASE
  );

  // Pilar 2: Saúde de entrega (98% das válidas recebidas no mês = 100% de R$ 50,00; proporcional sem teto)
  let totalRecebidasMes = currentMonthItems.length;
  let canceladasCount = 0;
  let finalizadasNoPrazoCount = 0;
  let finalizadasForaCount = 0;
  let suspensasCount = 0;
  let emDiaAtivasCount = 0;
  let atrasadasCount = 0;

  const foraSaudeItens = [];
  const mesItensEnriquecidos = [];
  const analistaMap = new Map();
  const clienteMap = new Map();

  for (const item of currentMonthItems) {
    const classif = classifySindicanciaSaude(item);
    const fin = isFinalizadoStatus(item.status);
    const susp = isSuspensoStatus(item.status);

    if (classif.cancelada) {
      canceladasCount += 1;
    } else if (fin) {
      if (classif.foraSaude) finalizadasForaCount += 1;
      else finalizadasNoPrazoCount += 1;
    } else if (susp) {
      suspensasCount += 1;
    } else if (classif.foraSaude) {
      atrasadasCount += 1;
    } else {
      emDiaAtivasCount += 1;
    }

    const enriched = {
      ...item,
      saudeStatus: classif.cancelada
        ? "cancelada"
        : classif.foraSaude
        ? "fora_prazo"
        : "saudavel",
      motivoForaSaude: classif.motivoForaSaude,
      diasDesvio: classif.diasDesvio,
    };
    mesItensEnriquecidos.push(enriched);
    if (classif.foraSaude) {
      foraSaudeItens.push(enriched);
    }

    // Agrega por Analista
    const analistaKey = item.nomeAnalista?.trim() || "Não atribuído";
    const anaAcc = analistaMap.get(analistaKey) || {
      nome: analistaKey,
      total: 0,
      validas: 0,
      saudaveis: 0,
      foraSaude: 0,
      atrasadas: 0,
      finalizadasNoPrazo: 0,
      finalizadasFora: 0,
      suspensas: 0,
      canceladas: 0,
    };
    anaAcc.total += 1;
    if (classif.cancelada) {
      anaAcc.canceladas += 1;
    } else {
      anaAcc.validas += 1;
      if (classif.foraSaude) {
        anaAcc.foraSaude += 1;
        if (fin) anaAcc.finalizadasFora += 1;
        else anaAcc.atrasadas += 1;
      } else {
        anaAcc.saudaveis += 1;
        if (fin) anaAcc.finalizadasNoPrazo += 1;
        else if (susp) anaAcc.suspensas += 1;
      }
    }
    analistaMap.set(analistaKey, anaAcc);

    // Agrega por Cliente
    const clienteKey = item.nomeCliente?.trim() || "Não informado";
    const cliAcc = clienteMap.get(clienteKey) || {
      nome: clienteKey,
      cor: item.clienteCor || "#ef4444",
      prazoDias: item.prazoDias,
      prazoPersonalizado: Boolean(item.prazoPersonalizado),
      total: 0,
      validas: 0,
      saudaveis: 0,
      foraSaude: 0,
      atrasadas: 0,
      finalizadasNoPrazo: 0,
      finalizadasFora: 0,
      suspensas: 0,
      canceladas: 0,
    };
    cliAcc.total += 1;
    if (classif.cancelada) {
      cliAcc.canceladas += 1;
    } else {
      cliAcc.validas += 1;
      if (classif.foraSaude) {
        cliAcc.foraSaude += 1;
        if (fin) cliAcc.finalizadasFora += 1;
        else cliAcc.atrasadas += 1;
      } else {
        cliAcc.saudaveis += 1;
        if (fin) cliAcc.finalizadasNoPrazo += 1;
        else if (susp) cliAcc.suspensas += 1;
      }
    }
    clienteMap.set(clienteKey, cliAcc);
  }

  foraSaudeItens.sort((a, b) => {
    if (b.diasDesvio !== a.diasDesvio) return b.diasDesvio - a.diasDesvio;
    return (
      (toMillis(b.dataSindicancia) || 0) - (toMillis(a.dataSindicancia) || 0)
    );
  });

  const validasMes = totalRecebidasMes - canceladasCount;
  const foraSaudeCount = finalizadasForaCount + atrasadasCount;
  const saudaveisCount = validasMes - foraSaudeCount;

  const saudeEntregaPctRaw =
    validasMes > 0 ? (saudaveisCount / validasMes) * 100 : 0;
  const percentualMetaSaudeRaw =
    validasMes > 0 ? (saudeEntregaPctRaw / META_SAUDE_ALVO_PCT) * 100 : 0;
  const valorSaude = roundTwo(
    (percentualMetaSaudeRaw / 100) * META_SAUDE_VALOR_BASE
  );

  // Pilar 3: Elogios (+R$ 10) e Críticas (-R$ 10)
  let elogiosCount = 0;
  let criticasCount = 0;
  for (const fb of feedbacks) {
    if (fb?.tipo === "elogio") elogiosCount += 1;
    else if (fb?.tipo === "critica") criticasCount += 1;
  }
  const valorElogios = roundTwo(elogiosCount * ELOGIO_BONUS_VALOR);
  const valorCriticas = roundTwo(criticasCount * CRITICA_PENALIDADE_VALOR);
  const saldoElogiosCriticas = roundTwo(valorElogios + valorCriticas);

  const valorTotalMes = roundTwo(
    valorRecebimento + valorSaude + saldoElogiosCriticas
  );

  const addHealthPct = (arr) =>
    arr
      .map((entry) => ({
        ...entry,
        saudePct:
          entry.validas > 0
            ? roundTwo((entry.saudaveis / entry.validas) * 100)
            : 100,
      }))
      .sort(
        (a, b) =>
          b.foraSaude - a.foraSaude ||
          b.total - a.total ||
          a.nome.localeCompare(b.nome, "pt-BR")
      );

  return {
    mes: windowInfo.selectedKey,
    mesLabel: formatMonthLabel(windowInfo.selectedKey),
    semHistoricoPrior: m3 + m2 + m1 === 0,
    serieMensal: windowInfo.monthsMeta.map((m) => ({
      ...m,
      recebidas: byMonthCount.get(m.key) || 0,
      validas: byMonthValidCount.get(m.key) || 0,
    })),
    recebimento: {
      mesesAnteriores: windowInfo.priorKeys.map((k) => ({
        key: k,
        labelShort: formatMonthLabel(k, { short: true }),
        labelFull: formatMonthLabel(k),
        quantidade: byMonthCount.get(k) || 0,
      })),
      mediaUltimos3Meses: roundTwo(mediaUltimos3MesesRaw),
      acrescimoPct: Math.round(META_RECEBIMENTO_ACRESCIMO * 100),
      metaQuantidade,
      recebidoMes: m0,
      percentualAtingido: roundTwo(percentualMetaRecebimentoRaw),
      valorBase: META_RECEBIMENTO_VALOR_BASE,
      valorApurado: valorRecebimento,
    },
    entrega: {
      metaSaudePct: META_SAUDE_ALVO_PCT,
      totalRecebidasMes,
      canceladasCount,
      validasCount: validasMes,
      saudaveisCount,
      foraSaudeCount,
      finalizadasNoPrazoCount,
      finalizadasForaCount,
      emDiaAtivasCount,
      suspensasCount,
      atrasadasCount,
      saudePct: roundTwo(saudeEntregaPctRaw),
      percentualMetaAtingido: roundTwo(percentualMetaSaudeRaw),
      valorBase: META_SAUDE_VALOR_BASE,
      valorApurado: valorSaude,
    },
    feedbacksResumo: {
      elogiosCount,
      criticasCount,
      valorPorElogio: ELOGIO_BONUS_VALOR,
      valorPorCritica: CRITICA_PENALIDADE_VALOR,
      valorElogios,
      valorCriticas,
      saldo: saldoElogiosCriticas,
    },
    consolidado: {
      valorBaseMeta100: META_RECEBIMENTO_VALOR_BASE + META_SAUDE_VALOR_BASE,
      valorRecebimento,
      valorSaude,
      saldoElogiosCriticas,
      valorTotal: valorTotalMes,
    },
    porAnalista: addHealthPct(Array.from(analistaMap.values())),
    porCliente: addHealthPct(Array.from(clienteMap.values())),
    foraSaudeItens,
    sindicanciasMes: mesItensEnriquecidos,
  };
}
