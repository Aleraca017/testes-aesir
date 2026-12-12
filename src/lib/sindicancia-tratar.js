export const DEFAULT_PRAZO_DIAS = 20;
export const DAY_MS = 86_400_000;
export const BRT_OFFSET_MS = 3 * 3_600_000;

export const STATUS_PENDENTE = "PENDENTE";
export const STATUS_EM_ANALISE = "EM ANÁLISE";
export const STATUS_CAMPO = "CAMPO";
export const STATUS_RELATORIO = "RELATÓRIO";
export const STATUS_SUSPENSO = "SUSPENSO";
export const STATUS_FINALIZADO = "FINALIZADO";
export const STATUS_CANCELADO = "CANCELADO";

export const SINDICANCIA_SEQUENCIA_FIXA = [
  STATUS_PENDENTE,
  STATUS_EM_ANALISE,
  STATUS_CAMPO,
  STATUS_RELATORIO,
  STATUS_FINALIZADO,
];

export function normalizeStatusKey(value) {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

export function isPendenteStatus(status) {
  return normalizeStatusKey(status) === "PENDENTE";
}

export function isEmAnaliseStatus(status) {
  return normalizeStatusKey(status) === "EM ANALISE";
}

export function isCampoStatus(status) {
  return normalizeStatusKey(status) === "CAMPO";
}

export function isRelatorioStatus(status) {
  return normalizeStatusKey(status) === "RELATORIO";
}

export function isSuspensoStatus(status) {
  return normalizeStatusKey(status) === "SUSPENSO";
}

export function isFinalizadoStatus(status) {
  const key = normalizeStatusKey(status);
  return key === "FINALIZADO" || key === "FINALIZADA";
}

export function isCanceladoStatus(status) {
  const key = normalizeStatusKey(status);
  return key === "CANCELADO" || key === "CANCELADA";
}

export function isTerminalStatus(status) {
  return isFinalizadoStatus(status) || isCanceladoStatus(status);
}

export function toMillis(ts) {
  if (ts === null || ts === undefined) return null;
  if (typeof ts === "number" && Number.isFinite(ts)) return ts;
  if (ts instanceof Date) {
    const ms = ts.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof ts?.toDate === "function") {
    const dt = ts.toDate();
    const ms = dt?.getTime?.();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof ts?._seconds === "number") {
    return ts._seconds * 1000 + Math.floor((ts._nanoseconds || 0) / 1e6);
  }
  if (typeof ts?.seconds === "number") {
    return ts.seconds * 1000 + Math.floor((ts.nanoseconds || 0) / 1e6);
  }
  if (typeof ts === "string") {
    const parsed = new Date(ts);
    const ms = parsed.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function toIsoOrNull(ts) {
  const ms = toMillis(ts);
  return ms !== null ? new Date(ms).toISOString() : null;
}

export function toBrtDayNumber(ms) {
  return Math.floor((ms - BRT_OFFSET_MS) / DAY_MS);
}

export function brtDayMiddayIso(dayNumber) {
  return new Date(dayNumber * DAY_MS + 12 * 3_600_000).toISOString();
}

export function brtDayEndDate(dayNumber) {
  return new Date(dayNumber * DAY_MS + (DAY_MS - 1) + BRT_OFFSET_MS);
}

function getSequentialTransitions({
  currentStatus,
  statusAntesSuspensao,
}) {
  const sequencia = SINDICANCIA_SEQUENCIA_FIXA;

  if (isTerminalStatus(currentStatus)) {
    const fin = isFinalizadoStatus(currentStatus);
    const canc = isCanceladoStatus(currentStatus);
    return {
      canUpdate: false,
      isTerminal: true,
      isCurrentTerminal: true,
      isFinalizado: fin,
      isCancelado: canc,
      isSuspenso: false,
      currentIndex: fin ? sequencia.length - 1 : -1,
      nextSequentialStatus: null,
      resumeStatus: null,
      canSuspend: false,
      canCancel: false,
      allowedStatuses: [],
    };
  }

  if (isSuspensoStatus(currentStatus)) {
    const prevClean =
      typeof statusAntesSuspensao === "string" ? statusAntesSuspensao.trim() : "";
    const prevKey = normalizeStatusKey(prevClean);
    const prevIndex = prevKey
      ? sequencia.findIndex((s) => normalizeStatusKey(s) === prevKey)
      : -1;

    const allowedStatuses = [];
    let resumeStatus = null;
    let nextSequentialStatus = null;

    if (prevIndex >= 0) {
      resumeStatus = sequencia[prevIndex];
      allowedStatuses.push({
        status: resumeStatus,
        kind: "resume",
        label: `Retomar para ${resumeStatus}`,
      });

      if (prevIndex + 1 < sequencia.length) {
        nextSequentialStatus = sequencia[prevIndex + 1];
        allowedStatuses.push({
          status: nextSequentialStatus,
          kind: "advance",
          label: `Avançar para ${nextSequentialStatus}`,
        });

        // Permite pular CAMPO ao retomar caso estivesse em EM ANÁLISE
        if (isCampoStatus(nextSequentialStatus) && prevIndex + 2 < sequencia.length) {
          allowedStatuses.push({
            status: sequencia[prevIndex + 2],
            kind: "advance",
            optionalSkip: true,
            label: `Pular campo e avançar para ${sequencia[prevIndex + 2]}`,
          });
        }
      }
    } else {
      if (prevClean && !isSuspensoStatus(prevClean) && !isTerminalStatus(prevClean)) {
        resumeStatus = prevClean;
        allowedStatuses.push({
          status: resumeStatus,
          kind: "resume",
          label: `Retomar para ${resumeStatus}`,
        });
      }

      nextSequentialStatus = sequencia[1]; // EM ANÁLISE
      allowedStatuses.push({
        status: STATUS_PENDENTE,
        kind: "advance",
        label: `Retomar para ${STATUS_PENDENTE}`,
      });
      allowedStatuses.push({
        status: nextSequentialStatus,
        kind: "advance",
        label: `Avançar para ${nextSequentialStatus}`,
      });
    }

    allowedStatuses.push({
      status: STATUS_CANCELADO,
      kind: "cancel",
      label: STATUS_CANCELADO,
    });

    return {
      canUpdate: true,
      isTerminal: false,
      isCurrentTerminal: false,
      isFinalizado: false,
      isCancelado: false,
      isSuspenso: true,
      currentIndex: prevIndex,
      nextSequentialStatus,
      resumeStatus,
      canSuspend: false,
      canCancel: true,
      allowedStatuses,
    };
  }

  const currentKey = normalizeStatusKey(currentStatus);
  const currentIndex = sequencia.findIndex(
    (s) => normalizeStatusKey(s) === currentKey
  );

  const allowedStatuses = [];
  let nextSequentialStatus = null;

  if (currentIndex >= 0) {
    if (currentIndex + 1 < sequencia.length) {
      nextSequentialStatus = sequencia[currentIndex + 1];
      allowedStatuses.push({
        status: nextSequentialStatus,
        kind: "advance",
        label: nextSequentialStatus,
      });

      // CAMPO é opcional: estando em EM ANÁLISE, permite pular diretamente para RELATÓRIO
      if (
        isCampoStatus(nextSequentialStatus) &&
        currentIndex + 2 < sequencia.length
      ) {
        allowedStatuses.push({
          status: sequencia[currentIndex + 2],
          kind: "advance",
          optionalSkip: true,
          label: sequencia[currentIndex + 2],
        });
      }
    }
  } else {
    // Registro legado fora do fluxo padrão pode iniciar em EM ANÁLISE ou ir para CAMPO/RELATÓRIO
    nextSequentialStatus = STATUS_EM_ANALISE;
    allowedStatuses.push({
      status: STATUS_EM_ANALISE,
      kind: "advance",
      label: STATUS_EM_ANALISE,
    });
  }

  // SUSPENSO e CANCELADO são permitidos em qualquer etapa aberta
  allowedStatuses.push({
    status: STATUS_SUSPENSO,
    kind: "suspend",
    label: STATUS_SUSPENSO,
  });
  allowedStatuses.push({
    status: STATUS_CANCELADO,
    kind: "cancel",
    label: STATUS_CANCELADO,
  });

  return {
    canUpdate: true,
    isTerminal: false,
    isCurrentTerminal: false,
    isFinalizado: false,
    isCancelado: false,
    isSuspenso: false,
    currentIndex,
    nextSequentialStatus,
    resumeStatus: null,
    canSuspend: true,
    canCancel: true,
    allowedStatuses,
  };
}

export function getAllowedTransitions({
  currentStatus,
  statusAntesSuspensao,
  allowAnyOrder = false,
}) {
  const normal = getSequentialTransitions({
    currentStatus,
    statusAntesSuspensao,
  });

  if (!allowAnyOrder) {
    return {
      ...normal,
      allowAnyOrder: false,
    };
  }

  const currentKey = normalizeStatusKey(currentStatus);
  const existingKeys = new Set(
    normal.allowedStatuses.map((opt) => normalizeStatusKey(opt.status))
  );
  const allowedStatuses = [...normal.allowedStatuses];

  const allTargets = [
    ...SINDICANCIA_SEQUENCIA_FIXA,
    STATUS_SUSPENSO,
    STATUS_CANCELADO,
  ];

  for (const candidate of allTargets) {
    const candidateKey = normalizeStatusKey(candidate);
    if (candidateKey === currentKey || existingKeys.has(candidateKey)) {
      continue;
    }
    existingKeys.add(candidateKey);
    allowedStatuses.push({
      status: candidate,
      kind: isSuspensoStatus(candidate)
        ? "suspend"
        : isCanceladoStatus(candidate)
        ? "cancel"
        : "free",
      freeOrder: true,
      label: candidate,
    });
  }

  return {
    ...normal,
    canUpdate: true,
    isTerminal: false,
    canSuspend: !normal.isSuspenso,
    canCancel: !normal.isCancelado,
    allowAnyOrder: true,
    allowedStatuses,
  };
}

export function computeSuspensionBreakdown({
  historico = [],
  diasSuspensosStored,
  tempoSuspensoMsStored,
  suspensoEm,
  currentStatus,
  referenceMs,
}) {
  const refMs = Number.isFinite(referenceMs) ? referenceMs : Date.now();
  const sortedHist = Array.isArray(historico)
    ? [...historico]
        .map((entry, idx) => ({
          ...entry,
          _idx: idx,
          _ms: toMillis(entry?.data),
        }))
        .sort((a, b) => {
          const mA = a._ms ?? 0;
          const mB = b._ms ?? 0;
          if (mA !== mB) return mA - mB;
          return a._idx - b._idx;
        })
    : [];

  let histCompletedDays = 0;
  let histCompletedMs = 0;
  let openStartMs = null;
  let lastNonSuspensoStatus = null;
  let lastFinalizadoMs = null;
  let passouPorCampo = false;

  for (const entry of sortedHist) {
    if (entry?.tipoAlteracao === "edicao_dados") {
      continue;
    }
    const st = typeof entry?.status === "string" ? entry.status.trim() : "";
    const entryMs = entry._ms;

    if (isCampoStatus(st)) {
      passouPorCampo = true;
    }

    if (isSuspensoStatus(st)) {
      if (openStartMs === null && entryMs !== null) {
        openStartMs = entryMs;
      }
    } else {
      if (st && !isTerminalStatus(st)) {
        lastNonSuspensoStatus = st;
      }
      if (isFinalizadoStatus(st) && entryMs !== null) {
        lastFinalizadoMs = entryMs;
      }
      if (openStartMs !== null && entryMs !== null) {
        histCompletedDays += Math.max(
          0,
          toBrtDayNumber(entryMs) - toBrtDayNumber(openStartMs)
        );
        histCompletedMs += Math.max(0, entryMs - openStartMs);
        openStartMs = null;
      }
    }
  }

  const hasStoredDays =
    typeof diasSuspensosStored === "number" &&
    Number.isFinite(diasSuspensosStored) &&
    diasSuspensosStored >= 0;

  const completedDays = hasStoredDays
    ? Math.trunc(diasSuspensosStored)
    : histCompletedDays;

  const hasStoredMs =
    typeof tempoSuspensoMsStored === "number" &&
    Number.isFinite(tempoSuspensoMsStored) &&
    tempoSuspensoMsStored >= 0;

  const completedMs = hasStoredMs ? tempoSuspensoMsStored : histCompletedMs;

  const currentlySuspenso = isSuspensoStatus(currentStatus);
  const storedSuspensoMs = toMillis(suspensoEm);
  const activeStartMs = currentlySuspenso ? storedSuspensoMs ?? openStartMs : null;

  const currentOpenDays =
    currentlySuspenso && activeStartMs !== null
      ? Math.max(0, toBrtDayNumber(refMs) - toBrtDayNumber(activeStartMs))
      : 0;

  const currentOpenMs =
    currentlySuspenso && activeStartMs !== null
      ? Math.max(0, refMs - activeStartMs)
      : 0;

  return {
    completedDays,
    completedMs,
    currentOpenDays,
    currentOpenMs,
    totalDays: completedDays + currentOpenDays,
    totalMs: completedMs + currentOpenMs,
    activeStartMs,
    lastNonSuspensoStatus,
    lastFinalizadoMs,
    passouPorCampo,
  };
}

export function calculateSindicanciaPrazo({
  dataAbertura,
  prazoDias,
  historico = [],
  diasSuspensosStored,
  tempoSuspensoMsStored,
  suspensoEm,
  currentStatus,
  dataFinalizacao,
  entregueNoPrazoStored,
  referenceMs,
}) {
  const refMs = Number.isFinite(referenceMs) ? referenceMs : Date.now();
  const effectivePrazoDias =
    typeof prazoDias === "number" && Number.isInteger(prazoDias) && prazoDias >= 0
      ? prazoDias
      : DEFAULT_PRAZO_DIAS;

  const sortedHistMs = Array.isArray(historico)
    ? historico.map((h) => toMillis(h?.data)).filter((m) => m !== null)
    : [];
  const earliestHistMs =
    sortedHistMs.length > 0 ? Math.min(...sortedHistMs) : null;

  const aberturaMs = toMillis(dataAbertura) ?? earliestHistMs ?? refMs;
  const openedDay = toBrtDayNumber(aberturaMs);

  const suspension = computeSuspensionBreakdown({
    historico,
    diasSuspensosStored,
    tempoSuspensoMsStored,
    suspensoEm,
    currentStatus,
    referenceMs: refMs,
  });

  const baseDueDay = openedDay + effectivePrazoDias;
  const adjustedDueDay = baseDueDay + suspension.totalDays;

  const finalizado = isFinalizadoStatus(currentStatus);
  const cancelado = isCanceladoStatus(currentStatus);
  const finalMs = finalizado
    ? toMillis(dataFinalizacao) ?? suspension.lastFinalizadoMs ?? refMs
    : null;

  let entregueNoPrazo = null;
  let diasRestantes = null;

  if (finalizado) {
    const deliveredDay = toBrtDayNumber(finalMs);
    entregueNoPrazo =
      typeof entregueNoPrazoStored === "boolean"
        ? entregueNoPrazoStored
        : deliveredDay <= adjustedDueDay;
    diasRestantes = adjustedDueDay - deliveredDay;
  } else if (cancelado) {
    entregueNoPrazo = null;
    diasRestantes = null;
  } else {
    const todayDay = toBrtDayNumber(refMs);
    diasRestantes = adjustedDueDay - todayDay;
  }

  return {
    prazoDias: effectivePrazoDias,
    diasSuspensos: suspension.completedDays,
    diasSuspensaoAtual: suspension.currentOpenDays,
    diasSuspensosTotal: suspension.totalDays,
    tempoSuspensoMs: suspension.totalMs,
    dataAberturaIso: new Date(aberturaMs).toISOString(),
    dataLimiteBaseIso: brtDayMiddayIso(baseDueDay),
    dataLimiteIso: brtDayMiddayIso(adjustedDueDay),
    dataLimiteEndDate: brtDayEndDate(adjustedDueDay),
    diasRestantes,
    entregueNoPrazo,
    dataFinalizacaoIso: finalMs !== null ? new Date(finalMs).toISOString() : null,
    suspensoEmIso:
      suspension.activeStartMs !== null
        ? new Date(suspension.activeStartMs).toISOString()
        : null,
    lastNonSuspensoStatus: suspension.lastNonSuspensoStatus,
    passouPorCampo:
      suspension.passouPorCampo || isCampoStatus(currentStatus),
  };
}
