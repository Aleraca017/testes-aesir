/**
 * Abre a matéria de cada notícia nova: resolve o link do Google News até o veículo, baixa a
 * página e extrai o texto. Tudo "melhor esforço": se algo falhar, o chamador segue só com o título.
 *
 * ATENÇÃO: resolver o link usa um endpoint NÃO documentado do Google (batchexecute), que pode
 * mudar ou limitar sem aviso. Se mudar, a rotina falha com GoogleResolveError e o job segue sem texto.
 */
import { decode } from "./googlenews.js";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
export const MAX_TEXTO_GRAVADO = 15000; // caracteres de `Texto` salvos no documento
const MAX_HTML_BYTES = 2_500_000;

export class GoogleResolveError extends Error {
  constructor(message, { rateLimited = false } = {}) {
    super(message);
    this.name = "GoogleResolveError";
    this.rateLimited = rateLimited;
  }
}

/** Lê o corpo até `stop(texto)` ser verdadeiro ou `maxBytes`, sem baixar a página inteira (~1 MB). */
async function readUntil(res, stop, maxBytes) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = "";
  let size = 0;
  try {
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      text += dec.decode(value, { stream: true });
      if (stop(text)) break;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return text;
}

/** Link/guid do Google News -> URL do veículo. */
export async function resolveGoogleUrl(guid) {
  const id = String(guid).replace(/^.*\/articles\//, "").replace(/\?.*$/, "");
  const page = await fetch(`https://news.google.com/articles/${id}?hl=pt-BR&gl=BR&ceid=BR:pt-419`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(15000),
  });
  if (page.status === 429 || page.status === 503) throw new GoogleResolveError(`HTTP ${page.status}`, { rateLimited: true });
  if (!page.ok) throw new GoogleResolveError(`HTTP ${page.status} ao abrir o link do Google News`);
  const html = await readUntil(page, (t) => /data-n-a-sg="[^"]+"/.test(t) && /data-n-a-ts="[^"]+"/.test(t), 2_000_000); // a assinatura fica no FIM da página (~1,1 MB)
  const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
  const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
  if (!sg || !ts) throw new GoogleResolveError("assinatura do artigo não encontrada (formato do Google mudou?)");

  const inner = JSON.stringify([
    "garturlreq",
    [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
    id,
    Number(ts),
    sg,
  ]);
  const res = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "User-Agent": UA },
    body: new URLSearchParams({ "f.req": JSON.stringify([[["Fbv4je", inner, null, "generic"]]]) }),
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 429 || res.status === 503) throw new GoogleResolveError(`HTTP ${res.status}`, { rateLimited: true });
  if (!res.ok) throw new GoogleResolveError(`batchexecute HTTP ${res.status}`);
  const line = (await res.text()).split("\n").find((l) => l.startsWith('[["wrb.fr"'));
  try {
    const url = JSON.parse(JSON.parse(line)[0][2])[1];
    if (typeof url === "string" && /^https?:\/\//.test(url)) return url;
  } catch {
    /* cai no erro abaixo */
  }
  throw new GoogleResolveError("não consegui extrair a URL do veículo da resposta");
}

