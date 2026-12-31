// Mapeamento e regras de visibilidade de permissões por diretoria (DIPS = Inteligência, DOP = Operação, Ambas).

export const PERMISSAO_DIPS = "permissoes_dips";
export const PERMISSAO_DOP = "permissoes_dop";

export const DIRETORIA_ESCOPO = {
  DIPS: "dips",
  DOP: "dop",
  AMBAS: "ambas",
};

export const DIRETORIAS_PERMISSOES_OPCOES = [
  {
    valor: DIRETORIA_ESCOPO.DIPS,
    sigla: "DIPS",
    rotulo: "Inteligência (DIPS)",
    rotuloCurto: "Inteligência • DIPS",
    descricao:
      "Visível e gerenciável apenas por usuários com a permissão permissoes_dips.",
    permissaoNecessaria: PERMISSAO_DIPS,
  },
  {
    valor: DIRETORIA_ESCOPO.DOP,
    sigla: "DOP",
    rotulo: "Operação (DOP)",
    rotuloCurto: "Operação • DOP",
    descricao:
      "Visível e gerenciável apenas por usuários com a permissão permissoes_dop.",
    permissaoNecessaria: PERMISSAO_DOP,
  },
  {
    valor: DIRETORIA_ESCOPO.AMBAS,
    sigla: "AMBAS",
    rotulo: "Ambas (DIPS e DOP)",
    rotuloCurto: "Ambas Diretorias",
    descricao:
      "Visível e gerenciável por usuários com permissoes_dips ou permissoes_dop.",
    permissaoNecessaria: `${PERMISSAO_DIPS} ou ${PERMISSAO_DOP}`,
  },
];

export const DIRETORIA_META_MAP = Object.fromEntries(
  DIRETORIAS_PERMISSOES_OPCOES.map((item) => [item.valor, item])
);

// Mapeamento padrão das permissões conhecidas do sistema para sua diretoria.
export const DEFAULT_PERMISSAO_DIRETORIA_MAP = {
  // Controle de acesso por diretoria
  permissoes_dips: DIRETORIA_ESCOPO.DIPS,
  permissoes_dop: DIRETORIA_ESCOPO.DOP,

  // Inteligência (DIPS)
  alterar_status_sind: DIRETORIA_ESCOPO.DIPS,
  editar_dados_sind: DIRETORIA_ESCOPO.DIPS,
  gerenciar_metas_sind: DIRETORIA_ESCOPO.DIPS,
  gerenciar_plantao_dips: DIRETORIA_ESCOPO.DIPS,
  historico_checklist: DIRETORIA_ESCOPO.DIPS,
  registrar_oc_telecom: DIRETORIA_ESCOPO.DIPS,
  editar_oc_telecom: DIRETORIA_ESCOPO.DIPS,
  pode_gerenciar_sites: DIRETORIA_ESCOPO.DIPS,
  editar_acessos_tecnicos: DIRETORIA_ESCOPO.DIPS,
  excluir_acesso_tecnicos: DIRETORIA_ESCOPO.DIPS,
  ver_dados_sensiveis: DIRETORIA_ESCOPO.DIPS,
  lancar_pagamentos_soft: DIRETORIA_ESCOPO.DIPS,
  lancar_pagamentos_sci2: DIRETORIA_ESCOPO.DIPS,

  // Operação (DOP)
  gerenciar_dop: DIRETORIA_ESCOPO.DOP,
  gerenciar_padrao_arquivamento: DIRETORIA_ESCOPO.DOP,

  // Ambas as diretorias (DIPS e DOP)
  criar_usuario: DIRETORIA_ESCOPO.AMBAS,
  editar_usuario: DIRETORIA_ESCOPO.AMBAS,
  bloquear_usuarios: DIRETORIA_ESCOPO.AMBAS,
  excluir_usuario: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_permissoes: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_diretoria: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_equipes: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_meu_time: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_clientes: DIRETORIA_ESCOPO.AMBAS,
  acessar_portal_clientes: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_escalas: DIRETORIA_ESCOPO.AMBAS,
  aprovar_trocas_wfm: DIRETORIA_ESCOPO.AMBAS,
  solicitar_trocas_wfm: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_solicitacoes: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_valores: DIRETORIA_ESCOPO.AMBAS,
  gerenciar_changelogs: DIRETORIA_ESCOPO.AMBAS,
  pode_solicitar_demandas: DIRETORIA_ESCOPO.AMBAS,
  pode_ver_todas_demandas: DIRETORIA_ESCOPO.AMBAS,
  pode_aprovar_demandas: DIRETORIA_ESCOPO.AMBAS,
  pode_desenvolver_demandas: DIRETORIA_ESCOPO.AMBAS,
  pode_liberar_pagamentos: DIRETORIA_ESCOPO.AMBAS,
  cadastrar_agentes_campo: DIRETORIA_ESCOPO.AMBAS,
  editar_agentes_campo: DIRETORIA_ESCOPO.AMBAS,
  cadastrar_recrutamento_agentes: DIRETORIA_ESCOPO.AMBAS,
  editar_recrutamento_agentes: DIRETORIA_ESCOPO.AMBAS,
  configurar_webmonitoramento: DIRETORIA_ESCOPO.AMBAS,
  visualizar_webmonitoramento: DIRETORIA_ESCOPO.AMBAS,
  editar_sentimento_webmonitoramento: DIRETORIA_ESCOPO.AMBAS,
  aprovar_frases_lousa: DIRETORIA_ESCOPO.AMBAS,
};

