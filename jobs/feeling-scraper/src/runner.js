import { loadTargets, MAX_ITENS_POR_QUERY, JANELA } from "./config.js";
import { searchNews, RateLimitedError } from "./googlenews.js";
import { upsertNews } from "./storage.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// orçamento de tempo da rodada: para antes do task-timeout do Job (15m) em vez de morrer no meio
const TEMPO_MAX_MS = (Number(process.env.TEMPO_MAX_MIN) || 12) * 60 * 1000;

/** Uma rodada: busca cada expressão no Google News e grava as notícias para os clientes inscritos. */
export async function runOnce() {
  const started = Date.now();
  const targets = await loadTargets();
  const summary = { ok: 0, failures: 0, skipped: 0, found: 0, added: 0, updated: 0, semTexto: 0, adiadas: 0, descartadas: 0, classificadas: 0 };
  console.log(`[runner] janela=${JANELA}, ${targets.length} busca(s)${process.env.DRY_RUN === "1" ? " (DRY_RUN: não grava)" : ""}`);

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (Date.now() - started > TEMPO_MAX_MS) {
      summary.skipped = targets.length - i;
      console.warn(`[runner] orçamento de tempo esgotado; ${summary.skipped} busca(s) ficaram para a próxima rodada`);
      break;
    }
    try {
      const { query, items } = await searchNews(t.expressao, { janela: JANELA, limit: MAX_ITENS_POR_QUERY });
      const entries = t.clientes.flatMap((cliente) => items.map((item) => ({ cliente, expressao: t.expressao, item })));
      const r = await upsertNews(entries);
      console.log(
        `[runner] ${query.slice(0, 70).padEnd(70)} ${String(items.length).padStart(3)} itens, ${r.added} novos (${r.semTexto} sem texto), ` +
          `${r.updated} já tinha, ${r.descartadas} descartadas, ${r.classificadas} com sentimento, ${r.adiadas} adiadas (${t.clientes.length} cli)`,
      );
      summary.ok++;
      summary.found += items.length;
      summary.added += r.added;
      summary.updated += r.updated;
      summary.semTexto += r.semTexto;
      summary.adiadas += r.adiadas;
      summary.descartadas += r.descartadas;
      summary.classificadas += r.classificadas;
    } catch (err) {
      summary.failures++;
      console.error(`[runner] falha em "${t.expressao.slice(0, 70)}":`, err?.message || err);
      if (err instanceof RateLimitedError) {
        summary.skipped = targets.length - i - 1;
        console.error("[runner] Google News limitou/bloqueou; interrompendo a rodada (sem insistir)");
        break;
      }
    }
    await sleep(1500 + Math.random() * 1500); // ritmo educado
  }
  return summary;
}
