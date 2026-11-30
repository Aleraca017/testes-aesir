const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export function toDateKeyLocal(ms) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function buildDailyBuckets(startMs, endMs) {
  if (!startMs || !endMs) return [];
  const startDate = new Date(startMs);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(endMs);
  endDate.setHours(0, 0, 0, 0);

  const buckets = [];
  let cursor = startDate.getTime();
  const limit = Math.min(
    endDate.getTime(),
    startDate.getTime() + 180 * DAY_MS
  );

  while (cursor <= limit) {
    const d = new Date(cursor);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    buckets.push({
      key: toDateKeyLocal(cursor),
      label: `${dd}/${mm}`,
      fullLabel: `${dd}/${mm}/${yyyy}`,
    });
    cursor += DAY_MS;
  }

  return buckets;
}

export function buildHourlyBuckets24h(anchorEndMs) {
  const end = anchorEndMs || Date.now();
  const endHour = new Date(end);
  endHour.setMinutes(0, 0, 0);

  const buckets = [];
  for (let i = 23; i >= 0; i -= 1) {
    const slotStart = endHour.getTime() - i * HOUR_MS;
    const d = new Date(slotStart);
    const hh = String(d.getHours()).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    buckets.push({
      key: `${toDateKeyLocal(slotStart)}-${hh}`,
      startMs: slotStart,
      endMs: slotStart + HOUR_MS - 1,
      label: `${hh}h`,
      fullLabel: `${dd}/${mm} às ${hh}:00`,
    });
  }
  return buckets;
}

export function doesItemMatchTerm(item, rawTerm) {
  if (!item || typeof rawTerm !== "string") return false;
  const termLower = rawTerm.trim().toLocaleLowerCase("pt-BR");
  if (!termLower) return false;
  const cleanTerm = termLower.replace(/^[#@]+/, "");

  if (
    Array.isArray(item.matchedTerms) &&
    item.matchedTerms.some(
      (t) =>
        t.toLocaleLowerCase("pt-BR") === termLower ||
        t.replace(/^[#@]+/, "").toLocaleLowerCase("pt-BR") === cleanTerm
    )
  ) {
    return true;
  }

  if (
    Array.isArray(item.palavrasChave) &&
    item.palavrasChave.some(
      (k) => k.toLocaleLowerCase("pt-BR") === cleanTerm
    )
  ) {
    return true;
  }

  if (
    Array.isArray(item.marcas) &&
    item.marcas.some((m) => m.toLocaleLowerCase("pt-BR") === cleanTerm)
  ) {
    return true;
  }

  if (
    Array.isArray(item.hashtags) &&
    item.hashtags.some(
      (h) => h.replace(/^#+/, "").toLocaleLowerCase("pt-BR") === cleanTerm
    )
  ) {
    return true;
  }

  if (
    Array.isArray(item.perfis) &&
    item.perfis.some(
      (p) => p.replace(/^@+/, "").toLocaleLowerCase("pt-BR") === cleanTerm
    )
  ) {
    return true;
  }

  if (
    typeof item.pesquisa === "string" &&
    item.pesquisa.toLocaleLowerCase("pt-BR").includes(cleanTerm)
  ) {
    return true;
  }

  if (
    Array.isArray(item.pesquisas) &&
    item.pesquisas.some((p) =>
      String(p || "").toLocaleLowerCase("pt-BR").includes(cleanTerm)
    )
  ) {
    return true;
  }

  if (
    typeof item.titulo === "string" &&
    item.titulo.toLocaleLowerCase("pt-BR").includes(cleanTerm)
  ) {
    return true;
  }

  return false;
}

export function extractTopKeywordsFromItems(items, configuredKeywords = [], limit = 5) {
  const counts = new Map();

  for (const cfgKw of configuredKeywords) {
    const clean = String(cfgKw || "").trim();
    if (!clean) continue;
    let c = 0;
    for (const item of items) {
      if (doesItemMatchTerm(item, clean)) c += 1;
    }
    if (c > 0) counts.set(clean, c);
  }

  if (counts.size < limit) {
    for (const item of items) {
      const pool = [
        ...(item.palavrasChave || []),
        ...(item.hashtags || []),
        ...(item.pesquisas || []),
        ...(item.pesquisa ? [item.pesquisa] : []),
      ];
      for (const kw of pool) {
        const key = String(kw || "").trim();
        if (!key) continue;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([kw]) => kw);
}
