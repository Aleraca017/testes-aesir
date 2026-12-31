// Módulo compartilhado (client e server) de regras, parsers e validações de Pagamentos
import {
  createEmptyAvaliacaoRespostas,
  normalizeAvaliacaoRespostas,
  validateAvaliacaoRespostas,
} from "@/lib/agente-rating";

export const PAGAMENTO_ORIGENS = {
  SINDICANCIA: "sindicancia",
  TICKET: "ticket",
  RELATORIO_MANUTENCAO: "relatorio_manutencao",
};

export const PAGAMENTO_ORIGEM_LIST = Object.values(PAGAMENTO_ORIGENS);

export const PAGAMENTO_ORIGEM_LABELS = {
  [PAGAMENTO_ORIGENS.SINDICANCIA]: "Sindicância",
  [PAGAMENTO_ORIGENS.TICKET]: "Ticket",
  [PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO]: "Relatório de Manutenção",
};

export const PAGAMENTO_STATUS_PADRAO = "pendente";

export const PAGAMENTO_STATUS_LABELS = {
  pendente: "Pendente",
  lancado: "Lançado",
  aprovado: "Aprovado",
  pago: "Pago",
  rejeitado: "Rejeitado",
  cancelado: "Cancelado",
};

export function getPagamentoStatusBadgeClass(status) {
  switch (String(status || "").toLowerCase()) {
    case "lancado":
      return "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white shadow-xs";
    case "pago":
    case "aprovado":
      return "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
    case "rejeitado":
    case "cancelado":
      return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300";
    default:
      return "border-emerald-500 bg-zinc-950 text-emerald-400 dark:border-emerald-500/80 dark:bg-zinc-950 dark:text-emerald-400";
  }
}

export const PAGAMENTO_TIPO_FIXO_POR_ORIGEM = {
  [PAGAMENTO_ORIGENS.SINDICANCIA]: "sindicancia",
  [PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO]: "manutencaoEquipamentos",
};

export const PAGAMENTO_TIPOS_TICKET = [
  { value: "recuperacaoDeAtivos", label: "Recuperação de Ativos" },
  { value: "prontaResposta", label: "Pronta Resposta" },
  { value: "guincho", label: "Guincho" },
  { value: "investigacao", label: "Investigação" },
  { value: "preservacao", label: "Preservação" },
];

export const PAGAMENTO_TIPOS_TICKET_VALUES = PAGAMENTO_TIPOS_TICKET.map(
  (item) => item.value
);

export const PAGAMENTO_TIPO_LABELS = {
  sindicancia: "Sindicância",
  manutencaoEquipamentos: "Manutenção de Equipamentos",
  recuperacaoDeAtivos: "Recuperação de Ativos",
  prontaResposta: "Pronta Resposta",
  guincho: "Guincho",
  investigacao: "Investigação",
  preservacao: "Preservação",
};

export function resolveTipoPagamento(origem, rawTipo) {
  if (PAGAMENTO_TIPO_FIXO_POR_ORIGEM[origem]) {
    return PAGAMENTO_TIPO_FIXO_POR_ORIGEM[origem];
  }
  return toTrimmedString(rawTipo);
}

