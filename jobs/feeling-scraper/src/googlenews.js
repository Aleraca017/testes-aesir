/**
 * Google News via RSS (sem navegador, sem API key).
 *   https://news.google.com/rss/search?q=...&hl=pt-BR&gl=BR&ceid=BR:pt-419
 * Devolve até ~100 itens por busca com título, fonte, data e link (redirecionador do Google News).
 * O RSS NÃO traz o texto da matéria nem a URL original do veículo.
 */
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export class RateLimitedError extends Error {
  constructor(message) {
    super(message);
    this.name = "RateLimitedError";
  }
}

/**
 * Expressão do cadastro ("a OR b AND c OR d") -> query do Google News.
 * Semântica adotada: OR agrupa e AND liga os grupos, igual ao Google: "(a OR b) (c OR d)".
 * Termo com espaço vira frase exata ("uber eats").
 */
export function expressionToGoogleQuery(expressao) {
  const parts = String(expressao || "").trim().split(/\s+(AND|OR)\s+/);
  const groups = [[]];
  for (let i = 0; i < parts.length; i += 2) {
    const term = parts[i].trim().replace(/"/g, "");
    if (i > 0 && parts[i - 1] === "AND") groups.push([]);
    if (term) groups[groups.length - 1].push(/\s/.test(term) ? `"${term}"` : term);
  }
  return groups
    .filter((g) => g.length)
    .map((g) => (g.length > 1 ? `(${g.join(" OR ")})` : g[0]))
    .join(" ");
}

// Entidades HTML nomeadas. Latin-1 (160-255) inclui todos os acentos do português (&oacute; &atilde; &ccedil;...).
// Os nomes diferenciam maiúscula/minúscula (&Aacute; != &aacute;).
const LATIN1 =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest " +
  "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig " +
  "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";
const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„",
  bull: "•", hellip: "…", euro: "€", trade: "™", prime: "′", Prime: "″",
};
LATIN1.split(" ").forEach((name, i) => (ENTITIES[name] = String.fromCharCode(160 + i)));
ENTITIES.nbsp = " ";

const ENTITY_RE = /&(?:#(\d+)|#x([0-9a-f]+)|([a-z][a-z0-9]*));/gi;
export function decodeEntities(s) {
  return s.replace(ENTITY_RE, (m, dec, hex, name) => {
    if (name) return ENTITIES[name] ?? m;
    const cp = dec ? Number(dec) : parseInt(hex, 16);
    try {
      return String.fromCodePoint(cp);
    } catch {
      return m;
    }
  });
}

export function decode(s) {
  let out = String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  out = decodeEntities(out);
  if (ENTITY_RE.test(out)) out = decodeEntities(out); // texto codificado em dobro (&amp;oacute;)
  ENTITY_RE.lastIndex = 0;
  return out.replace(/\s+/g, " ").trim();
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : "";
}

function parseItems(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = m[1];
    const sourceTag = block.match(/<source(?:\s+url="([^"]*)")?[^>]*>([\s\S]*?)<\/source>/);
    const fonte = sourceTag ? decode(sourceTag[2]) : "";
    const fonteUrl = sourceTag?.[1] ? decode(sourceTag[1]) : "";
    let titulo = tag(block, "title");
    if (fonte && titulo.endsWith(` - ${fonte}`)) titulo = titulo.slice(0, -(fonte.length + 3)).trim();
    const guid = tag(block, "guid") || tag(block, "link");
    const pub = new Date(tag(block, "pubDate"));
    if (!guid || !titulo) continue;
    items.push({
      guid,
      titulo,
      fonte: fonte || null,
      fonteUrl: fonteUrl || null,
      url: tag(block, "link"),
      publishedAt: Number.isNaN(pub.getTime()) ? null : pub,
    });
  }
  return items;
}

/** Busca notícias. `janela` no formato do Google (ex.: "1d", "6h", "7d"). */
export async function searchNews(expressao, { janela = "1d", limit = 50 } = {}) {
  const q = expressionToGoogleQuery(expressao);
  if (!q) return { query: q, items: [] };
  const url =
    `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:${janela}`)}` +
    "&hl=pt-BR&gl=BR&ceid=BR:pt-419";

  let res;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/rss+xml" }, signal: AbortSignal.timeout(20000) });
      break;
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  if (res.status === 429 || res.status === 503) {
    throw new RateLimitedError(`Google News respondeu ${res.status} (limite de requisições)`);
  }
  if (!res.ok) throw new Error(`Google News respondeu HTTP ${res.status}`);
  const xml = await res.text();
  if (!xml.includes("<rss")) throw new RateLimitedError("resposta sem RSS (possível bloqueio/captcha)");
  return { query: q, items: parseItems(xml).slice(0, limit) };
}
