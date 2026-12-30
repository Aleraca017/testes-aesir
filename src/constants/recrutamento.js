export const CATEGORIAS_RECRUTAMENTO = [
  { id: "guincho", label: "Guincho" },
  { id: "pronta_resposta", label: "Pronta Resposta" },
  { id: "sindicancia", label: "Sindicância" },
];

export const CATEGORIAS_RECRUTAMENTO_MAP = Object.fromEntries(
  CATEGORIAS_RECRUTAMENTO.map((c) => [c.id, c])
);

export const CRITICIDADES_RECRUTAMENTO = [
  {
    id: "baixa",
    label: "Baixa",
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
  {
    id: "media",
    label: "Média",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  {
    id: "alta",
    label: "Alta",
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  },
];

export const CRITICIDADES_MAP = Object.fromEntries(
  CRITICIDADES_RECRUTAMENTO.map((c) => [c.id, c])
);

export const TIPOS_RECRUTAMENTO = [
  {
    id: "ativo",
    label: "Ativo",
    description: "Prospecção ativa realizada pela equipe",
  },
  {
    id: "passivo",
    label: "Passivo",
    description: "Contato recebido / indicação espontânea",
  },
];

export const TIPOS_MAP = Object.fromEntries(
  TIPOS_RECRUTAMENTO.map((t) => [t.id, t])
);

// Etapas 1 a 3 sequenciais; etapa 4 é decisão exclusiva (Prospectado OU Não prospectado)
export const STATUS_ETAPAS_SEQUENCIAIS = [
  {
    id: "verificacao",
    step: 1,
    label: "Verificação",
    sublabel: "Análise cadastral",
  },
  {
    id: "apto",
    step: 2,
    label: "APTO",
    sublabel: "Aprovado para contato",
  },
  {
    id: "contato",
    step: 3,
    label: "Contato",
    sublabel: "Em negociação",
  },
];

export const STATUS_DESFECHOS_FINAIS = [
  {
    id: "prospectado",
    step: 4,
    label: "Prospectado",
    sublabel: "Recrutado",
    outcome: "positive",
  },
  {
    id: "nao_prospectado",
    step: 4,
    label: "Não prospectado",
    sublabel: "Não recrutado",
    outcome: "negative",
  },
];

export const TODOS_STATUS_RECRUTAMENTO = [
  ...STATUS_ETAPAS_SEQUENCIAIS,
  ...STATUS_DESFECHOS_FINAIS,
];

export const STATUS_RECRUTAMENTO_MAP = Object.fromEntries(
  TODOS_STATUS_RECRUTAMENTO.map((s) => [s.id, s])
);

export function getStatusRecrutamentoBadgeClass(statusId) {
  switch (statusId) {
    case "prospectado":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    case "nao_prospectado":
      return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400";
    case "contato":
      return "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300";
    case "apto":
      return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
    case "verificacao":
    default:
      return "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
  }
}

// --- Solicitações de Apoio (origem SGR -> Recrutamento) ---

export const APOIO_STATUS_LIST = [
  {
    id: "solicitado",
    label: "Solicitado",
    subtitulo: "Demanda aberta aguardando análise",
    requiresSubstatus: false,
    dotClass: "bg-amber-500",
    headerBorderClass: "border-t-amber-500",
    dropHighlightClass:
      "border-amber-500/70 bg-amber-500/5 ring-2 ring-amber-500/25 dark:border-amber-400/60 dark:bg-amber-500/10",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  {
    id: "em_buscas",
    label: "Em buscas",
    subtitulo: "Equipe buscando agente na localidade",
    requiresSubstatus: false,
    dotClass: "bg-sky-500",
    headerBorderClass: "border-t-sky-500",
    dropHighlightClass:
      "border-sky-500/70 bg-sky-500/5 ring-2 ring-sky-500/25 dark:border-sky-400/60 dark:bg-sky-500/10",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  {
    id: "recrutado",
    label: "Recrutado",
    subtitulo: "Agente localizado e captado",
    requiresSubstatus: true,
    dotClass: "bg-emerald-500",
    headerBorderClass: "border-t-emerald-500",
    dropHighlightClass:
      "border-emerald-500/70 bg-emerald-500/5 ring-2 ring-emerald-500/25 dark:border-emerald-400/60 dark:bg-emerald-500/10",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  {
    id: "insucesso",
    label: "Insucesso",
    subtitulo: "Solicitação encerrada sem captação",
    requiresSubstatus: true,
    dotClass: "bg-red-500",
    headerBorderClass: "border-t-red-500",
    dropHighlightClass:
      "border-red-500/70 bg-red-500/5 ring-2 ring-red-500/25 dark:border-red-400/60 dark:bg-red-500/10",
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  },
];

export const APOIO_STATUS_MAP = Object.fromEntries(
  APOIO_STATUS_LIST.map((s) => [s.id, s])
);

export const APOIO_SUBSTATUS_BY_STATUS = {
  recrutado: [
    {
      id: "recrutamento_ativo",
      label: "Recrutamento ativo",
      description: "Prospecção ativa realizada pelo time de recrutamento",
      badgeClass:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    },
    {
      id: "recrutamento_passivo",
      label: "Recrutamento passivo",
      description: "Captação por indicação ou contato espontâneo na região",
      badgeClass:
        "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    },
  ],
  insucesso: [
    {
      id: "sem_agentes_localizados",
      label: "Sem agentes localizados",
      description: "Nenhum agente disponível localizado na região",
      badgeClass:
        "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
    },
    {
      id: "prazo_excedido",
      label: "Prazo excedido",
      description: "Tempo limite da solicitação ultrapassado",
      badgeClass:
        "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    },
  ],
};

export const TODOS_APOIO_SUBSTATUS = [
  ...APOIO_SUBSTATUS_BY_STATUS.recrutado,
  ...APOIO_SUBSTATUS_BY_STATUS.insucesso,
];

export const APOIO_SUBSTATUS_MAP = Object.fromEntries(
  TODOS_APOIO_SUBSTATUS.map((s) => [s.id, s])
);