export function isValidPagamentoTipoForOrigem(origem, tipo) {
  if (typeof tipo !== "string" || !tipo) return false;
  if (PAGAMENTO_TIPO_FIXO_POR_ORIGEM[origem]) {
    return tipo === PAGAMENTO_TIPO_FIXO_POR_ORIGEM[origem];
  }
  if (origem === PAGAMENTO_ORIGENS.TICKET) {
    return PAGAMENTO_TIPOS_TICKET_VALUES.includes(tipo);
  }
  return false;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Combina data ("YYYY-MM-DD") e hora ("HH:MM") no fuso de São Paulo (-03:00)
 * retornando ISO string válida ou null se incompleto/inválido.
 */
export function buildBrtIsoDateTime(dateKey, timeStr) {
  const cleanDate = toTrimmedString(dateKey);
  const cleanTime = toTrimmedString(timeStr);
  if (!ISO_DATE_RE.test(cleanDate) || !TIME_HM_RE.test(cleanTime)) {
    return null;
  }
  const iso = `${cleanDate}T${cleanTime}:00.000-03:00`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export const PERMISSAO_LIBERAR_PAGAMENTOS = "pode_liberar_pagamentos";

export const NF_MAX_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export const NF_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/xml",
  "text/xml",
];

export const NF_ACCEPT_ATTR =
  "application/pdf,image/jpeg,image/png,image/webp,application/xml,text/xml,.pdf,.jpg,.jpeg,.png,.webp,.xml";

export function isValidPagamentoOrigem(origem) {
  return (
    typeof origem === "string" && PAGAMENTO_ORIGEM_LIST.includes(origem.trim())
  );
}

export function isNotaFiscalObrigatoria(origem) {
  return (
    origem === PAGAMENTO_ORIGENS.SINDICANCIA ||
    origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO
  );
}

export function isPagamentoTecnicoOrigem(origem) {
  return origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO;
}

export function toTrimmedString(value) {
  if (typeof value !== "string") return "";
  return value.trim();
}

/**
 * Converte valores monetários em reais (ex.: "1.250,50", "150,5", "150.5", 150.5)
 * para float com até 2 casas decimais. Retorna null se inválido.
 */
export function parseDecimalReais(raw) {
  if (raw === null || raw === undefined || raw === "") return null;

  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    return Math.round(raw * 100) / 100;
  }

  if (typeof raw !== "string") return null;

  const cleaned = raw.trim().replace(/^R\$\s*/i, "").replace(/\s+/g, "");
  if (!cleaned) return null;

  let normalized = cleaned;
  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");

  if (hasComma && hasDot) {
    // Formato pt-BR: 1.250,50 -> 1250.50 (ou en-US: 1,250.50 -> 1250.50)
    if (normalized.lastIndexOf(",") > normalized.lastIndexOf(".")) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = normalized.replace(",", ".");
  }

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 100) / 100;
}

/**
 * Converte inteiros positivos/não-negativos (ex.: horas adicionais, km adicionais, sci2Id).
 */
export function parseSafeInt(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || !Number.isInteger(raw)) return null;
    return Number.isSafeInteger(raw) ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!/^-?\d+$/.test(trimmed)) return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

