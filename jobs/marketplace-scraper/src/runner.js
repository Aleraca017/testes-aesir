import { chromium } from "playwright";
import { loadSearches } from "./config.js";
import { upsertListings } from "./storage.js";
import * as olx from "./scrapers/olx.js";
import * as facebook from "./scrapers/facebook.js";
import * as mercadolivre from "./scrapers/mercadolivre.js";

const SCRAPERS = { olx, facebook, mercadolivre };
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getRegionKey(marketplace, cfg) {
  if (marketplace === "facebook") return cfg.location || "";
  if (marketplace === "olx") return cfg.olxState || "";
  return "br";
}

/**
 * Agrupa buscas idênticas (mesmo marketplace, query, região e faixa de preço)
 * para raspar a página apenas uma vez quando mais de um cliente monitora o mesmo alvo,
 * distribuindo os anúncios encontrados para cada cliente inscrito.
 */
function buildScrapeGroups(searches) {
  const groups = new Map();

  for (const cfg of searches) {
    for (const mk of cfg.marketplaces) {
      if (!SCRAPERS[mk]) {
        console.warn(`[runner] marketplace desconhecido: ${mk}`);
        continue;
      }

      const regionKey = getRegionKey(mk, cfg);
      const signature = [
        mk,
        cfg.query.toLowerCase(),
        regionKey,
        cfg.minPrice ?? "",
        cfg.maxPrice ?? "",
      ].join("::");

      const existing = groups.get(signature);
      if (!existing) {
        groups.set(signature, {
          marketplace: mk,
          baseCfg: { ...cfg },
          subscribers: [cfg],
        });
      } else {
        existing.baseCfg.maxResults = Math.max(existing.baseCfg.maxResults, cfg.maxResults);
        existing.subscribers.push(cfg);
      }
    }
  }

  return [...groups.values()];
}

/**
 * Executa todas as buscas ativas configuradas pelos clientes e grava no Firestore.
 * Retorna um resumo; `failures` > 0 e `ok` === 0 indica rodada totalmente quebrada.
 */
export async function runOnce() {
  const searches = await loadSearches();
  const summary = { ok: 0, failures: 0, found: 0, added: 0, priceDrops: 0 };

  if (!searches.length) {
    console.log("[runner] nenhuma busca ativa encontrada; encerrando sem abrir navegador");
    return summary;
  }

  const groups = buildScrapeGroups(searches);
  console.log(
    `[runner] ${searches.length} busca(s) ativa(s) agrupada(s) em ${groups.length} execução(ões) de scraping`,
  );

  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({
    locale: "pt-BR",
    userAgent: USER_AGENT,
    viewport: { width: 1366, height: 900 },
  });

  try {
    for (const group of groups) {
      const { marketplace: mk, baseCfg, subscribers } = group;
      const scraper = SCRAPERS[mk];

      try {
        const rawFound = await scraper.search(baseCfg, context);

        const enrichedListings = [];
        for (const sub of subscribers) {
          for (const item of rawFound.slice(0, sub.maxResults)) {
            enrichedListings.push({
              ...item,
              searchId: sub.id,
              clienteId: sub.clienteId,
              clienteNome: sub.clienteNome,
              pesquisa: sub.query,
              cidade: sub.cidade,
              uf: sub.uf,
            });
          }
        }

        const { added, priceDrops } = await upsertListings(enrichedListings);
        const labelAlvo = `${baseCfg.query} (${subscribers.length} cli)`;
        console.log(
          `[runner] ${mk.padEnd(12)} ${labelAlvo.padEnd(28)} ${rawFound.length} raspados, ${added.length} novos, ${priceDrops.length} queda(s) de preço`,
        );

        summary.ok++;
        summary.found += enrichedListings.length;
        summary.added += added.length;
        summary.priceDrops += priceDrops.length;
      } catch (err) {
        // um marketplace/alvo quebrado não derruba os outros
        summary.failures++;
        console.error(`[runner] falha em ${mk} / "${baseCfg.query}":`, err);
      }

      await sleep(2000 + Math.random() * 3000); // ritmo educado
    }
  } finally {
    await browser.close();
  }
  return summary;
}
