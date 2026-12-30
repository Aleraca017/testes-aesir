import { formatDateBr, pad2, parseDateParts, toDateKey } from "@/lib/escalas-utils";
import { formatReaisBrl } from "@/lib/pagamentos";

const TIME_HM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

const WEEKDAYS_PT = [
  "Dom",
  "Seg",
  "Ter",
  "Qua",
  "Qui",
  "Sex",
  "Sáb",
];

export const MODO_HORA_EXCEDENTE = {
  PROPORCIONAL: "proporcional",
  HORA_CHEIA: "hora_cheia",
};

export function roundCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatNumeroPtBr(valor, maxDecimals = 2) {
  const num = Number(valor) || 0;
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function parseTimeParts(timeStr) {
  if (typeof timeStr !== "string") return null;
  const match = TIME_HM_RE.exec(timeStr.trim());
  if (!match) return null;
  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
  };
}

/**
 * Converte data ("YYYY-MM-DD") e hora ("HH:MM") em timestamp UTC absoluto
 * sem depender do fuso horário local do navegador ou de horário de verão.
 */
export function parseDateTimeUtcMs(dateKey, timeStr) {
  const dateParts = parseDateParts(dateKey);
  const timeParts = parseTimeParts(timeStr);
  if (!dateParts || !timeParts) return null;

  return Date.UTC(
    dateParts.year,
    dateParts.monthIndex,
    dateParts.day,
    timeParts.hour,
    timeParts.minute,
    0,
    0
  );
}

/**
 * Soma (ou subtrai) dias civis a uma chave "YYYY-MM-DD".
 */
