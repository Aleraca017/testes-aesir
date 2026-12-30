export const DEFAULT_CARGO_NIVEIS = [
  { id: "ceo", nome: "CEO" },
  { id: "diretor", nome: "Diretor" },
  { id: "gerente", nome: "Gerente" },
  { id: "coordenador", nome: "Coordenador" },
  { id: "supervisor", nome: "Supervisor" },
  { id: "analista", nome: "Analista" },
  { id: "assistente", nome: "Assistente" },
  { id: "jovem_aprendiz", nome: "Jovem Aprendiz" },
];

const BUILTIN_CARGO_KEYWORDS = {
  ceo: [
    "ceo",
    "seo",
    "chief executive",
    "presidente",
    "presidencia",
    "socio diretor",
    "socio-diretor",
    "fundador",
    "fundadora",
  ],
  diretor: ["diretor", "diretora", "dir executivo", "dir."],
  gerente: ["gerente", "head", "manager"],
  coordenador: ["coordenador", "coordenadora", "coord", "cord"],
  supervisor: ["supervisor", "supervisora", "lider", "encarregado", "encarregada"],
  analista: [
    "analista",
    "especialista",
    "consultor",
    "consultora",
    "desenvolvedor",
    "desenvolvedora",
    "programador",
    "programadora",
    "engenheiro",
    "engenheira",
    "investigador",
    "investigadora",
    "sindicante",
    "dev",
  ],
  assistente: [
    "assistente",
    "auxiliar",
    "tecnico",
    "tecnica",
    "operador",
    "operadora",
    "atendente",
  ],
  jovem_aprendiz: [
    "jovem aprendiz",
    "aprendiz",
    "estagiario",
    "estagiaria",
    "trainee",
  ],
};