function charsetOf(contentType, head) {
  const m = (contentType || "").match(/charset=([\w-]+)/i) || head.match(/<meta[^>]+charset=["']?([\w-]+)/i);
  return (m?.[1] || "utf-8").toLowerCase();
}

/**
 * Bytes -> texto. UTF-8 válido com acentos é praticamente impossível por acaso, então ele vale mais
 * que o charset declarado (muitos sites declaram iso-8859-1 e servem UTF-8, e o inverso também ocorre).
 * Se não for UTF-8 válido, usa o declarado; "iso-8859-1" é lido como windows-1252 (como os navegadores fazem).
 */
export function decodeHtmlBytes(buf, declared = "utf-8") {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    /* não é UTF-8 válido */
  }
  // página cortada no limite de tamanho pode terminar no meio de um caractere UTF-8: não é motivo para trocar de charset
  if (buf.length >= MAX_HTML_BYTES && /^utf-?8$/i.test(declared)) return new TextDecoder("utf-8").decode(buf);
  // não é UTF-8 válido: se declarou utf-8 ou latin1, na prática é windows-1252
  const cs = /^(utf-?8|iso-?8859-?1|latin-?1|us-ascii|ascii)$/i.test(declared) ? "windows-1252" : declared;
  try {
    return new TextDecoder(cs).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

function stripTags(s) {
  return decode(s.replace(/<[^>]+>/g, " "));
}

/** HTML -> texto da matéria (parágrafos do <article>, ou da página toda se não houver). */
export function extractText(html) {
  let h = html.replace(/<(script|style|noscript|svg|iframe|form|nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ");
  const article = h.match(/<article\b[\s\S]*?<\/article>/i);
  const paragraphsOf = (src) => {
    const seen = new Set();
    const out = [];
    for (const m of src.matchAll(/<(p|h2|h3|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
      const t = stripTags(m[2]);
      if (t.length < 40 || seen.has(t)) continue; // descarta menus/rótulos curtos e repetições
      seen.add(t);
      out.push(t);
    }
    return out;
  };
  let paras = article ? paragraphsOf(article[0]) : [];
  if (paras.join(" ").length < 300) paras = paragraphsOf(h);
  const desc = decode(html.match(/<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]*content=["']([^"']*)["']/i)?.[1] || "");
  const body = paras.join("\n");
  return (desc && !body.includes(desc.slice(0, 60)) ? `${desc}\n${body}` : body).trim();
}

/** Baixa a página do veículo e devolve o texto (string vazia se não for HTML ou não houver texto). */
export async function fetchArticleText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "pt-BR,pt;q=0.9" },
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!/html/i.test(res.headers.get("content-type") || "")) return "";
  const buf = new Uint8Array(await res.arrayBuffer()).subarray(0, MAX_HTML_BYTES);
  const head = new TextDecoder("latin1").decode(buf.subarray(0, 2000));
  return extractText(decodeHtmlBytes(buf, charsetOf(res.headers.get("content-type"), head)));
}

const cache = new Map(); // guid -> Promise<{url, texto, ok, adiar}> (uma vez por matéria por rodada)
let googleBloqueado = false;
// A página de cada matéria no Google tem ~1 MB e é limitada por IP (HTTP 429): vai devagar e com teto por rodada.
const MAX_RESOLVER_POR_RODADA = Number(process.env.ENRIQUECER_MAX) || 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let resolvidas = 0;

async function resolveComBackoff(guid) {
  try {
    return await resolveGoogleUrl(guid);
  } catch (err) {
    if (!err.rateLimited) throw err;
    console.warn("[articles] Google respondeu 429; aguardando 30s antes de tentar de novo");
    await sleep(30000);
    return resolveGoogleUrl(guid); // se limitar de novo, o erro sobe e bloqueia o resto da rodada
  }
}

/**
 * Enriquece uma notícia: URL do veículo + texto. Nunca lança.
 *  - adiar=true: o Google limitou/bloqueou; o chamador NÃO deve gravar agora (tenta de novo na próxima rodada).
 *  - ok=false (sem adiar): matéria sem texto (paywall, bloqueio do veículo); grava só com o título.
 */
export function enrich(item) {
  if (!cache.has(item.guid)) {
    cache.set(
      item.guid,
      (async () => {
        if (googleBloqueado || resolvidas >= MAX_RESOLVER_POR_RODADA) return { url: null, texto: "", ok: false, adiar: true };
        resolvidas++;
        let url;
        try {
          url = await resolveComBackoff(item.guid);
          await sleep(1200 + Math.random() * 1300); // ritmo educado com o Google
        } catch (err) {
          if (err.rateLimited) {
            googleBloqueado = true;
            console.error("[articles] Google limitou a resolução de links; o resto da rodada não grava matérias sem texto");
            return { url: null, texto: "", ok: false, adiar: true };
          }
          console.warn(`[articles] link não resolvido (${item.fonte}): ${err.message}`);
          return { url: null, texto: "", ok: false, adiar: false };
        }
        try {
          const texto = await fetchArticleText(url);
          return { url, texto, ok: texto.length >= 200, adiar: false };
        } catch (err) {
          console.warn(`[articles] sem texto de ${new URL(url).hostname}: ${err.message}`);
          return { url, texto: "", ok: false, adiar: false };
        }
      })(),
    );
  }
  return cache.get(item.guid);
}

/** Executa `fn` sobre `list` com no máximo `n` em paralelo. */
export async function pool(list, n, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (i < list.length) await fn(list[i++]);
    }),
  );
}
