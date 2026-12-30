// Módulo compartilhado (client e server) de regras, formatação e competência mensal de Faturamento
import {
  findOptionInEtapas,
  getEffectiveTrilhaEtapas,
  isGlobalCancelledStatus,
  isGlobalConcluidoStatus,
  isGlobalSuspensoStatus,
  normalizeGlobalStatus,
} from "@/lib/solicitacao-trilha";

export const STATUS_FATURAMENTO_OPTIONS = [
  "ANÁLISE",
  "CAMPO",
  "MONITORANDO",
  "PEND. RELATÓRIO",
  "PEND. FATURAR",
  "FINALIZADO",
];

export const STATUS_FATURAMENTO_LABELS = {
  "ANÁLISE": "Análise",
  "CAMPO": "Campo",
  "MONITORANDO": "Monitorando",
  "PEND. RELATÓRIO": "Pend. Relatório",
  "PEND. FATURAR": "Pend. Faturar",
  "FINALIZADO": "Finalizado",
};

export function getStatusFaturamentoLabel(val) {
  return STATUS_FATURAMENTO_LABELS[val] || val || "Selecionar";
}

export const STATUS_FATURAMENTO_STYLES = {
  "ANÁLISE":
    "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  "CAMPO":
    "border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  "MONITORANDO":
    "border-purple-500/35 bg-purple-500/10 text-purple-700 dark:text-purple-300",
  "PEND. RELATÓRIO":
    "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  "FINALIZADO":
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  "PEND. FATURAR":
    "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

export const CONSIDERACAO_FINANCEIRA_OPCOES = [
  { value: "inicio", label: "Início" },
  { value: "fim", label: "Fim" },
];

export const CONSIDERACAO_FINANCEIRA_LABELS = {
  inicio: "Início",
  fim: "Fim",
};

export const UEN_TABS_BASE = [
  {
    key: "NS",
    label: "Sindicância",
    sigla: "NS",
    aliases: ["ns", "sindicancia", "sindicancias"],
  },
  {
    key: "NST",
    label: "Telecom",
    sigla: "NST",
    aliases: ["nst", "telecom", "telecomunicacoes", "telecomunicacao"],
  },
  {
    key: "NID",
    label: "Investigações Diversas",
    sigla: "NID",
    aliases: ["nid", "investigacoes diversas", "investigacao diversa"],
  },
];

export const SAO_PAULO_TIMEZONE = "America/Sao_Paulo";

export function normalizeText(val) {
  return String(val ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function sanitizeConsideracaoFinanceira(val) {
  return val === "fim" ? "fim" : "inicio";
}

export function isValidStatusFaturamento(val) {
  return (
    typeof val === "string" && STATUS_FATURAMENTO_OPTIONS.includes(val)
  );
}

/**
 * Converte Timestamp (Firestore), Date, { seconds } ou string ISO para ISO string válida ou null.
 */
export function toIsoOrNull(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") {
    const d = val.toDate();
    return d instanceof Date && !Number.isNaN(d.getTime())
      ? d.toISOString()
      : null;
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (typeof val === "object" && typeof val.seconds === "number") {
    const d = new Date(val.seconds * 1000);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

/**
 * Retorna a data no formato "YYYY-MM-DD" no fuso de São Paulo.
 */
export function toDateKeySaoPaulo(val) {
  const iso = toIsoOrNull(val);
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  try {
    const formatted = new Intl.DateTimeFormat("en-CA", {
      timeZone: SAO_PAULO_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
    return /^\d{4}-\d{2}-\d{2}$/.test(formatted) ? formatted : null;
  } catch {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
}

/**
 * Retorna o mês de competência no formato "YYYY-MM" no fuso de São Paulo.
 */
export function toYearMonthSaoPaulo(val) {
  const dateKey = toDateKeySaoPaulo(val);
  return dateKey ? dateKey.slice(0, 7) : null;
}

/**
 * Retorna o mês atual ("YYYY-MM") no fuso de São Paulo.
 */
export function getCurrentMonthKeySaoPaulo(referenceDate = new Date()) {
  const dateKey = toDateKeySaoPaulo(referenceDate);
  if (dateKey) return dateKey.slice(0, 7);
  return `${referenceDate.getFullYear()}-${String(
    referenceDate.getMonth() + 1
  ).padStart(2, "0")}`;
}

/**
 * Desloca um mês no formato "YYYY-MM" por `deltaMonths` (-1, +1, etc.).
 */
export function shiftMonthKey(ym, deltaMonths) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(ym || "").trim());
  if (!match || !Number.isFinite(deltaMonths)) return null;
  const ano = Number(match[1]);
  const mesIdx = Number(match[2]) - 1;
  const d = new Date(Date.UTC(ano, mesIdx + Math.trunc(deltaMonths), 15, 12, 0, 0));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Formata data/hora em pt-BR no fuso de São Paulo.
 */
export function formatDateBrSaoPaulo(val, withTime = false) {
  const iso = toIsoOrNull(val);
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";

  if (withTime) {
    return d.toLocaleString("pt-BR", {
      timeZone: SAO_PAULO_TIMEZONE,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return d.toLocaleDateString("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Gera slug "dd-MM-yyyy" no fuso de São Paulo para código de relatório.
 */
export function formatDateSlugSaoPaulo(val) {
  const key = toDateKeySaoPaulo(val);
  if (!key) return "SEM-DATA";
  const [yyyy, mm, dd] = key.split("-");
  return `${dd}-${mm}-${yyyy}`;
}

/**
 * Formata "YYYY-MM" -> "Outubro de 2026" ou "all" -> "Todo o período".
 */
export function formatMesLabel(ym) {
  if (!ym || ym === "all") return "Todo o período";
  const match = /^(\d{4})-(\d{2})$/.exec(String(ym).trim());
  if (!match) return String(ym);
  const ano = Number(match[1]);
  const mes = Number(match[2]);
  if (!ano || mes < 1 || mes > 12) return String(ym);
  const d = new Date(Date.UTC(ano, mes - 1, 15, 12, 0, 0));
  const raw = d.toLocaleDateString("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    month: "long",
    year: "numeric",
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/**
 * Gera a lista de meses selecionáveis com base na data atual em São Paulo.
 */
export function gerarOpcoesMes(totalMeses = 24, referenceDate = new Date()) {
  const hojeKey = toDateKeySaoPaulo(referenceDate);
  const baseYear = hojeKey
    ? Number(hojeKey.slice(0, 4))
    : referenceDate.getFullYear();
  const baseMonthIndex = hojeKey
    ? Number(hojeKey.slice(5, 7)) - 1
    : referenceDate.getMonth();

  const opcoes = Array.from({ length: totalMeses }, (_, i) => {
    const d = new Date(Date.UTC(baseYear, baseMonthIndex - i, 15, 12, 0, 0));
    const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    return {
      value: ym,
      label: formatMesLabel(ym),
    };
  });

  opcoes.push({ value: "all", label: "Todo o período" });
  return opcoes;
}

/**
 * Normaliza uma UEN para uma das abas canônicas (NID, NST, NS) ou preserva nome/id quando for diferente.
 */
export function resolveCanonicalUen({ uenId = "", uenNome = "" } = {}) {
  const cleanId = typeof uenId === "string" ? uenId.trim() : "";
  const cleanNome = typeof uenNome === "string" ? uenNome.trim() : "";
  const normNome = normalizeText(cleanNome);

  if (normNome) {
    for (const tab of UEN_TABS_BASE) {
      if (tab.aliases.includes(normNome)) {
        return {
          key: tab.key,
          label: tab.label,
          sigla: tab.sigla,
        };
      }
    }
  }

  if (cleanNome) {
    return {
      key: cleanId || `uen:${normNome}`,
      label: cleanNome,
      sigla: cleanNome,
    };
  }

  if (cleanId) {
    return {
      key: cleanId,
      label: cleanId,
      sigla: cleanId,
    };
  }

  return {
    key: "SEM_UEN",
    label: "Sem UEN",
    sigla: "—",
  };
}

/**
 * Sugere o status padrão de faturamento com base no status atual do ticket e sua trilha.
 */
export function getDefaultStatusFaturamentoForTicket(
  ticket,
  trilhaStatus = null
) {
  if (!ticket) return "ANÁLISE";

  const rawStatus =
    typeof ticket.statusTicket === "string" && ticket.statusTicket.trim()
      ? ticket.statusTicket.trim()
      : typeof ticket.status === "string" && ticket.status.trim()
      ? ticket.status.trim()
      : "pendente";

  const normGlobal = normalizeGlobalStatus(rawStatus);

  if (
    isGlobalCancelledStatus(normGlobal) ||
    isGlobalConcluidoStatus(normGlobal) ||
    isGlobalSuspensoStatus(normGlobal)
  ) {
    return "PEND. FATURAR";
  }

  if (trilhaStatus) {
    const { isPersonalizada, etapas } = getEffectiveTrilhaEtapas(trilhaStatus);
    if (isPersonalizada) {
      const match = findOptionInEtapas(etapas, {
        substatusId: ticket.substatusId || null,
        substatusNome: ticket.substatusNome || null,
        statusTicket: rawStatus,
      });
      if (match?.opcao?.statusMacro === "concluído") {
        return "PEND. FATURAR";
      }
      if (match?.opcao?.statusMacro === "em andamento") {
        return "CAMPO";
      }
      if (match?.opcao?.statusMacro === "pendente") {
        return "ANÁLISE";
      }
    }
  }

  if (normGlobal === "campo" || normGlobal === "em tratativa") {
    return "CAMPO";
  }

  return "ANÁLISE";
}

/**
 * Resolve a competência mensal de um ticket respeitando consideracaoFinanceira ("inicio" | "fim").
 * - "inicio": usa a data de abertura (dataAbertura || criadoEm).
 * - "fim": usa a data de conclusão/finalização (dataConclusao || concluidoEm || dataFinalizacao || ultimaAtualizacao || atualizadoEm)
 *   para concluídos, ou (dataCancelamento || dataConclusao || ultimaAtualizacao || atualizadoEm) para cancelados.
 *   Enquanto em aberto, dataFinalizacaoIso e mesCompetencia ficam null (visível em "Todo o período").
 */
export function resolveTicketCompetencia({
  ticket,
  consideracaoFinanceira = "inicio",
} = {}) {
  const safeTicket = ticket || {};
  const consideracao = sanitizeConsideracaoFinanceira(consideracaoFinanceira);

  const dataAberturaIso =
    toIsoOrNull(safeTicket.dataAbertura) || toIsoOrNull(safeTicket.criadoEm);

  const rawStatus =
    typeof safeTicket.statusTicket === "string" &&
    safeTicket.statusTicket.trim()
      ? safeTicket.statusTicket.trim()
      : typeof safeTicket.status === "string" && safeTicket.status.trim()
      ? safeTicket.status.trim()
      : "pendente";

  const normGlobal = normalizeGlobalStatus(rawStatus);
  const isConcluido = isGlobalConcluidoStatus(normGlobal);
  const isCancelled = isGlobalCancelledStatus(normGlobal);

  let dataFinalizacaoIso = null;
  if (isConcluido) {
    dataFinalizacaoIso =
      toIsoOrNull(safeTicket.dataConclusao) ||
      toIsoOrNull(safeTicket.concluidoEm) ||
      toIsoOrNull(safeTicket.dataFinalizacao) ||
      toIsoOrNull(safeTicket.ultimaAtualizacao) ||
      toIsoOrNull(safeTicket.atualizadoEm);
  } else if (isCancelled) {
    dataFinalizacaoIso =
      toIsoOrNull(safeTicket.dataCancelamento) ||
      toIsoOrNull(safeTicket.dataConclusao) ||
      toIsoOrNull(safeTicket.ultimaAtualizacao) ||
      toIsoOrNull(safeTicket.atualizadoEm);
  }

  const dataCompetenciaIso =
    consideracao === "fim" ? dataFinalizacaoIso : dataAberturaIso;
  const dataCompetenciaDateKey = dataCompetenciaIso
    ? toDateKeySaoPaulo(dataCompetenciaIso)
    : null;
  const mesCompetencia = dataCompetenciaDateKey
    ? dataCompetenciaDateKey.slice(0, 7)
    : null;

  return {
    consideracaoFinanceira: consideracao,
    dataAberturaIso,
    dataFinalizacaoIso,
    dataCompetenciaIso,
    dataCompetenciaDateKey,
    mesCompetencia,
  };
}