export function normalizeHierarchyText(value) {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[._/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugifyNivelId(nome, existingIds = new Set()) {
  const base = normalizeHierarchyText(nome)
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, "_")
    .replace(/^_+|_+$/g, "");
  const root = base || "nivel";
  if (!existingIds.has(root)) return root;
  let idx = 2;
  while (existingIds.has(`${root}_${idx}`)) {
    idx += 1;
  }
  return `${root}_${idx}`;
}

export function createDefaultNiveis() {
  return DEFAULT_CARGO_NIVEIS.map((item, idx) => ({
    id: item.id,
    nome: item.nome,
    ordem: idx,
  }));
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesTokenStart(normalizedCargo, keyword) {
  if (!normalizedCargo || !keyword) return false;
  return (
    normalizedCargo === keyword ||
    normalizedCargo.startsWith(`${keyword} `)
  );
}

function matchesWholePhrase(normalizedCargo, keyword) {
  if (!normalizedCargo || !keyword) return false;
  const re = new RegExp(`(?:^|\\s)${escapeRegExp(keyword)}(?:\\s|$)`);
  return re.test(normalizedCargo);
}

function getKeywordsForNivel(nivel) {
  const normNome = normalizeHierarchyText(nivel?.nome || "");
  const id = typeof nivel?.id === "string" ? nivel.id : "";
  const keywords = [];

  if (normNome) {
    keywords.push(normNome);
  }

  // Match built-in keywords by exact level id or normalized level name
  if (BUILTIN_CARGO_KEYWORDS[id]) {
    keywords.push(...BUILTIN_CARGO_KEYWORDS[id]);
  }
  for (const [key, list] of Object.entries(BUILTIN_CARGO_KEYWORDS)) {
    if (
      normNome &&
      (normNome === key.replace(/_/g, " ") ||
        list.some((kw) => kw === normNome || matchesWholePhrase(normNome, kw)))
    ) {
      keywords.push(...list);
    }
  }

  // Deduplicate keeping longest phrases first
  return Array.from(new Set(keywords.filter(Boolean))).sort(
    (a, b) => b.length - a.length
  );
}

/**
 * Classifica um cargo textual para o ID do nível mais compatível dentro da lista
 * de níveis do organograma. Prioriza correspondência no início do título (ex.:
 * "Assistente de Diretoria" -> Assistente) antes de ocorrências secundárias.
 */
export function classifyCargoToNivelId(cargo, niveis = []) {
  const normalizedCargo = normalizeHierarchyText(cargo);
  if (!normalizedCargo || !Array.isArray(niveis) || niveis.length === 0) {
    return null;
  }

  const orderedNiveis = [...niveis].sort(
    (a, b) => (a.ordem ?? 0) - (b.ordem ?? 0)
  );
  const nivelKeywords = orderedNiveis.map((nivel) => ({
    id: nivel.id,
    keywords: getKeywordsForNivel(nivel),
  }));

  // 1. Prioridade: palavra/expressão no início do cargo (título principal)
  for (const entry of nivelKeywords) {
    if (entry.keywords.some((kw) => matchesTokenStart(normalizedCargo, kw))) {
      return entry.id;
    }
  }

  // 2. Fallback: palavra/expressão completa em qualquer posição do cargo
  for (const entry of nivelKeywords) {
    if (entry.keywords.some((kw) => matchesWholePhrase(normalizedCargo, kw))) {
      return entry.id;
    }
  }

  return null;
}

export function sanitizeNiveis(rawNiveis) {
  if (!Array.isArray(rawNiveis) || rawNiveis.length === 0) {
    return createDefaultNiveis();
  }

  const usedIds = new Set();
  const sanitized = [];

  for (const item of rawNiveis) {
    const nome = typeof item?.nome === "string" ? item.nome.trim() : "";
    if (!nome) continue;

    let id =
      typeof item?.id === "string"
        ? item.id
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, "_")
        : "";
    if (!id || usedIds.has(id)) {
      id = slugifyNivelId(nome, usedIds);
    }
    usedIds.add(id);

    sanitized.push({
      id,
      nome: nome.slice(0, 60),
      ordem: sanitized.length,
    });
  }

  return sanitized.length > 0 ? sanitized : createDefaultNiveis();
}

export function wouldCreateCycle(membros = [], memberUid, candidateSuperiorUid) {
  if (!memberUid || !candidateSuperiorUid) return false;
  if (memberUid === candidateSuperiorUid) return true;

  const parentMap = new Map();
  for (const m of membros) {
    if (m?.uid) {
      parentMap.set(m.uid, m.superiorUid || null);
    }
  }

  const visited = new Set([memberUid]);
  let current = candidateSuperiorUid;
  let guard = 0;

  while (current && guard < 500) {
    if (visited.has(current)) return true;
    visited.add(current);
    current = parentMap.get(current) || null;
    guard += 1;
  }

  return false;
}

export function getDescendantUids(membros = [], rootUid) {
  if (!rootUid) return new Set();
  const childrenMap = new Map();
  for (const m of membros) {
    if (!m?.uid || !m?.superiorUid) continue;
    const list = childrenMap.get(m.superiorUid) || [];
    list.push(m.uid);
    childrenMap.set(m.superiorUid, list);
  }

  const descendants = new Set();
  const queue = [...(childrenMap.get(rootUid) || [])];
  while (queue.length > 0) {
    const current = queue.shift();
    if (descendants.has(current)) continue;
    descendants.add(current);
    const children = childrenMap.get(current) || [];
    for (const child of children) {
      queue.push(child);
    }
  }
  return descendants;
}

export function sanitizeStringTagList(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const result = [];

  for (const item of rawList) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, 80);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

export function sanitizeAlterEgoFotoUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim().slice(0, 800);
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

export function sanitizeAlterEgo(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

  const nome =
    typeof raw.nome === "string" ? raw.nome.trim().slice(0, 80) : "";
  const cargo =
    typeof raw.cargo === "string" ? raw.cargo.trim().slice(0, 80) : "";
  const fotoUrl = sanitizeAlterEgoFotoUrl(raw.fotoUrl);
  const habilidade =
    typeof raw.habilidade === "string"
      ? raw.habilidade.trim().slice(0, 80)
      : "";

  let overall = null;
  if (raw.overall !== null && raw.overall !== undefined && raw.overall !== "") {
    const parsed = Number.parseInt(String(raw.overall).trim(), 10);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 99) {
      overall = parsed;
    }
  }

  const ativo = Boolean(raw.ativo);
  const hasContent = Boolean(
    nome || cargo || fotoUrl || habilidade || overall !== null
  );

  if (!ativo && !hasContent) return null;

  return {
    ativo,
    nome,
    cargo,
    fotoUrl,
    overall,
    habilidade,
  };
}

export function filterUensBySelectedDiretorias(
  uens = [],
  selectedDiretorias = [],
  uensCatalogo = null
) {
  const cleanUens = sanitizeStringTagList(uens);
  if (!Array.isArray(uensCatalogo)) {
    return cleanUens;
  }

  const selectedDirKeys = new Set(
    sanitizeStringTagList(selectedDiretorias).map((d) => d.toLowerCase())
  );
  if (selectedDirKeys.size === 0) return [];

  const catalogByLowerName = new Map();
  for (const item of uensCatalogo) {
    const nome = typeof item?.nome === "string" ? item.nome.trim() : "";
    const dirNome =
      typeof item?.diretoriaNome === "string" ? item.diretoriaNome.trim() : "";
    if (!nome) continue;
    const key = nome.toLowerCase();
    const list = catalogByLowerName.get(key) || [];
    list.push({ nome, dirKey: dirNome.toLowerCase() });
    catalogByLowerName.set(key, list);
  }

  return cleanUens.filter((uenNome) => {
    const entries = catalogByLowerName.get(uenNome.toLowerCase());
    if (!entries || entries.length === 0) return false;
    return entries.some(
      (entry) => entry.dirKey && selectedDirKeys.has(entry.dirKey)
    );
  });
}

