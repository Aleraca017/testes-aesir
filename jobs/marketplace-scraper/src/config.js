import { db } from "./firebase.js";
import { normalizeSearch } from "./models.js";

export const CLIENTES_COLLECTION = "clientes";
const SUPPORTED_PLATFORMS = ["facebook", "olx", "mercadolivre"];

/** Buscas de teste: usadas apenas quando SEARCH_SOURCE=hardcoded. */
const HARDCODED_SEARCHES = [
  { id: "iphone13", query: "iphone 13", minPrice: 1500, maxPrice: 3500, maxResults: 30 },
  { id: "ps5", query: "playstation 5", minPrice: 2000, maxPrice: 4500, maxResults: 30 },
];

/**
 * Carrega as buscas ativas configuradas pelos clientes em `clientes/{clienteId}`:
 *   - Filtra apenas clientes com `modulosContratados.monitoramentoWebMarketplace.ativo == true`
 *   - Projeta somente `nome` e `webmonitoramento.config.marketplace` para economizar leitura/rede
 *   - Lê as listas separadas por plataforma (`facebook`, `olx`, `mercadolivre`) ignorando itens com `enabled === false`
 */
export async function loadSearches() {
  if (process.env.SEARCH_SOURCE === "hardcoded") {
    console.log("[config] SEARCH_SOURCE=hardcoded; usando buscas de teste");
    return HARDCODED_SEARCHES.map((s) => normalizeSearch(s.id, s));
  }

  const snap = await db
    .collection(CLIENTES_COLLECTION)
    .where("modulosContratados.monitoramentoWebMarketplace.ativo", "==", true)
    .select("nome", "webmonitoramento.config.marketplace")
    .get();

  const searches = [];
  let clientesComBuscas = 0;

  for (const doc of snap.docs) {
    const data = doc.data() || {};
    const clienteId = doc.id;
    const clienteNome = typeof data.nome === "string" ? data.nome.trim() : "";
    const marketplaceMap = data?.webmonitoramento?.config?.marketplace;

    if (!marketplaceMap || typeof marketplaceMap !== "object") continue;

    let countCliente = 0;

    for (const platform of SUPPORTED_PLATFORMS) {
      const platformItems = Array.isArray(marketplaceMap[platform])
        ? marketplaceMap[platform]
        : [];

      for (let idx = 0; idx < platformItems.length; idx += 1) {
        const rawItem = platformItems[idx];
        if (!rawItem || typeof rawItem !== "object") continue;
        if (rawItem.enabled === false) continue;

        const searchId =
          typeof rawItem.id === "string" && rawItem.id.trim()
            ? rawItem.id.trim()
            : `${clienteId}_${platform}_${idx + 1}`;

        const normalized = normalizeSearch(searchId, {
          ...rawItem,
          clienteId,
          clienteNome,
          marketplaces: [platform],
        });

        if (!normalized.query) continue;

        searches.push(normalized);
        countCliente += 1;
      }
    }

    if (countCliente > 0) {
      clientesComBuscas += 1;
    }
  }

  console.log(
    `[config] ${searches.length} busca(s) ativa(s) carregada(s) de ${clientesComBuscas}/${snap.size} cliente(s) com módulo ativo`,
  );

  return searches;
}