export function parseTelefoneInt(raw) {
  if (typeof raw === "number") {
    if (!Number.isSafeInteger(raw) || raw <= 0) return null;
    const digits = String(raw);
    if (digits.length < 8 || digits.length > 15) return null;
    return raw;
  }
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

export function isValidHttpUrl(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatReaisBrl(value) {
  const num = Number(value);
  return brlFormatter.format(Number.isFinite(num) ? num : 0);
}

export function formatTelefoneBr(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return "—";
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 13 && digits.startsWith("55")) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  return digits;
}

export function createInitialPagamentoDraft(overrides = {}) {
  return {
    apoioId: "",
    tipo: "",
    inicioData: "",
    inicioHora: "",
    fimData: "",
    fimHora: "",
    valor: "",
    horaAdicional: false,
    horaAdicionalQtd: "",
    kmAdicional: false,
    kmAdicionalQtd: "",
    valorExtra: false,
    valorExtraQtd: "",
    objetivo: "",
    observacao: "",
    notaFiscalUrl: "",
    notaFiscalNome: "",
    ...overrides,
    avaliacao: normalizeAvaliacaoRespostas(
      overrides?.avaliacao || createEmptyAvaliacaoRespostas()
    ),
  };
}

/**
 * Valida o rascunho de pagamento no cliente (espelhando as validações do servidor).
 */
export function validatePagamentoDraft(
  draft = {},
  { origem, selectedApoio = null, ratingConfig = null } = {}
) {
  const errors = {};
  const isTecnico = isPagamentoTecnicoOrigem(origem);

  const apoioId = toTrimmedString(draft.apoioId);
  if (!apoioId) {
    errors.apoioId = isTecnico
      ? "Selecione o técnico responsável pelo atendimento."
      : "Selecione o apoio responsável pelo atendimento.";
  } else if (selectedApoio) {
    const missing = [];
    if (!toTrimmedString(selectedApoio.nome)) missing.push("nome");
    if (!isTecnico && !toTrimmedString(selectedApoio.nomeGrupo)) {
      missing.push("nomeGrupo");
    }
    if (parseTelefoneInt(selectedApoio.telefone) === null) {
      missing.push("telefone");
    }
    if (missing.length > 0) {
      errors.apoioId = isTecnico
        ? `Cadastro incompleto do técnico (${missing.join(", ")}). Atualize em Telecom > Manutenção > Técnicos.`
        : `Cadastro incompleto do apoio (${missing.join(", ")}). Atualize em Recrutamento > Agentes.`;
    }
  }

  const valor = parseDecimalReais(draft.valor);
  if (valor === null || valor <= 0) {
    errors.valor = "Informe um valor de pagamento válido maior que zero.";
  }

  const tipo = resolveTipoPagamento(origem, draft.tipo);
  if (!isValidPagamentoTipoForOrigem(origem, tipo)) {
    errors.tipo =
      origem === PAGAMENTO_ORIGENS.TICKET
        ? "Selecione o tipo de operação do pagamento."
        : "Tipo de pagamento inválido para esta origem.";
  }

  const inicio = buildBrtIsoDateTime(draft.inicioData, draft.inicioHora);
  if (!inicio) {
    errors.inicio = "Informe a data e a hora de início da operação.";
  }

  const fim = buildBrtIsoDateTime(draft.fimData, draft.fimHora);
  if (!fim) {
    errors.fim = "Informe a data e a hora de término da operação.";
  } else if (inicio && new Date(fim).getTime() < new Date(inicio).getTime()) {
    errors.fim = "A data/hora de fim não pode ser anterior ao início.";
  }

  const horaAdicional = Boolean(draft.horaAdicional);
  let horaAdicionalQtd = 0;
  if (horaAdicional) {
    const parsedHora = parseSafeInt(draft.horaAdicionalQtd);
    if (parsedHora === null || parsedHora <= 0) {
      errors.horaAdicionalQtd =
        "Informe a quantidade inteira de horas adicionais (maior que zero).";
    } else {
      horaAdicionalQtd = parsedHora;
    }
  }

  const kmAdicional = Boolean(draft.kmAdicional);
  let kmAdicionalQtd = 0;
  if (kmAdicional) {
    const parsedKm = parseSafeInt(draft.kmAdicionalQtd);
    if (parsedKm === null || parsedKm <= 0) {
      errors.kmAdicionalQtd =
        "Informe a quantidade inteira de km adicionais (maior que zero).";
    } else {
      kmAdicionalQtd = parsedKm;
    }
  }

  const valorExtra = Boolean(draft.valorExtra);
  let valorExtraQtd = 0;
  if (valorExtra) {
    const parsedExtra = parseDecimalReais(draft.valorExtraQtd);
    if (parsedExtra === null || parsedExtra <= 0) {
      errors.valorExtraQtd =
        "Informe o valor extra (pedágios, embalagens, etc.) maior que zero.";
    } else {
      valorExtraQtd = parsedExtra;
    }
  }

  const objetivo = toTrimmedString(draft.objetivo);
  if (!objetivo) {
    errors.objetivo = "Informe o objetivo da operação.";
  }

  const observacao = toTrimmedString(draft.observacao);

  const nfObrigatoria = isNotaFiscalObrigatoria(origem);
  const notaFiscalUrl = toTrimmedString(draft.notaFiscalUrl);
  if (nfObrigatoria && !notaFiscalUrl) {
    errors.notaFiscalUrl =
      "O envio da Nota Fiscal é obrigatório para este tipo de solicitação.";
  } else if (notaFiscalUrl && !isValidHttpUrl(notaFiscalUrl)) {
    errors.notaFiscalUrl = "URL da Nota Fiscal inválida.";
  }

  let avaliacaoPayload = null;
  const ratingRequired = !(ratingConfig && ratingConfig.required === false);

  if (ratingRequired) {
    if (!ratingConfig || !ratingConfig.configured) {
      const uenLabel = ratingConfig?.uenNome ? ` (${ratingConfig.uenNome})` : "";
      errors.avaliacao = `Pagamento bloqueado: a UEN${uenLabel} ainda não possui as 5 perguntas de avaliação configuradas em Recrutamento > Rating.`;
    } else {
      const avaliacaoCheck = validateAvaliacaoRespostas(
        draft.avaliacao,
        ratingConfig.perguntas
      );
      if (!avaliacaoCheck.ok) {
        errors.avaliacao = avaliacaoCheck.error;
      } else {
        avaliacaoPayload = {
          respostas: avaliacaoCheck.respostas,
        };
      }
    }
  }

  const errorKeys = Object.keys(errors);
  if (errorKeys.length > 0) {
    return {
      ok: false,
      errors,
      firstError: errors[errorKeys[0]],
      payload: null,
    };
  }

  return {
    ok: true,
    errors: {},
    firstError: "",
    payload: {
      apoioId,
      tipo,
      inicio,
      fim,
      valor,
      horaAdicional,
      horaAdicionalQtd,
      kmAdicional,
      kmAdicionalQtd,
      valorExtra,
      valorExtraQtd,
      objetivo,
      observacao,
      notaFiscalUrl,
      avaliacao: avaliacaoPayload,
    },
  };
}
