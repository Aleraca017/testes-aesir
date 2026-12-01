/**
 * Instagram SEM API oficial: lê a página pública do perfil num navegador, deslogado.
 *
 * O que o Instagram entrega deslogado (testado em 2026-12-01):
 *  - PERFIL: ~12 posts/reels, com link, imagem e data. SEM legenda, curtidas ou comentários.
 *    A ordem não é cronológica (posts fixados vêm primeiro); a deduplicação cuida disso.
 *  - HASHTAG: redireciona para uma página sem posts. Exige login, então NÃO é suportada aqui.
 *
 * Não tentamos contornar login, verificação ou bloqueio: se o Instagram redirecionar para
 * login/desafio, a rodada é interrompida (BlockedError) em vez de insistir.
 */
// Função real (não string): no Playwright para Node, evaluate("() => ...") avalia a expressão
// e devolve undefined em vez de executar a função.
function extractLinks() {
  return [...document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]')].map((a) => {
    const img = a.querySelector("img");
    return { href: a.getAttribute("href"), alt: img ? img.alt : null, src: img ? img.src : null };
  });
}

export class BlockedError extends Error {
  constructor(message) {
    super(message);
    this.name = "BlockedError";
  }
}

/** "Photo by X on November 17, 2026." -> Date (o alt vem em inglês mesmo com locale pt-BR). */
function parseAltDate(alt) {
  const m = (alt || "").match(/\bon ([A-Z][a-z]+ \d{1,2}, \d{4})/);
  if (!m) return null;
  const d = new Date(`${m[1]} 12:00:00 UTC`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Abre a URL, interrompe se o Instagram mandar para login/desafio e devolve os links de posts. */
async function loadGrid(context, url) {
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(4000);
    const final = new URL(page.url()).pathname;
    if (/^\/accounts\/login|^\/challenge|^\/suspended/.test(final)) {
      throw new BlockedError(`Instagram redirecionou para ${final} (sessão expirada ou desafio)`);
    }
    return { finalPath: final, raw: (await page.evaluate(extractLinks)) || [] };
  } finally {
    await page.close();
  }
}

function toPosts(raw, limit, { username = null, titlePrefix }) {
  const seen = new Map();
  for (const r of raw) {
    // /natgeo/p/CODE/ ou /p/CODE/ ; /natgeo/reel/CODE/ ou /reel/CODE/
    const m = (r.href || "").match(/\/(p|reel)\/([\w-]+)\/?/);
    if (!m || seen.has(m[2])) continue;
    seen.set(m[2], {
      externalId: m[2],
      title: `${m[1] === "reel" ? "Reel" : "Post"} ${titlePrefix}`,
      caption: "", // a grade não traz legenda
      mediaType: m[1] === "reel" ? "VIDEO" : "IMAGE",
      imageUrl: r.src || null,
      url: `https://www.instagram.com/${m[1]}/${m[2]}/`,
      publishedAt: parseAltDate(r.alt),
      likes: null,
      comments: null,
      username,
    });
  }
  return [...seen.values()].slice(0, limit);
}

/** Posts públicos de um perfil. `username` sem '@'. Funciona deslogado e logado. */
export async function fetchProfile(username, limit, context) {
  const { raw } = await loadGrid(context, `https://www.instagram.com/${encodeURIComponent(username)}/`);
  return toPosts(raw, limit, { username, titlePrefix: `de @${username}` });
}

/**
 * Posts de uma hashtag (`tag` sem '#'). EXIGE sessão logada: deslogado o Instagram redireciona
 * para /popular/ sem posts. A extração da grade logada ainda NÃO foi validada.
 */
export async function fetchHashtag(tag, limit, context) {
  const { finalPath, raw } = await loadGrid(
    context,
    `https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`,
  );
  if (finalPath.startsWith("/popular/")) {
    throw new BlockedError("hashtag redirecionou para /popular/: sessão ausente ou sem permissão");
  }
  return toPosts(raw, limit, { titlePrefix: `em #${tag}` });
}
