// Módulo compartilhado (client e server) para Trilha Personalizável de Status de Solicitações
import { hasAnyTicketAnalista } from "@/lib/ticket-analistas";

export const STATUS_MACRO_OPCOES = [
  {
    value: "pendente",
    label: "Pendente",
    shortLabel: "Pendente",
    description: "Solicitação aguardando início ou ação inicial",
    badgeClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    activeClass:
      "border-amber-500 bg-amber-500 text-zinc-950 shadow-xs",
    dotClass: "bg-amber-500",
  },
  {
    value: "em andamento",
    label: "Em Andamento",
    shortLabel: "Em Andamento",
    description: "Solicitação em execução / tratativa ativa",
    badgeClass:
      "border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    activeClass:
      "border-blue-600 bg-blue-600 text-white shadow-xs",
    dotClass: "bg-blue-500",
  },
  {
    value: "concluído",
    label: "Concluído",
    shortLabel: "Concluído",
    description: "Finaliza a solicitação (exige tipo de conclusão se configurado)",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    activeClass:
      "border-emerald-600 bg-emerald-600 text-white shadow-xs",
    dotClass: "bg-emerald-500",
  },
];

export const STATUS_MACRO_VALIDOS = STATUS_MACRO_OPCOES.map((m) => m.value);

export const TRILHA_CORES = [
  {
    id: "amber",
    label: "Âmbar",
    hex: "#f59e0b",
    dotClass: "bg-amber-500",
    badgeClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    activeStepClass:
      "border-amber-500/70 bg-amber-500/15 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/35 font-semibold",
    hoverStepClass: "hover:border-amber-500/45 hover:bg-amber-500/5",
  },
  {
    id: "blue",
    label: "Azul",
    hex: "#3b82f6",
    dotClass: "bg-blue-500",
    badgeClass:
      "border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    activeStepClass:
      "border-blue-500/70 bg-blue-500/15 text-blue-800 dark:text-blue-200 ring-1 ring-blue-500/35 font-semibold",
    hoverStepClass: "hover:border-blue-500/45 hover:bg-blue-500/5",
  },
  {
    id: "indigo",
    label: "Índigo",
    hex: "#6366f1",
    dotClass: "bg-indigo-500",
    badgeClass:
      "border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    activeStepClass:
      "border-indigo-500/70 bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 ring-1 ring-indigo-500/35 font-semibold",
    hoverStepClass: "hover:border-indigo-500/45 hover:bg-indigo-500/5",
  },
  {
    id: "emerald",
    label: "Verde",
    hex: "#10b981",
    dotClass: "bg-emerald-500",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    activeStepClass:
      "border-emerald-500/70 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 ring-1 ring-emerald-500/35 font-semibold",
    hoverStepClass: "hover:border-emerald-500/45 hover:bg-emerald-500/5",
  },
  {
    id: "purple",
    label: "Roxo",
    hex: "#a855f7",
    dotClass: "bg-purple-500",
    badgeClass:
      "border-purple-500/35 bg-purple-500/10 text-purple-700 dark:text-purple-300",
    activeStepClass:
      "border-purple-500/70 bg-purple-500/15 text-purple-800 dark:text-purple-200 ring-1 ring-purple-500/35 font-semibold",
    hoverStepClass: "hover:border-purple-500/45 hover:bg-purple-500/5",
  },
  {
    id: "orange",
    label: "Laranja",
    hex: "#f97316",
    dotClass: "bg-orange-500",
    badgeClass:
      "border-orange-500/35 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    activeStepClass:
      "border-orange-500/70 bg-orange-500/15 text-orange-800 dark:text-orange-200 ring-1 ring-orange-500/35 font-semibold",
    hoverStepClass: "hover:border-orange-500/45 hover:bg-orange-500/5",
  },
  {
    id: "cyan",
    label: "Ciano",
    hex: "#06b6d4",
    dotClass: "bg-cyan-500",
    badgeClass:
      "border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
    activeStepClass:
      "border-cyan-500/70 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 ring-1 ring-cyan-500/35 font-semibold",
    hoverStepClass: "hover:border-cyan-500/45 hover:bg-cyan-500/5",
  },
  {
    id: "teal",
    label: "Turquesa",
    hex: "#14b8a6",
    dotClass: "bg-teal-500",
    badgeClass:
      "border-teal-500/35 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    activeStepClass:
      "border-teal-500/70 bg-teal-500/15 text-teal-800 dark:text-teal-200 ring-1 ring-teal-500/35 font-semibold",
    hoverStepClass: "hover:border-teal-500/45 hover:bg-teal-500/5",
  },
  {
    id: "rose",
    label: "Rosa",
    hex: "#f43f5e",
    dotClass: "bg-rose-500",
    badgeClass:
      "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    activeStepClass:
      "border-rose-500/70 bg-rose-500/15 text-rose-800 dark:text-rose-200 ring-1 ring-rose-500/35 font-semibold",
    hoverStepClass: "hover:border-rose-500/45 hover:bg-rose-500/5",
  },
  {
    id: "fuchsia",
    label: "Fúcsia",
    hex: "#d946ef",
    dotClass: "bg-fuchsia-500",
    badgeClass:
      "border-fuchsia-500/35 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300",
    activeStepClass:
      "border-fuchsia-500/70 bg-fuchsia-500/15 text-fuchsia-800 dark:text-fuchsia-200 ring-1 ring-fuchsia-500/35 font-semibold",
    hoverStepClass: "hover:border-fuchsia-500/45 hover:bg-fuchsia-500/5",
  },
  {
    id: "red",
    label: "Vermelho",
    hex: "#ef4444",
    dotClass: "bg-red-500",
    badgeClass:
      "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300",
    activeStepClass:
      "border-red-500/70 bg-red-500/15 text-red-800 dark:text-red-200 ring-1 ring-red-500/35 font-semibold",
    hoverStepClass: "hover:border-red-500/45 hover:bg-red-500/5",
  },
  {
    id: "zinc",
    label: "Cinza",
    hex: "#71717a",
    dotClass: "bg-zinc-500",
    badgeClass:
      "border-zinc-500/35 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300",
    activeStepClass:
      "border-zinc-500/70 bg-zinc-500/15 text-zinc-900 dark:text-zinc-100 ring-1 ring-zinc-500/35 font-semibold",
    hoverStepClass: "hover:border-zinc-500/45 hover:bg-zinc-500/5",
  },
];