export function addDaysToDateKey(dateKey, deltaDays = 1) {
  const parts = parseDateParts(dateKey);
  if (!parts || !Number.isInteger(deltaDays)) return "";
  const dt = new Date(
    Date.UTC(parts.year, parts.monthIndex, parts.day + deltaDays)
  );
  return toDateKey(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

/**
 * Diferença em dias civis (calendário) entre duas datas "YYYY-MM-DD".
 */
export function diffCalendarDaysBetween(inicioKey, fimKey) {
  const a = parseDateParts(inicioKey);
  const b = parseDateParts(fimKey);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.year, a.monthIndex, a.day);
  const utcB = Date.UTC(b.year, b.monthIndex, b.day);
  return Math.round((utcB - utcA) / 86400000);
}

/**
 * Formata uma duração em minutos de forma legível (ex.: "5h 30min", "45min", "1d 2h 15min").
 */
export function formatMinutesAsDuration(totalMinutes, { showDays = false } = {}) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (mins === 0) return "0min";

  const days = showDays ? Math.floor(mins / 1440) : 0;
  const remAfterDays = showDays ? mins % 1440 : mins;
  const hours = Math.floor(remAfterDays / 60);
  const minutes = remAfterDays % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${pad2(minutes)}min`);
  return parts.join(" ");
}

/**
 * Formata data e hora abreviada com dia da semana (ex.: "Qui, 24/12/2026 • 22:00").
 */
export function formatWeekdayDateTimeBr(dateKey, timeStr) {
  const dateParts = parseDateParts(dateKey);
  const timeParts = parseTimeParts(timeStr);
  if (!dateParts) return "";

  const weekdayIdx = new Date(
    Date.UTC(dateParts.year, dateParts.monthIndex, dateParts.day)
  ).getUTCDay();
  const weekday = WEEKDAYS_PT[weekdayIdx] || "";
  const formattedDate = formatDateBr(dateKey);

  if (!timeParts) return `${weekday}, ${formattedDate}`;
  return `${weekday}, ${formattedDate} • ${pad2(timeParts.hour)}:${pad2(timeParts.minute)}`;
}

/**
 * Converte valor de odômetro (ex.: "124500", "124.500", "124.500,5", "124,5", "124.5")
 * tratando corretamente separadores de milhar pt-BR (grupos de 3 dígitos após ponto).
 */
export function parseKmOdometer(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    return Math.round(raw * 100) / 100;
  }
  if (typeof raw !== "string") return null;

  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return null;

  let normalized = cleaned;
  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");

  if (hasComma && hasDot) {
    if (normalized.lastIndexOf(",") > normalized.lastIndexOf(".")) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = normalized.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 100) / 100;
}

/**
 * Analisa e valida os campos opcionais de odômetro (KM inicial e KM final).
 */
export function evaluateOdometerInputs(kmInicialInput = "", kmFinalInput = "") {
  const rawInit = String(kmInicialInput ?? "").trim();
  const rawEnd = String(kmFinalInput ?? "").trim();

  if (!rawInit && !rawEnd) {
    return {
      status: "empty",
      informado: false,
      inicial: null,
      final: null,
      rodado: 0,
      message: "",
      invalidInicial: false,
      invalidFinal: false,
    };
  }

  const parsedInit = rawInit ? parseKmOdometer(rawInit) : null;
  const parsedEnd = rawEnd ? parseKmOdometer(rawEnd) : null;

  const initInvalidFormat = Boolean(rawInit) && (parsedInit === null || parsedInit < 0);
  const endInvalidFormat = Boolean(rawEnd) && (parsedEnd === null || parsedEnd < 0);

  if (initInvalidFormat || endInvalidFormat) {
    return {
      status: "invalid",
      informado: false,
      inicial: parsedInit,
      final: parsedEnd,
      rodado: 0,
      message: "Informe valores numéricos válidos (maior ou igual a zero) para o odômetro.",
      invalidInicial: initInvalidFormat,
      invalidFinal: endInvalidFormat,
    };
  }

  if (!rawInit || !rawEnd) {
    return {
      status: "incomplete",
      informado: false,
      inicial: parsedInit,
      final: parsedEnd,
      rodado: 0,
      message: !rawInit
        ? "Informe também o KM inicial do odômetro."
        : "Informe também o KM final do odômetro.",
      invalidInicial: !rawInit,
      invalidFinal: !rawEnd,
    };
  }

  if (parsedEnd < parsedInit) {
    return {
      status: "invalid_order",
      informado: false,
      inicial: parsedInit,
      final: parsedEnd,
      rodado: 0,
      message: `O KM final (${formatNumeroPtBr(parsedEnd)}) não pode ser menor que o KM inicial (${formatNumeroPtBr(parsedInit)}).`,
      invalidInicial: false,
      invalidFinal: true,
    };
  }

  const rodado = Math.round((parsedEnd - parsedInit) * 100) / 100;

  return {
    status: "ok",
    informado: true,
    inicial: parsedInit,
    final: parsedEnd,
    rodado,
    message: "",
    invalidInicial: false,
    invalidFinal: false,
  };
}

/**
 * Calcula o valor completo do acionamento de pronta resposta com base nos
 * parâmetros configurados em Gerência > Valores, intervalo de data/hora e odômetro.
 */
export function calcularProntaResposta({
  valorConfig,
  inicioData,
  inicioHora,
  fimData,
  fimHora,
  kmInicialInput = "",
  kmFinalInput = "",
  modoHoraExcedente = MODO_HORA_EXCEDENTE.PROPORCIONAL,
}) {
  const odometer = evaluateOdometerInputs(kmInicialInput, kmFinalInput);

  if (!valorConfig) {
    return {
      status: "incomplete",
      reason: "missing_tipo",
      odometer,
      message: "Selecione um tipo de acionamento para calcular.",
    };
  }

  const inicioMs = parseDateTimeUtcMs(inicioData, inicioHora);
  const fimMs = parseDateTimeUtcMs(fimData, fimHora);

  if (inicioMs === null || fimMs === null) {
    return {
      status: "incomplete",
      reason: "missing_datetime",
      odometer,
      message:
        inicioMs === null && fimMs === null
          ? "Informe a data e hora de início e término."
          : inicioMs === null
          ? "Informe a data e hora de início."
          : "Informe a data e hora de término.",
    };
  }

  if (fimMs < inicioMs) {
    const canSuggestNextDay =
      inicioData === fimData && Boolean(parseTimeParts(fimHora));
    const suggestedNextDay = canSuggestNextDay
      ? addDaysToDateKey(fimData, 1)
      : "";

    return {
      status: "invalid_range",
      reason: "end_before_start",
      suggestedNextDay,
      odometer,
      message: `O término (${formatDateBr(fimData)} às ${fimHora}) é anterior ao início (${formatDateBr(inicioData)} às ${inicioHora}).`,
    };
  }

  if (
    odometer.status === "invalid" ||
    odometer.status === "incomplete" ||
    odometer.status === "invalid_order"
  ) {
    return {
      status: "invalid_odometer",
      reason: odometer.status,
      odometer,
      message: odometer.message,
    };
  }

  const totalMinutos = Math.round((fimMs - inicioMs) / 60000);
  const totalHorasExatas = totalMinutos / 60;
  const diasCalendario = diffCalendarDaysBetween(inicioData, fimData);
  const atravessaDia = diasCalendario >= 1;

  const valorFixo = roundCurrency(Number(valorConfig.valorFixo) || 0);
  const franquiaHoras = Math.max(0, Number(valorConfig.franquiaHoras) || 0);
  const franquiaKm = Math.max(0, Number(valorConfig.franquiaKm) || 0);
  const valorHoraAdicional = roundCurrency(
    Number(valorConfig.valorHoraAdicional) || 0
  );
  const valorKmAdicional = roundCurrency(
    Number(valorConfig.valorKmAdicional) || 0
  );

  const franquiaMinutos = Math.round(franquiaHoras * 60);
  const excedenteMinutos = Math.max(0, totalMinutos - franquiaMinutos);
  const horasExcedentesExatas = excedenteMinutos / 60;

  const isHoraCheia = modoHoraExcedente === MODO_HORA_EXCEDENTE.HORA_CHEIA;
  const horasExcedentesCobradas =
    excedenteMinutos === 0
      ? 0
      : isHoraCheia
      ? Math.ceil(excedenteMinutos / 60)
      : horasExcedentesExatas;

  const valorHorasExcedentes = roundCurrency(
    horasExcedentesCobradas * valorHoraAdicional
  );

  const kmRodado = odometer.informado ? odometer.rodado : 0;
  const kmExcedente =
    odometer.informado && kmRodado > franquiaKm
      ? Math.round((kmRodado - franquiaKm) * 100) / 100
      : 0;
  const valorKmExcedentes = roundCurrency(kmExcedente * valorKmAdicional);

  const valorTotal = roundCurrency(
    valorFixo + valorHorasExcedentes + valorKmExcedentes
  );

  return {
    status: "ok",
    tipo: valorConfig.tipo,
    modoHoraExcedente,
    odometer,
    periodo: {
      inicioData,
      inicioHora,
      fimData,
      fimHora,
      diasCalendario,
      atravessaDia,
    },
    tempo: {
      totalMinutos,
      totalHorasExatas,
      totalLabel: formatMinutesAsDuration(totalMinutos),
      totalComDiasLabel: formatMinutesAsDuration(totalMinutos, {
        showDays: true,
      }),
      franquiaHoras,
      franquiaMinutos,
      franquiaLabel: formatMinutesAsDuration(franquiaMinutos),
      excedenteMinutos,
      excedenteLabel: formatMinutesAsDuration(excedenteMinutos),
      horasExcedentesExatas,
      horasExcedentesCobradas,
      excedeuFranquia: excedenteMinutos > 0,
    },
    km: {
      informado: odometer.informado,
      inicial: odometer.inicial,
      final: odometer.final,
      rodado: kmRodado,
      franquiaKm,
      excedente: kmExcedente,
      excedeuFranquia: kmExcedente > 0,
    },
    valores: {
      valorFixo,
      valorHoraAdicional,
      valorKmAdicional,
      valorHorasExcedentes,
      valorKmExcedentes,
      valorTotal,
    },
  };
}

/**
 * Gera um demonstrativo em texto puro pronto para copiar/colar.
 */
export function buildMemoriaCalculoTexto(calc) {
  if (!calc || calc.status !== "ok") return "";

  const linhas = [
    `CÁLCULO DE PRONTA RESPOSTA — ${calc.tipo}`,
    `Período: ${formatDateBr(calc.periodo.inicioData)} ${calc.periodo.inicioHora} → ${formatDateBr(calc.periodo.fimData)} ${calc.periodo.fimHora}${
      calc.periodo.atravessaDia
        ? ` (+${calc.periodo.diasCalendario} ${
            calc.periodo.diasCalendario === 1 ? "dia" : "dias"
          })`
        : ""
    } (${calc.tempo.totalLabel})`,
    `Valor fixo (franquia ${formatNumeroPtBr(calc.tempo.franquiaHoras)}h / ${formatNumeroPtBr(calc.km.franquiaKm)} km): ${formatReaisBrl(calc.valores.valorFixo)}`,
  ];

  if (calc.tempo.excedeuFranquia) {
    const modoLabel =
      calc.modoHoraExcedente === MODO_HORA_EXCEDENTE.HORA_CHEIA
        ? "hora cheia"
        : "proporcional";
    linhas.push(
      `Horas excedentes (${calc.tempo.excedenteLabel} • ${formatNumeroPtBr(calc.tempo.horasExcedentesCobradas)}h [${modoLabel}] × ${formatReaisBrl(calc.valores.valorHoraAdicional)}/h): ${formatReaisBrl(calc.valores.valorHorasExcedentes)}`
    );
  } else {
    linhas.push("Horas excedentes: R$ 0,00 (dentro da franquia)");
  }

  if (calc.km.informado) {
    const odometroStr = `${formatNumeroPtBr(calc.km.inicial)} → ${formatNumeroPtBr(calc.km.final)} (${formatNumeroPtBr(calc.km.rodado)} km)`;
    if (calc.km.excedeuFranquia) {
      linhas.push(
        `Odômetro: ${odometroStr} • Excedente (${formatNumeroPtBr(calc.km.excedente)} km × ${formatReaisBrl(calc.valores.valorKmAdicional)}/km): ${formatReaisBrl(calc.valores.valorKmExcedentes)}`
      );
    } else {
      linhas.push(
        `Odômetro: ${odometroStr} (dentro da franquia de ${formatNumeroPtBr(calc.km.franquiaKm)} km)`
      );
    }
  }

  linhas.push(`TOTAL: ${formatReaisBrl(calc.valores.valorTotal)}`);
  return linhas.join("\n");
}
