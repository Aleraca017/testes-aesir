const PLACA_ANTIGA_RE = /^[A-Z]{3}\d{4}$/;
const PLACA_MERCOSUL_RE = /^[A-Z]{3}\d[A-Z]\d{2}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MAX_DESCRIPTION_LENGTH = 5000;
export const MIN_DESCRIPTION_LENGTH = 5;

export function toTrimmedString(value) {
  if (typeof value !== "string") return "";
  return value.trim();
}

export function toPositiveInt(value) {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

/**
 * Formata a entrada de placa enquanto o usuário digita:
 * mantém maiúsculas e caracteres alfanuméricos (permitindo hífen opcional no padrão antigo).
 */
export function sanitizePlacaInput(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");

  // Evita múltiplos hífens e limita a 7 caracteres alfanuméricos
  const noHyphen = cleaned.replace(/-/g, "").slice(0, 7);
  if (cleaned.includes("-") && noHyphen.length > 3 && PLACA_ANTIGA_RE.test(noHyphen)) {
    return `${noHyphen.slice(0, 3)}-${noHyphen.slice(3)}`;
  }
  // Enquanto digita padrão antigo com hífen (ex: "ABC-12")
  if (cleaned.length <= 8 && /^[A-Z]{3}-[0-9]{0,4}$/.test(cleaned)) {
    return cleaned;
  }
  return noHyphen;
}

/**
 * Normaliza placa para envio (maiúscula, sem hífen, 7 caracteres alfanuméricos).
 */
export function normalizePlaca(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .trim();
}

/**
 * Valida placa brasileira nos padrões antigo (XXX-0000 / XXX0000) e Mercosul (XXX0X00).
 * Retorna o valor normalizado sem hífen para envio ao SCI2 e gravação no banco.
 */
export function validatePlaca(raw) {
  const normalized = normalizePlaca(raw);

  if (!normalized) {
    return {
      ok: false,
      normalized: "",
      format: null,
      error: "Informe a placa do veículo.",
    };
  }

  if (PLACA_MERCOSUL_RE.test(normalized)) {
    return {
      ok: true,
      normalized,
      format: "mercosul",
      display: normalized,
    };
  }

  if (PLACA_ANTIGA_RE.test(normalized)) {
    return {
      ok: true,
      normalized,
      format: "antiga",
      display: `${normalized.slice(0, 3)}-${normalized.slice(3)}`,
    };
  }

  return {
    ok: false,
    normalized,
    format: null,
    error: "Placa inválida. Use o padrão antigo (ABC-1234) ou Mercosul (ABC1D23).",
  };
}

export function isValidIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value.trim())) {
    return false;
  }
  const [y, m, d] = value.trim().split("-").map(Number);
  if (y < 1900 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Converte "YYYY-MM-DD" para Date às 12:00 UTC (09:00 BRT),
 * evitando deslocamento de dia ao gravar como Timestamp e exibir em fusos brasileiros.
 */
export function isoDateToSafeUtcDate(isoDate) {
  if (!isValidIsoDate(isoDate)) return null;
  const [y, m, d] = isoDate.trim().split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

/**
 * Retorna a data atual no fuso de Brasília (America/Sao_Paulo) no formato YYYY-MM-DD.
 */
export function getTodayBrtIsoDate(referenceDate = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(referenceDate);

    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;

    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // fallback via offset fixo UTC-3
  }

  const brt = new Date(referenceDate.getTime() - 3 * 3_600_000);
  const y = brt.getUTCFullYear();
  const m = String(brt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(brt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildReferenciaExterna(aberturaIsoDate, placaNormalized) {
  const datePart = isValidIsoDate(aberturaIsoDate)
    ? aberturaIsoDate.trim()
    : getTodayBrtIsoDate();
  const platePart = normalizePlaca(placaNormalized);
  return `AESIR-${datePart}-${platePart || "SEMPLACA"}`;
}

export function validateEmailAddress(raw) {
  const clean = toTrimmedString(raw).toLowerCase();
  if (!clean) {
    return { ok: false, value: "", error: "Informe o e-mail do solicitante." };
  }
  if (clean.length > 180 || !EMAIL_RE.test(clean)) {
    return {
      ok: false,
      value: clean,
      error: "Informe um e-mail válido no formato nome@empresa.com.br.",
    };
  }
  return { ok: true, value: clean };
}

export function formatIsoDateBr(isoDate) {
  if (!isValidIsoDate(isoDate)) return "—";
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}