export function sanitizeMembros(
  rawMembros,
  niveis = [],
  allowedUserUids = null,
  userProfilesMap = null,
  uensCatalogo = null
) {
  if (!Array.isArray(rawMembros)) return [];

  const validNivelIds = new Set(niveis.map((n) => n.id));
  const seenUids = new Set();
  const preliminary = [];

  for (const item of rawMembros) {
    const uid = typeof item?.uid === "string" ? item.uid.trim() : "";
    if (!uid || seenUids.has(uid)) continue;
    if (allowedUserUids && !allowedUserUids.has(uid)) continue;
    seenUids.add(uid);

    const rawNivelId =
      typeof item?.nivelId === "string" && item.nivelId.trim()
        ? item.nivelId.trim()
        : null;
    const nivelId =
      rawNivelId && validNivelIds.has(rawNivelId) ? rawNivelId : null;

    const superiorUid =
      typeof item?.superiorUid === "string" && item.superiorUid.trim()
        ? item.superiorUid.trim()
        : null;

    const ordem =
      typeof item?.ordem === "number" && Number.isFinite(item.ordem)
        ? Math.max(0, Math.trunc(item.ordem))
        : preliminary.length;

    const profile = userProfilesMap?.get(uid) || null;
    const diretorias = Array.isArray(item?.diretorias)
      ? sanitizeStringTagList(item.diretorias)
      : profile?.diretoriaNome
      ? sanitizeStringTagList([profile.diretoriaNome])
      : [];
    const rawUens = Array.isArray(item?.uens)
      ? sanitizeStringTagList(item.uens)
      : profile?.uenNome
      ? sanitizeStringTagList([profile.uenNome])
      : [];
    const uens = filterUensBySelectedDiretorias(
      rawUens,
      diretorias,
      uensCatalogo
    );
    const alterEgo = sanitizeAlterEgo(item?.alterEgo);

    preliminary.push({
      uid,
      nivelId,
      ordem,
      superiorUid,
      diretorias,
      uens,
      alterEgo,
    });
  }

  const presentUids = new Set(preliminary.map((m) => m.uid));
  const safeMembers = preliminary.map((m) => ({
    ...m,
    superiorUid:
      m.superiorUid && m.superiorUid !== m.uid && presentUids.has(m.superiorUid)
        ? m.superiorUid
        : null,
  }));

  // Break any cycle deterministically
  const resolved = [];
  for (const m of safeMembers) {
    const candidate = { ...m };
    if (
      candidate.superiorUid &&
      wouldCreateCycle(
        [...resolved, { ...candidate, superiorUid: null }],
        candidate.uid,
        candidate.superiorUid
      )
    ) {
      candidate.superiorUid = null;
    }
    resolved.push(candidate);
  }

  // Re-index ordem cleanly per nivelId
  const counters = new Map();
  const sorted = [...resolved].sort((a, b) => a.ordem - b.ordem);
  return sorted.map((m) => {
    const key = m.nivelId || "__sem_nivel__";
    const idx = counters.get(key) || 0;
    counters.set(key, idx + 1);
    return {
      uid: m.uid,
      nivelId: m.nivelId,
      ordem: idx,
      superiorUid: m.superiorUid,
      diretorias: m.diretorias,
      uens: m.uens,
      alterEgo: m.alterEgo || null,
    };
  });
}

export function organogramaContainsMember(organograma, uid) {
  const targetUid = typeof uid === "string" ? uid.trim() : "";
  if (!targetUid || !organograma || typeof organograma !== "object") {
    return false;
  }

  const membros = Array.isArray(organograma.membros)
    ? organograma.membros
    : Array.isArray(organograma.rawMembros)
    ? organograma.rawMembros
    : [];

  return membros.some(
    (m) => typeof m?.uid === "string" && m.uid.trim() === targetUid
  );
}

export function filterOrganogramasByMemberUid(organogramas = [], uid) {
  const targetUid = typeof uid === "string" ? uid.trim() : "";
  if (!targetUid || !Array.isArray(organogramas)) return [];
  return organogramas.filter((org) => organogramaContainsMember(org, targetUid));
}

export function getUserInitials(name) {
  if (!name || typeof name !== "string") return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