function normalizeText(value) {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function normalizeDiretoriaEscopo(value) {
  const norm = normalizeText(value);
  if (!norm) return null;

  if (
    norm === DIRETORIA_ESCOPO.DIPS ||
    norm === "inteligencia" ||
    norm.includes("dips")
  ) {
    return DIRETORIA_ESCOPO.DIPS;
  }

  if (
    norm === DIRETORIA_ESCOPO.DOP ||
    norm === "operacao" ||
    norm === "operacoes" ||
    norm.includes("dop")
  ) {
    return DIRETORIA_ESCOPO.DOP;
  }

  if (
    norm === DIRETORIA_ESCOPO.AMBAS ||
    norm === "ambos" ||
    norm === "todas" ||
    norm === "todos" ||
    norm === "geral"
  ) {
    return DIRETORIA_ESCOPO.AMBAS;
  }

  return null;
}

export function resolvePermissaoDiretoria(id, data = {}) {
  const explicit = normalizeDiretoriaEscopo(data?.diretoria);
  if (explicit) return explicit;

  const cleanId = typeof id === "string" ? id.trim() : "";
  if (cleanId && DEFAULT_PERMISSAO_DIRETORIA_MAP[cleanId]) {
    return DEFAULT_PERMISSAO_DIRETORIA_MAP[cleanId];
  }

  const normCat = normalizeText(data?.categoria);
  if (
    normCat.includes("dips") ||
    normCat.includes("inteligencia") ||
    normCat.includes("sindicancia") ||
    normCat.includes("telecom") ||
    normCat.includes("financeiro")
  ) {
    return DIRETORIA_ESCOPO.DIPS;
  }

  if (normCat.includes("dop") || normCat.includes("operacao")) {
    return DIRETORIA_ESCOPO.DOP;
  }

  return DIRETORIA_ESCOPO.AMBAS;
}

// Mapeamento de rotas do SIDEBAR_MENU para a diretoria correspondente.
export function getRouteDiretoriaEscopo(routeId) {
  if (typeof routeId !== "string") return DIRETORIA_ESCOPO.AMBAS;
  const cleanId = routeId.trim();
  if (!cleanId) return DIRETORIA_ESCOPO.AMBAS;

  if (cleanId === "inteligencia" || cleanId.startsWith("inteligencia-")) {
    return DIRETORIA_ESCOPO.DIPS;
  }

  if (cleanId === "gerencia-dop" || cleanId.startsWith("gerencia-dop-")) {
    return DIRETORIA_ESCOPO.DOP;
  }

  return DIRETORIA_ESCOPO.AMBAS;
}

// Resolve o acesso estrito do usuário às permissões de cada diretoria a partir do mapa de ações.
export function resolveDiretoriaAccess(acoes = {}) {
  const safeAcoes =
    acoes && typeof acoes === "object" && !Array.isArray(acoes) ? acoes : {};
  const dips = safeAcoes[PERMISSAO_DIPS] === true;
  const dop = safeAcoes[PERMISSAO_DOP] === true;

  return {
    dips,
    dop,
    ambas: dips || dop,
    hasAny: dips || dop,
  };
}

export function canAccessDiretoriaEscopo(escopo, dirAccess) {
  const normalized =
    normalizeDiretoriaEscopo(escopo) || DIRETORIA_ESCOPO.AMBAS;
  if (!dirAccess) return false;
  if (normalized === DIRETORIA_ESCOPO.DIPS) return Boolean(dirAccess.dips);
  if (normalized === DIRETORIA_ESCOPO.DOP) return Boolean(dirAccess.dop);
  return Boolean(dirAccess.dips || dirAccess.dop);
}

export function getDiretoriaMeta(escopo) {
  const normalized =
    normalizeDiretoriaEscopo(escopo) || DIRETORIA_ESCOPO.AMBAS;
  return DIRETORIA_META_MAP[normalized] || DIRETORIA_META_MAP[DIRETORIA_ESCOPO.AMBAS];
}
