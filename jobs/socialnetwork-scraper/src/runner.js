import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { loadTargets, MAX_POSTS_POR_TERMO } from "./config.js";
import { fetchProfile, fetchHashtag, BlockedError } from "./instagram.js";
import { upsertPosts } from "./storage.js";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Varre os perfis configurados e grava os posts no Firestore.
 * Hashtags são puladas (exigem login no Instagram). Retorna um resumo;
 * `ok === 0 && failures > 0` indica rodada totalmente quebrada.
 */
export async function runOnce() {
  const targets = await loadTargets();
  const summary = { ok: 0, failures: 0, skipped: 0, found: 0, added: 0 };

  // Sessão logada (opcional): arquivo gerado por `npm run login`. Nunca logamos seu conteúdo.
  const sessionPath = process.env.IG_STORAGE_STATE || ".ig-session.json";
  const hasSession = existsSync(sessionPath);
  console.log(`[runner] sessão do Instagram: ${hasSession ? `usando ${sessionPath}` : "nenhuma (modo deslogado)"}`);

  const hashtagsPuladas = !hasSession ? targets.filter((t) => t.tipo === "hashtag") : [];
  if (hashtagsPuladas.length) {
    summary.skipped = hashtagsPuladas.length;
    console.warn(
      `[runner] ${hashtagsPuladas.length} hashtag(s) puladas (${hashtagsPuladas.map((h) => h.rotulo).join(", ")}): ` +
        "hashtags exigem sessão logada (npm run login)",
    );
  }
  const alvos = targets.filter((t) => !hashtagsPuladas.includes(t));
  if (!alvos.length) {
    console.log("[runner] nenhum alvo para varrer; encerrando sem abrir navegador");
    return summary;
  }
  console.log(`[runner] ${alvos.length} alvo(s) para varrer`);

  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({
    locale: "pt-BR",
    userAgent: USER_AGENT,
    viewport: { width: 1366, height: 900 },
    ...(hasSession ? { storageState: sessionPath } : {}),
  });

  try {
    for (const t of alvos) {
      try {
        const fetcher = t.tipo === "hashtag" ? fetchHashtag : fetchProfile;
        const posts = await fetcher(t.termo, MAX_POSTS_POR_TERMO, context);
        if (!posts.length) {
          console.warn(`[runner] ${t.rotulo}: nenhum post visível (privado, inexistente ou página bloqueada)`);
        }
        // distribui o resultado a cada cliente inscrito no perfil
        const items = t.clientes.flatMap((c) =>
          posts.map((post) => ({ clienteId: c.clienteId, clienteNome: c.clienteNome, rotulo: t.rotulo, post })),
        );
        const { added } = await upsertPosts(items);
        console.log(`[runner] ${t.rotulo.padEnd(22)} ${posts.length} posts, ${added.length} novos (${t.clientes.length} cli)`);
        summary.ok++;
        summary.found += posts.length;
        summary.added += added.length;
      } catch (err) {
        summary.failures++;
        console.error(`[runner] falha em ${t.rotulo}:`, err?.message || err);
        if (err instanceof BlockedError) {
          console.error("[runner] Instagram bloqueou/pediu login; interrompendo a rodada (sem insistir)");
          break;
        }
      }
      await sleep(3000 + Math.random() * 3000); // ritmo educado
    }
  } finally {
    await browser.close();
  }
  return summary;
}
