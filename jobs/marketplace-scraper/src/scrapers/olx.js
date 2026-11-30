import { inRange, parsePrice } from "../models.js";

export const name = "olx";

export function buildUrl(cfg) {
  const region = !cfg.olxState || cfg.olxState === "brasil" ? "brasil" : `estado-${cfg.olxState}`;
  const params = new URLSearchParams({ q: cfg.query });
  if (cfg.minPrice !== null) params.set("ps", String(Math.trunc(cfg.minPrice)));
  if (cfg.maxPrice !== null) params.set("pe", String(Math.trunc(cfg.maxPrice)));
  params.set("sf", "1"); // mais recentes primeiro
  return `https://www.olx.com.br/${region}?${params}`;
}

function extractCards() {
  return [...document.querySelectorAll("section.olx-adcard")].map((c) => {
    const a = c.querySelector('a[data-testid="adcard-link"]');
    const img = c.querySelector("img");
    return {
      href: a && a.href,
      title: a && (a.title || a.textContent),
      price: (c.querySelector("h3") || {}).textContent || null,
      text: c.innerText,
      img: img && (img.currentSrc || img.src),
    };
  });
}

export async function search(cfg, context) {
  const page = await context.newPage();
  let raw;
  try {
    await page.goto(buildUrl(cfg), { waitUntil: "domcontentloaded", timeout: 45000 });
    try {
      await page.waitForSelector("section.olx-adcard", { timeout: 15000 });
    } catch {
      console.warn(`[olx] nenhum card para "${cfg.query}" (sem resultados ou página bloqueada)`);
      return [];
    }
    raw = await page.evaluate(extractCards);
  } finally {
    await page.close();
  }

  const out = [];
  for (const r of raw) {
    if (!r.href) continue;
    const m = r.href.match(/-(\d{6,})(?:\?|$)/);
    if (!m) continue;
    const price = parsePrice(r.price);
    if (!inRange(cfg, price)) continue;

    // texto do card: ... preço, parcelas, local, "Hoje, 09:39"
    const lines = (r.text || "").split("\n").map((s) => s.trim()).filter(Boolean);
    const di = lines.findIndex((ln) => /^(Hoje|Ontem|\d{1,2} de \w+),?\s/.test(ln));

    out.push({
      marketplace: "olx",
      externalId: m[1],
      title: (r.title || "").trim(),
      price,
      currency: "BRL",
      url: r.href.split("?")[0],
      searchId: cfg.id,
      location: di > 0 ? lines[di - 1] : null,
      imageUrl: r.img || null,
    });
    if (out.length >= cfg.maxResults) break;
  }
  return out;
}
