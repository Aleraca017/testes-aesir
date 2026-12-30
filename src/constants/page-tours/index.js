import { GERAL_PAGE_TOURS } from "./geral.js";
import { GERENCIA_PAGE_TOURS } from "./gerencia.js";
import { OPERACIONAL_PAGE_TOURS } from "./operacional.js";
import { INTELIGENCIA_TELECOM_PAGE_TOURS } from "./inteligencia-telecom.js";
import { INTELIGENCIA_SINDICANCIA_FINANCEIRO_PAGE_TOURS } from "./inteligencia-sindicancia-financeiro.js";

export const PAGE_TOURS = {
  ...GERAL_PAGE_TOURS,
  ...GERENCIA_PAGE_TOURS,
  ...OPERACIONAL_PAGE_TOURS,
  ...INTELIGENCIA_TELECOM_PAGE_TOURS,
  ...INTELIGENCIA_SINDICANCIA_FINANCEIRO_PAGE_TOURS,
};

const DYNAMIC_PAGE_TOURS = [
  {
    pattern: /^\/inteligencia\/telecom\/manutencao\/relatorios\/(?!novo$)[^/]+$/,
    key: "/inteligencia/telecom/manutencao/relatorios/[id]",
  },
  {
    pattern: /^\/tickets\/interno\/tratativas\/[^/]+$/,
    key: "/tickets/interno/tratativas/[id]",
  },
];

const DEFAULT_FALLBACK_TOUR = {
  fallback: {
    title: "Navegação no AESIR",
    description:
      "Use o menu lateral para alternar entre os módulos liberados e os controles desta página para operar seus dados.",
  },
  steps: [
    {
      element: "main h1",
      title: "Área principal",
      description:
        "Aqui ficam as informações e ações principais da página atual.",
      side: "bottom",
      align: "start",
    },
  ],
};

function normalizePath(pathname) {
  if (!pathname || typeof pathname !== "string") return "/";
  const clean = pathname.split("?")[0].split("#")[0];
  if (clean.length > 1 && clean.endsWith("/")) {
    return clean.slice(0, -1);
  }
  return clean;
}

export function getPageTourConfig(pathname) {
  const normalized = normalizePath(pathname);

  if (PAGE_TOURS[normalized]) {
    return PAGE_TOURS[normalized];
  }

  for (const matcher of DYNAMIC_PAGE_TOURS) {
    if (matcher.pattern.test(normalized) && PAGE_TOURS[matcher.key]) {
      return PAGE_TOURS[matcher.key];
    }
  }

  return DEFAULT_FALLBACK_TOUR;
}