export const TRILHA_CORES_IDS = TRILHA_CORES.map((c) => c.id);

export function getTrilhaColorConfig(corId, fallbackId = "blue") {
  return (
    TRILHA_CORES.find((c) => c.id === corId) ||
    TRILHA_CORES.find((c) => c.id === fallbackId) ||
    TRILHA_CORES[1]
  );
}

export function getStatusMacroConfig(macroValue) {
  const norm = normalizeStatusMacro(macroValue);
  return (
    STATUS_MACRO_OPCOES.find((m) => m.value === norm) || STATUS_MACRO_OPCOES[1]
  );
}

export function normalizeCompareText(str) {
  if (typeof str !== "string") return "";
  return str
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function normalizeStatusMacro(rawValue) {
  const norm = normalizeCompareText(String(rawValue || ""));
  if (!norm || norm === "pendente" || norm === "aberto") return "pendente";
  if (norm === "concluido" || norm === "concluida" || norm === "finalizado") {
    return "concluído";
  }
  return "em andamento";
}

export function normalizeGlobalStatus(rawStatus) {
  const norm = normalizeCompareText(String(rawStatus || "pendente"));

  if (!norm || norm === "pendente" || norm === "aberto") return "pendente";
  if (norm.includes("suspens")) return "suspenso";
  if (norm.includes("cancelad") && norm.includes("cliente")) {
    return "cancelado cliente";
  }
  if (norm.includes("cancelad") && norm.includes("interno")) {
    return "cancelado interno";
  }
  if (norm.includes("cancelad")) return "cancelado interno";
  if (norm === "concluido" || norm === "concluida" || norm === "finalizado") {
    return "concluído";
  }
  if (norm.includes("campo")) return "campo";
  if (
    norm.includes("analise") ||
    norm.includes("tratativa") ||
    norm.includes("andamento")
  ) {
    return "em tratativa";
  }
  return "pendente";
}

export function isGlobalCancelledStatus(status) {
  const norm = normalizeGlobalStatus(status);
  return norm === "cancelado interno" || norm === "cancelado cliente";
}

export function isGlobalSuspensoStatus(status) {
  return normalizeGlobalStatus(status) === "suspenso";
}

export function isGlobalConcluidoStatus(status) {
  return normalizeGlobalStatus(status) === "concluído";
}

export function isGlobalTerminalStatus(status) {
  const norm = normalizeGlobalStatus(status);
  return (
    norm === "concluído" ||
    norm === "cancelado interno" ||
    norm === "cancelado cliente"
  );
}

export const INITIAL_TRILHA_STATUS = {
  ativa: false,
  etapas: [],
};

export function createStarterTrilhaEtapas() {
  const now = Date.now();
  return [
    {
      id: "etapa_pendente",
      ordem: 1,
      inicial: true,
      pulavel: false,
      opcoes: [
        {
          id: "pendente",
          nome: "Pendente",
          statusMacro: "pendente",
          cor: "amber",
          exigeTipoConclusao: false,
        },
      ],
    },
    {
      id: `etapa_${now}_2`,
      ordem: 2,
      inicial: false,
      pulavel: false,
      opcoes: [
        {
          id: `opt_${now}_2_1`,
          nome: "Em Tratativa",
          statusMacro: "em andamento",
          cor: "blue",
          exigeTipoConclusao: false,
        },
      ],
    },
    {
      id: `etapa_${now}_3`,
      ordem: 3,
      inicial: false,
      pulavel: false,
      opcoes: [
        {
          id: `opt_${now}_3_1`,
          nome: "Concluído",
          statusMacro: "concluído",
          cor: "emerald",
          exigeTipoConclusao: true,
        },
      ],
    },
  ];
}

// Trilha padrão utilizada quando o modelo não possui trilha personalizada ativa:
// pendente > em tratativa > campo (pulável) > concluído (suspenso ou cancelado a qualquer momento)
export const DEFAULT_TRILHA_ETAPAS = [
  {
    id: "default_etapa_pendente",
    ordem: 1,
    inicial: true,
    pulavel: false,
    opcoes: [
      {
        id: "pendente",
        nome: "Pendente",
        statusMacro: "pendente",
        ticketStatusValue: "pendente",
        cor: "amber",
      },
    ],
  },
  {
    id: "default_etapa_tratativa",
    ordem: 2,
    inicial: false,
    pulavel: false,
    opcoes: [
      {
        id: "em tratativa",
        nome: "Em Tratativa",
        statusMacro: "em andamento",
        ticketStatusValue: "em tratativa",
        cor: "blue",
      },
    ],
  },
  {
    id: "default_etapa_campo",
    ordem: 3,
    inicial: false,
    pulavel: true,
    opcoes: [
      {
        id: "campo",
        nome: "Campo",
        statusMacro: "em andamento",
        ticketStatusValue: "campo",
        cor: "indigo",
      },
    ],
  },
  {
    id: "default_etapa_concluido",
    ordem: 4,
    inicial: false,
    pulavel: false,
    opcoes: [
      {
        id: "concluído",
        nome: "Concluído",
        statusMacro: "concluído",
        ticketStatusValue: "concluído",
        cor: "emerald",
      },
    ],
  },
];

/**
 * Sanitiza e normaliza uma trilha personalizada recebida do formulário ou do banco.
 * Garante sempre 'Pendente' como etapa inicial fixa (ordem 1, pulavel: false).
 */
export function sanitizeTrilhaStatus(rawTrilha) {
  if (!rawTrilha || typeof rawTrilha !== "object") {
    return { ativa: false, etapas: [] };
  }

  const ativa = Boolean(rawTrilha.ativa);
  const rawEtapas = Array.isArray(rawTrilha.etapas) ? rawTrilha.etapas : [];

  if (!ativa && rawEtapas.length === 0) {
    return { ativa: false, etapas: [] };
  }

  // Preserva cor configurada na etapa inicial Pendente (se houver)
  const firstRaw = rawEtapas[0];
  const pendenteCorRaw =
    firstRaw?.inicial || firstRaw?.opcoes?.[0]?.id === "pendente"
      ? firstRaw?.opcoes?.[0]?.cor
      : "amber";
  const pendenteCor = TRILHA_CORES_IDS.includes(pendenteCorRaw)
    ? pendenteCorRaw
    : "amber";

  const etapaInicial = {
    id: "etapa_pendente",
    ordem: 1,
    inicial: true,
    pulavel: false,
    opcoes: [
      {
        id: "pendente",
        nome: "Pendente",
        statusMacro: "pendente",
        cor: pendenteCor,
        exigeTipoConclusao: false,
      },
    ],
  };

  // Filtra etapas subsequentes (ignora se a primeira já for a inicial)
  const rawRest = rawEtapas.filter((et, idx) => {
    if (
      idx === 0 &&
      (et?.inicial ||
        et?.id === "etapa_pendente" ||
        (Array.isArray(et?.opcoes) &&
          et.opcoes.length === 1 &&
          et.opcoes[0]?.id === "pendente"))
    ) {
      return false;
    }
    return true;
  });

  const usedOptionIds = new Set(["pendente"]);
  const etapasConfiguradas = [];

  rawRest.forEach((etapa, idx) => {
    const etapaId =
      typeof etapa?.id === "string" && etapa.id.trim() && etapa.id !== "etapa_pendente"
        ? etapa.id.trim()
        : `etapa_${idx + 2}`;

    const pulavel = Boolean(etapa?.pulavel);
    const rawOpcoes = Array.isArray(etapa?.opcoes) ? etapa.opcoes : [];
    const opcoesLimpa = [];

    rawOpcoes.forEach((opt, optIdx) => {
      const nome = typeof opt?.nome === "string" ? opt.nome.trim() : "";
      if (!nome) return;

      let optId =
        typeof opt?.id === "string" && opt.id.trim()
          ? opt.id.trim()
          : `opt_${idx + 2}_${optIdx + 1}`;
      if (usedOptionIds.has(optId)) {
        optId = `${optId}_${idx + 2}_${optIdx + 1}`;
      }
      usedOptionIds.add(optId);

      const statusMacro = normalizeStatusMacro(opt?.statusMacro || "em andamento");
      const defaultCor =
        statusMacro === "concluído"
          ? "emerald"
          : statusMacro === "pendente"
          ? "amber"
          : "blue";
      const cor = TRILHA_CORES_IDS.includes(opt?.cor) ? opt.cor : defaultCor;
      const exigeTipoConclusao =
        typeof opt?.exigeTipoConclusao === "boolean"
          ? opt.exigeTipoConclusao
          : statusMacro === "concluído";

      opcoesLimpa.push({
        id: optId,
        nome,
        statusMacro,
        cor,
        exigeTipoConclusao,
      });
    });

    if (opcoesLimpa.length > 0) {
      etapasConfiguradas.push({
        id: etapaId,
        ordem: etapasConfiguradas.length + 2,
        inicial: false,
        pulavel,
        opcoes: opcoesLimpa,
      });
    }
  });

  if (etapasConfiguradas.length === 0) {
    return {
      ativa: false,
      etapas: [],
    };
  }

  return {
    ativa,
    etapas: [etapaInicial, ...etapasConfiguradas],
  };
}

export function isTrilhaPersonalizadaAtiva(trilhaStatus) {
  if (!trilhaStatus || !trilhaStatus.ativa) return false;
  if (!Array.isArray(trilhaStatus.etapas)) return false;
  return trilhaStatus.etapas.length >= 2;
}

/**
 * Define se a seleção de uma opção da trilha exige tipo de conclusão.
 * Quando a trilha é personalizada, respeita a flag `exigeTipoConclusao` da opção;
 * quando não é personalizada, considera apenas quando o statusMacro é "concluído".
 */
export function doesOptionRequireConclusao(opcao, isPersonalizada) {
  if (!opcao) return false;
  if (!isPersonalizada) {
    return opcao.statusMacro === "concluído";
  }
  return typeof opcao.exigeTipoConclusao === "boolean"
    ? opcao.exigeTipoConclusao
    : opcao.statusMacro === "concluído";
}

/**
 * Sanitiza o mapa { [tipoConclusao]: string[] (substatusIds) } mantendo apenas
 * tipos existentes e substatusIds válidos da trilha personalizada ativa.
 */
export function sanitizeTiposConclusaoSubstatus(
  rawMap,
  tiposConclusao,
  trilhaStatus
) {
  if (
    !rawMap ||
    typeof rawMap !== "object" ||
    !Array.isArray(tiposConclusao) ||
    tiposConclusao.length === 0
  ) {
    return {};
  }

  const validOptionIds = new Set();
  if (isTrilhaPersonalizadaAtiva(trilhaStatus)) {
    for (const etapa of trilhaStatus.etapas || []) {
      if (etapa?.inicial) continue;
      for (const opt of etapa?.opcoes || []) {
        if (opt?.id && opt?.statusMacro === "concluído") {
          validOptionIds.add(opt.id);
        }
      }
    }
  }

  if (validOptionIds.size === 0) return {};

  const result = {};
  for (const tipo of tiposConclusao) {
    const list = Array.isArray(rawMap[tipo]) ? rawMap[tipo] : [];
    const filtered = Array.from(
      new Set(
        list.filter((id) => typeof id === "string" && validOptionIds.has(id))
      )
    );
    if (filtered.length > 0) {
      result[tipo] = filtered;
    }
  }
  return result;
}

/**
 * Retorna os tipos de conclusão permitidos/exigidos para uma opção da trilha.
 * - Trilha padrão (não personalizada): retorna todos os tipos quando statusMacro === "concluído".
 * - Trilha personalizada: retorna os tipos vinculados ao id da opção em tiposConclusaoSubstatus;
 *   caso nenhum tipo tenha vínculo configurado (legado), usa doesOptionRequireConclusao.
 */
export function getTiposConclusaoForOption({
  tiposConclusao,
  tiposConclusaoSubstatus,
  opcao,
  isPersonalizada,
}) {
  if (!Array.isArray(tiposConclusao) || tiposConclusao.length === 0) {
    return [];
  }
  if (opcao?.statusMacro !== "concluído") {
    return [];
  }
  if (!isPersonalizada) {
    return tiposConclusao;
  }
  if (!opcao?.id) return [];

  const hasAnyMapping = tiposConclusao.some(
    (t) =>
      Array.isArray(tiposConclusaoSubstatus?.[t]) &&
      tiposConclusaoSubstatus[t].length > 0
  );

  if (hasAnyMapping) {
    return tiposConclusao.filter(
      (t) =>
        Array.isArray(tiposConclusaoSubstatus?.[t]) &&
        tiposConclusaoSubstatus[t].includes(opcao.id)
    );
  }

  return doesOptionRequireConclusao(opcao, true) ? tiposConclusao : [];
}

export function getEffectiveTrilhaEtapas(trilhaStatus) {
  if (isTrilhaPersonalizadaAtiva(trilhaStatus)) {
    return {
      isPersonalizada: true,
      etapas: trilhaStatus.etapas,
    };
  }
  return {
    isPersonalizada: false,
    etapas: DEFAULT_TRILHA_ETAPAS,
  };
}

export function findOptionInEtapas(etapas, { substatusId, substatusNome, statusTicket } = {}) {
  if (!Array.isArray(etapas) || etapas.length === 0) return null;

  // 1. Match exato por substatusId
  if (substatusId) {
    for (let eIdx = 0; eIdx < etapas.length; eIdx++) {
      const etapa = etapas[eIdx];
      for (const opt of etapa.opcoes || []) {
        if (opt.id === substatusId) {
          return { etapaIndex: eIdx, etapa, opcao: opt };
        }
      }
    }
  }

  // 2. Match por substatusNome normalizado
  if (substatusNome) {
    const targetNome = normalizeCompareText(substatusNome);
    for (let eIdx = 0; eIdx < etapas.length; eIdx++) {
      const etapa = etapas[eIdx];
      for (const opt of etapa.opcoes || []) {
        if (normalizeCompareText(opt.nome) === targetNome) {
          return { etapaIndex: eIdx, etapa, opcao: opt };
        }
      }
    }
  }

  // 3. Match por statusTicket (para fluxo padrão ou legado)
  if (statusTicket) {
    const normGlobal = normalizeGlobalStatus(statusTicket);
    for (let eIdx = 0; eIdx < etapas.length; eIdx++) {
      const etapa = etapas[eIdx];
      for (const opt of etapa.opcoes || []) {
        if (
          opt.id === normGlobal ||
          opt.ticketStatusValue === normGlobal ||
          normalizeCompareText(opt.nome) === normalizeCompareText(statusTicket)
        ) {
          return { etapaIndex: eIdx, etapa, opcao: opt };
        }
      }
    }

    // 4. Fallback por macro status (ex.: ticket legado em 'análise' com trilha personalizada nova)
    const macro = normalizeStatusMacro(statusTicket);
    if (macro === "pendente") {
      return {
        etapaIndex: 0,
        etapa: etapas[0],
        opcao: etapas[0].opcoes[0],
      };
    }
    if (macro === "concluído") {
      for (let eIdx = etapas.length - 1; eIdx >= 0; eIdx--) {
        const opt = (etapas[eIdx].opcoes || []).find(
          (o) => o.statusMacro === "concluído"
        );
        if (opt) return { etapaIndex: eIdx, etapa: etapas[eIdx], opcao: opt };
      }
    }
    if (macro === "em andamento") {
      for (let eIdx = 1; eIdx < etapas.length; eIdx++) {
        const opt = (etapas[eIdx].opcoes || []).find(
          (o) => o.statusMacro === "em andamento"
        );
        if (opt) return { etapaIndex: eIdx, etapa: etapas[eIdx], opcao: opt };
      }
    }
  }

  return null;
}

/**
 * Calcula o estado completo de transições permitidas para um ticket,
 * funcionando tanto para a trilha personalizada quanto para o fluxo padrão.
 */
export function computeTicketTrilhaState({ trilhaStatus, ticket, canAct = null }) {
  const { isPersonalizada, etapas } = getEffectiveTrilhaEtapas(trilhaStatus);
  const rawStatus = ticket?.statusTicket || ticket?.status || "pendente";
  const globalStatus = normalizeGlobalStatus(rawStatus);

  const isCancelled = isGlobalCancelledStatus(globalStatus);
  const isSuspenso = isGlobalSuspensoStatus(globalStatus);
  const isConcluido = isGlobalConcluidoStatus(globalStatus);
  const isTerminal = isConcluido || isCancelled;
  const isAssumed = hasAnyTicketAnalista(ticket);

  const hasConcluidoInEtapas = etapas.some((et) =>
    (et.opcoes || []).some((o) => o.statusMacro === "concluído")
  );

  // Localiza etapa/opção atual (ou a etapa anterior à suspensão)
  let activeMatch = null;
  let resumeMatch = null;

  if (isSuspenso) {
    const antes = ticket?.substatusAntesSuspensao || null;
    resumeMatch =
      findOptionInEtapas(etapas, {
        substatusId: antes?.id || null,
        substatusNome: antes?.nome || null,
        statusTicket: ticket?.statusAntesSuspensao || null,
      }) || {
        etapaIndex: 0,
        etapa: etapas[0],
        opcao: etapas[0].opcoes[0],
      };
  } else if (!isCancelled) {
    activeMatch = findOptionInEtapas(etapas, {
      substatusId: ticket?.substatusId || null,
      substatusNome: ticket?.substatusNome || null,
      statusTicket: rawStatus,
    });
  }

  const baseEtapaIndex = isSuspenso
    ? resumeMatch?.etapaIndex ?? 0
    : activeMatch?.etapaIndex ?? (isConcluido ? etapas.length - 1 : 0);

  // Determina quais etapas e opções podem ser selecionadas a partir do estado atual
  const allowedOptionIds = new Set();
  const allowedStageIndices = new Set();
  let canReachGlobalConcluido = false;

  const isLockedForAssume = canAct === null ? !isAssumed : !Boolean(canAct);

  if (!isTerminal && !isLockedForAssume) {
    if (isSuspenso) {
      // Ao retomar da suspensão: pode voltar à opção/etapa anterior à suspensão
      if (resumeMatch?.opcao?.id) {
        allowedOptionIds.add(resumeMatch.opcao.id);
        allowedStageIndices.add(resumeMatch.etapaIndex);
        // Também permite irmãos "OU" da etapa onde estava suspenso (se não for etapa 0)
        if (resumeMatch.etapaIndex > 0) {
          for (const sib of resumeMatch.etapa.opcoes || []) {
            allowedOptionIds.add(sib.id);
          }
        }
      }
    } else if (baseEtapaIndex > 0) {
      // Permite alternar entre opções "OU" da própria etapa atual (ex.: Em Campo <-> Guincho)
      const currentEtapa = etapas[baseEtapaIndex];
      if (currentEtapa && Array.isArray(currentEtapa.opcoes)) {
        for (const sib of currentEtapa.opcoes) {
          allowedOptionIds.add(sib.id);
        }
        allowedStageIndices.add(baseEtapaIndex);
      }
    }

    // Avanço sequencial respeitando etapas puláveis (pulavel === true)
    let allRemainingSkippable = true;
    for (let j = baseEtapaIndex + 1; j < etapas.length; j++) {
      const etapaAlvo = etapas[j];
      allowedStageIndices.add(j);
      for (const opt of etapaAlvo.opcoes || []) {
        allowedOptionIds.add(opt.id);
      }
      if (!etapaAlvo.pulavel) {
        allRemainingSkippable = false;
        break;
      }
    }

    if (!hasConcluidoInEtapas && allRemainingSkippable) {
      canReachGlobalConcluido = true;
    }
  }

  const canSuspend = !isTerminal && !isLockedForAssume && !isSuspenso;
  const canCancel = !isTerminal && !isLockedForAssume;

  // Define qual opção é promovida automaticamente ao clicar em "Assumir Tratativa" ou enviar 1º checkpoint
  let autoPromoteOnAssume = null;
  if (!isTerminal && !isSuspenso && baseEtapaIndex === 0 && etapas.length >= 2) {
    const secondEtapa = etapas[1];
    if (
      secondEtapa &&
      Array.isArray(secondEtapa.opcoes) &&
      secondEtapa.opcoes.length === 1 &&
      secondEtapa.opcoes[0].statusMacro !== "concluído"
    ) {
      autoPromoteOnAssume = {
        etapaIndex: 1,
        etapa: secondEtapa,
        opcao: secondEtapa.opcoes[0],
      };
    }
  }

  return {
    isPersonalizada,
    etapas,
    globalStatus,
    isAssumed,
    isLockedForAssume,
    isSuspenso,
    isCancelled,
    isConcluido,
    isTerminal,
    hasConcluidoInEtapas,
    canReachGlobalConcluido,
    activeMatch,
    resumeMatch,
    baseEtapaIndex,
    allowedOptionIds,
    allowedStageIndices,
    canSuspend,
    canCancel,
    autoPromoteOnAssume,
  };
}

/**
 * Resolve o badge (texto, cor, macro label) para exibição em qualquer tela de tratativa.
 */
export function resolveTicketStatusDisplay(ticket, trilhaStatus = null) {
  const rawStatus =
    typeof ticket?.statusTicket === "string" && ticket.statusTicket.trim()
      ? ticket.statusTicket.trim()
      : typeof ticket?.status === "string" && ticket.status.trim()
      ? ticket.status.trim()
      : "pendente";

  const globalStatus = normalizeGlobalStatus(rawStatus);
  const rawConclusao =
    typeof ticket?.statusConclusao === "string"
      ? ticket.statusConclusao.trim()
      : "";

  if (globalStatus === "cancelado interno" || globalStatus === "cancelado cliente") {
    const label =
      globalStatus === "cancelado cliente"
        ? "Cancelado Cliente"
        : "Cancelado Interno";
    const colorCfg = getTrilhaColorConfig("red");
    return {
      label,
      macroLabel: null,
      colorCfg,
      className: colorCfg.badgeClass,
      isSuspenso: false,
      isTerminal: true,
    };
  }

  if (globalStatus === "suspenso") {
    const colorCfg = getTrilhaColorConfig("orange");
    const antesNome =
      ticket?.substatusAntesSuspensao?.nome || ticket?.statusAntesSuspensao || "";
    return {
      label: "Suspenso",
      macroLabel: antesNome ? `Pausado em: ${antesNome}` : "Em espera",
      colorCfg,
      className: colorCfg.badgeClass,
      isSuspenso: true,
      isTerminal: false,
    };
  }

  // Se houver substatus salvo no ticket (ou encontrado na trilha personalizada)
  const substatusNome =
    typeof ticket?.substatusNome === "string" ? ticket.substatusNome.trim() : "";
  const substatusCor =
    typeof ticket?.substatusCor === "string" ? ticket.substatusCor.trim() : "";

  if (substatusNome) {
    let resolvedCor = substatusCor;
    let resolvedMacro = normalizeStatusMacro(rawStatus);

    if (trilhaStatus && isTrilhaPersonalizadaAtiva(trilhaStatus)) {
      const match = findOptionInEtapas(trilhaStatus.etapas, {
        substatusId: ticket?.substatusId,
        substatusNome,
      });
      if (match?.opcao) {
        if (!resolvedCor) resolvedCor = match.opcao.cor;
        resolvedMacro = match.opcao.statusMacro;
      }
    }

    const fallbackCor =
      resolvedMacro === "concluído"
        ? "emerald"
        : resolvedMacro === "pendente"
        ? "amber"
        : "blue";
    const colorCfg = getTrilhaColorConfig(resolvedCor, fallbackCor);
    const macroCfg = getStatusMacroConfig(resolvedMacro);
    const fullLabel = rawConclusao
      ? `${substatusNome} - ${rawConclusao}`
      : substatusNome;
    const showMacro =
      normalizeCompareText(substatusNome) !==
      normalizeCompareText(macroCfg.label);

    return {
      label: fullLabel,
      macroLabel: showMacro ? macroCfg.label : null,
      colorCfg,
      className: colorCfg.badgeClass,
      isSuspenso: false,
      isTerminal: resolvedMacro === "concluído",
    };
  }

  // Exibição padrão (sem substatus personalizado)
  if (globalStatus === "concluído") {
    const colorCfg = getTrilhaColorConfig("emerald");
    return {
      label: rawConclusao ? `Concluído - ${rawConclusao}` : "Concluído",
      macroLabel: null,
      colorCfg,
      className: colorCfg.badgeClass,
      isSuspenso: false,
      isTerminal: true,
    };
  }

  if (globalStatus === "campo") {
    const colorCfg = getTrilhaColorConfig("indigo");
    return {
      label: "Campo",
      macroLabel: "Em Andamento",
      colorCfg,
      className: colorCfg.badgeClass,
      isSuspenso: false,
      isTerminal: false,
    };
  }

  if (globalStatus === "em tratativa") {
    const colorCfg = getTrilhaColorConfig("blue");
    return {
      label: "Em Tratativa",
      macroLabel: null,
      colorCfg,
      className: colorCfg.badgeClass,
      isSuspenso: false,
      isTerminal: false,
    };
  }

  const colorCfg = getTrilhaColorConfig("amber");
  return {
    label: "Pendente",
    macroLabel: null,
    colorCfg,
    className: colorCfg.badgeClass,
    isSuspenso: false,
    isTerminal: false,
  };
}
