// Rotas permitidas para grupos de acesso do tipo "cliente" (compartilhadas entre UI e backend no AESIR-2.0).
// Garante que contas de clientes nunca recebam rotas internas administrativas ou operacionais.

export const CLIENT_PORTAL_TICKET_ROUTE_IDS = [
  "tickets-cliente-nova",
  "tickets-cliente-historico",
];

export const CLIENT_PORTAL_WEBMON_ROUTE_IDS = [
  "webmonitoramento-configuracao",
  "webmonitoramento-dashboards",
  "webmonitoramento-feed",
];

export const CLIENT_PORTAL_SINDICANCIA_ROUTE_IDS = [
  "inteligencia-sindicancia-nova",
  "inteligencia-sindicancia-tratar",
];

export const CLIENT_PORTAL_TELECOM_ROUTE_IDS = [
  "inteligencia-telecom-tecnicos-historico",
];

export const CLIENT_PORTAL_LEAF_ROUTE_IDS = [
  ...CLIENT_PORTAL_TICKET_ROUTE_IDS,
  ...CLIENT_PORTAL_WEBMON_ROUTE_IDS,
  ...CLIENT_PORTAL_SINDICANCIA_ROUTE_IDS,
  ...CLIENT_PORTAL_TELECOM_ROUTE_IDS,
];

export const CLIENT_ALLOWED_ROUTE_IDS = new Set([
  "tickets",
  ...CLIENT_PORTAL_TICKET_ROUTE_IDS,
  "webmonitoramento",
  ...CLIENT_PORTAL_WEBMON_ROUTE_IDS,
  "inteligencia",
  "inteligencia-sindicancia",
  ...CLIENT_PORTAL_SINDICANCIA_ROUTE_IDS,
  "inteligencia-telecom",
  "inteligencia-telecom-tecnicos",
  ...CLIENT_PORTAL_TELECOM_ROUTE_IDS,
]);

export function sanitizeClientGroupPermissoes(permissoes = []) {
  if (!Array.isArray(permissoes)) return [];
  const seen = new Set();
  const result = [];
  for (const item of permissoes) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!id || seen.has(id) || !CLIENT_ALLOWED_ROUTE_IDS.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

const CLIENT_ROUTE_LABEL_OVERRIDES = {
  "inteligencia-sindicancia-tratar": "Acompanhar Sindicâncias",
};

export function filterMenuForClientGroup(items = []) {
  return items
    .map((item) => {
      if (!item?.id || !CLIENT_ALLOWED_ROUTE_IDS.has(item.id)) return null;
      const labelOverride = CLIENT_ROUTE_LABEL_OVERRIDES[item.id];
      const nextItem = labelOverride ? { ...item, label: labelOverride } : item;
      if (Array.isArray(nextItem.children) && nextItem.children.length > 0) {
        const children = filterMenuForClientGroup(nextItem.children);
        return children.length > 0 ? { ...nextItem, children } : null;
      }
      return nextItem;
    })
    .filter(Boolean);
}
