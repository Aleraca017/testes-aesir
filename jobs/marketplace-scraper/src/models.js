/**
 * @typedef {Object} SearchConfig
 * @property {string} id
 * @property {string|null} clienteId
 * @property {string|null} clienteNome
 * @property {string} query
 * @property {string[]} marketplaces  "olx" | "mercadolivre" | "facebook"
 * @property {number|null} minPrice
 * @property {number|null} maxPrice
 * @property {string|null} cidade
 * @property {string|null} uf
 * @property {string} location     slug de cidade do Facebook Marketplace
 * @property {string} olxState     UF do OLX ("brasil" = nacional)
 * @property {number} maxResults
 */

/**
 * @typedef {Object} Listing
 * @property {string} marketplace
 * @property {string} externalId
 * @property {string} title
 * @property {number|null} price
 * @property {string} url
 * @property {string} searchId
 * @property {string|null} clienteId
 * @property {string|null} clienteNome
 * @property {string|null} pesquisa
 * @property {string|null} cidade
 * @property {string|null} uf
 * @property {string|null} location
 * @property {string|null} imageUrl
 * @property {string} currency
 */

export const DEFAULT_MARKETPLACES = ["olx", "mercadolivre", "facebook"];

export function slugifyLocation(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 100);
}

/** Aplica defaults e normaliza um documento/item de busca (Firestore ou hardcoded). */
export function normalizeSearch(id, raw = {}) {
  const num = (v) => {
    if (v === null || v === undefined || v === "") return null;
    const parsed = Number(v);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  };

  const cidade = typeof raw.cidade === "string" && raw.cidade.trim() ? raw.cidade.trim() : null;
  const uf = typeof raw.uf === "string" && raw.uf.trim() ? raw.uf.trim().toUpperCase() : null;
  const derivedLocation = slugifyLocation(raw.location) || slugifyLocation(cidade) || "saopaulo";
  const derivedOlxState =
    typeof raw.olxState === "string" && raw.olxState.trim()
      ? raw.olxState.trim().toLowerCase()
      : uf
      ? uf.toLowerCase()
      : "sp";

  let minPrice = num(raw.minPrice);
  let maxPrice = num(raw.maxPrice);
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  return {
    id: String(id || "").trim(),
    clienteId:
      typeof raw.clienteId === "string" && raw.clienteId.trim() ? raw.clienteId.trim() : null,
    clienteNome:
      typeof raw.clienteNome === "string" && raw.clienteNome.trim()
        ? raw.clienteNome.trim()
        : null,
    query: String(raw.query || "").trim(),
    marketplaces:
      Array.isArray(raw.marketplaces) && raw.marketplaces.length
        ? raw.marketplaces
        : DEFAULT_MARKETPLACES,
    minPrice,
    maxPrice,
    cidade,
    uf,
    location: derivedLocation,
    olxState: derivedOlxState,
    maxResults: Number(raw.maxResults) || 40,
  };
}

/** 'R$ 1.390,50' -> 1390.5 ; 'R$1.000' -> 1000 */
export function parsePrice(text) {
  if (!text) return null;
  const m = String(text).replace(/\u00a0/g, " ").match(/R\$\s*([\d.]+(?:,\d{1,2})?)/);
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function inRange(cfg, price) {
  if (price === null || price === undefined) return true;
  return (
    (cfg.minPrice === null || price >= cfg.minPrice) &&
    (cfg.maxPrice === null || price <= cfg.maxPrice)
  );
}

export function listingKey(l) {
  return l.clienteId
    ? `${l.clienteId}_${l.marketplace}_${l.externalId}`
    : `${l.marketplace}_${l.externalId}`;
}
