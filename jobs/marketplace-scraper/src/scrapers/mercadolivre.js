import { inRange } from "../models.js";

export const name = "mercadolivre";

/**
 * API oficial do Mercado Livre. A busca HTML redireciona navegador automatizado para uma
 * verificação de conta, então o caminho suportado é a API (app em developers.mercadolivre.com.br).
 * Env: ML_CLIENT_ID / ML_CLIENT_SECRET. Sem elas o marketplace é pulado.
 *
 * ATENÇÃO: ainda não foi testado com credenciais reais.
 */
const API = "https://api.mercadolibre.com";
let token = null;
let tokenExp = 0;

async function getToken() {
  const id = process.env.ML_CLIENT_ID;
  const secret = process.env.ML_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (token && Date.now() < tokenExp - 60_000) return token;

  const res = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: id,
      client_secret: secret,
    }),
  });
  if (!res.ok) throw new Error(`oauth ML falhou (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  token = j.access_token;
  tokenExp = Date.now() + (j.expires_in || 21600) * 1000;
  return token;
}

export async function search(cfg) {
  const bearer = await getToken();
  if (!bearer) {
    console.warn("[mercadolivre] ML_CLIENT_ID/ML_CLIENT_SECRET não definidos - pulando");
    return [];
  }
  const params = new URLSearchParams({ q: cfg.query, limit: String(Math.min(cfg.maxResults, 50)) });
  if (cfg.minPrice !== null || cfg.maxPrice !== null) {
    const hi = cfg.maxPrice !== null ? Math.trunc(cfg.maxPrice) : "*";
    params.set("price", `${Math.trunc(cfg.minPrice ?? 0)}-${hi}`);
  }
  const res = await fetch(`${API}/sites/MLB/search?${params}`, {
    headers: { authorization: `Bearer ${bearer}`, accept: "application/json" },
  });
  if (res.status === 401 || res.status === 403) {
    console.error(`[mercadolivre] API recusou (${res.status}): ${(await res.text()).slice(0, 200)}`);
    return [];
  }
  if (!res.ok) throw new Error(`busca ML falhou (${res.status})`);
  const { results = [] } = await res.json();

  return results
    .filter((it) => inRange(cfg, it.price))
    .slice(0, cfg.maxResults)
    .map((it) => {
      const addr = it.address || {};
      const location = [addr.city_name, addr.state_name].filter(Boolean).join(", ") || null;
      return {
        marketplace: "mercadolivre",
        externalId: it.id,
        title: it.title,
        price: it.price ?? null,
        currency: it.currency_id || "BRL",
        url: it.permalink,
        searchId: cfg.id,
        location,
        imageUrl: (it.thumbnail || "").replace("http://", "https://") || null,
      };
    });
}
