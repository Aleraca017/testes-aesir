import { inRange, parsePrice } from "../models.js";

export const name = "facebook";

const BADGE = /anunciado|frete|just listed|em estoque|promovido|patrocinado|acabou de chegar/i;

export function buildUrl(cfg) {
  const params = new URLSearchParams({
    query: cfg.query,
    sortBy: "creation_time_descend",
    exact: "false",
  });
  if (cfg.minPrice !== null) params.set("minPrice", String(Math.trunc(cfg.minPrice)));
  if (cfg.maxPrice !== null) params.set("maxPrice", String(Math.trunc(cfg.maxPrice)));
  return `https://www.facebook.com/marketplace/${cfg.location}/search?${params}`;
}

function extractLinks() {
  return [...document.querySelectorAll('a[href*="/marketplace/item/"]')].map((a) => {
    const img = a.querySelector("img");
    return {
      href: a.getAttribute("href"),
      label: a.getAttribute("aria-label"),
      text: a.innerText,
      img: img && img.src,
    };
  });
}

/** Facebook Marketplace deslogado (resultados limitados). */
export async function search(cfg, context) {
  const page = await context.newPage();
  const seen = new Map();
  try {
    await page.goto(buildUrl(cfg), { waitUntil: "domcontentloaded", timeout: 45000 });
    try {
      await page.waitForSelector('a[href*="/marketplace/item/"]', { timeout: 15000 });
    } catch {
      console.warn(`[facebook] nenhum item para "${cfg.query}" (login wall?)`);
      return [];
    }
    for (let i = 0; i < 6; i++) {
      for (const r of await page.evaluate(extractLinks)) {
        const m = (r.href || "").match(/\/marketplace\/item\/(\d+)/);
        if (m && !seen.has(m[1])) seen.set(m[1], r);
      }
      if (seen.size >= cfg.maxResults) break;
      await page.mouse.wheel(0, 2500);
      await page.waitForTimeout(1200);
    }
  } finally {
    await page.close();
  }

  const out = [];
  for (const [itemId, r] of seen) {
    const label = r.label || "";
    const parts = label.split(",").map((s) => s.trim());
    const lines = (r.text || "").split("\n").map((s) => s.trim()).filter(Boolean);
    const price =
      parsePrice(label) ?? parsePrice(lines.find((ln) => ln.includes("R$")));

    // innerText do card: [selo?, preço, título, local]. Títulos podem ter vírgula,
    // então o texto visível é mais confiável que o aria-label.
    let title = null;
    let location = null;
    const pi = lines.findIndex((ln) => ln.includes("R$") || ln.toLowerCase() === "grátis");
    if (pi >= 0) {
      const rest = lines.slice(pi + 1).filter((ln) => !BADGE.test(ln));
      title = rest[0] || null;
      location = rest[1] || null;
    }
    if (!title && label) {
      title = parts[0].replace(BADGE, "").replace(/^[ ,]+|[ ,]+$/g, "") || parts[1] || null;
    }
    if (!title || !inRange(cfg, price)) continue;

    out.push({
      marketplace: "facebook",
      externalId: itemId,
      title,
      price,
      currency: "BRL",
      url: `https://www.facebook.com/marketplace/item/${itemId}/`,
      searchId: cfg.id,
      location,
      imageUrl: r.img || null,
    });
    if (out.length >= cfg.maxResults) break;
  }
  return out;
}
