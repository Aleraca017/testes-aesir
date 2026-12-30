export const ORG_ROOT_WIDTH = 340;
export const ORG_ROOT_HEIGHT = 96;

export const ORG_NODE_WIDTH = 232;
export const ORG_NODE_HEIGHT = 334;
export const ORG_X_GAP = 40;
export const ORG_SLOT_WIDTH = ORG_NODE_WIDTH + ORG_X_GAP;
export const ORG_Y_GAP = 80;
export const ORG_ROW_HEIGHT = ORG_NODE_HEIGHT + ORG_Y_GAP;

export const UEN_CARD_WIDTH = 212;
export const UEN_CARD_HEIGHT = 304;
export const UEN_CARD_GAP = 18;
export const UEN_BOX_GAP = 48;

const LEADER_KEYWORDS = [
  "ceo",
  "seo",
  "presidente",
  "presidencia",
  "socio",
  "fundador",
  "diretor",
  "diretora",
  "gerente",
  "head",
  "manager",
  "coordenador",
  "coordenadora",
  "coord",
  "cord",
  "supervisor",
  "supervisora",
  "lider",
  "encarregado",
];

const NON_LEADER_KEYWORDS = [
  "analista",
  "assistente",
  "auxiliar",
  "tecnico",
  "tecnica",
  "operador",
  "operadora",
  "atendente",
  "aprendiz",
  "estagiario",
  "estagiaria",
  "trainee",
  "especialista",
  "investigador",
  "sindicante",
];

function normalizeText(value) {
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

function isLeaderLevel(nivel, nivelIndex) {
  const normName = normalizeText(nivel?.nome || "");
  const normId = normalizeText(nivel?.id || "");
  const combined = `${normId} ${normName}`.trim();

  if (
    NON_LEADER_KEYWORDS.some(
      (kw) => combined.startsWith(kw) || combined.includes(` ${kw}`)
    )
  ) {
    return false;
  }

  if (
    LEADER_KEYWORDS.some(
      (kw) =>
        combined === kw ||
        combined.startsWith(`${kw} `) ||
        combined.includes(` ${kw}`)
    )
  ) {
    return true;
  }

  // Fallback pela posição hierárquica quando nível customizado está no topo
  return typeof nivelIndex === "number" && nivelIndex >= 0 && nivelIndex <= 4;
}

function getMemberDiretorias(m) {
  if (Array.isArray(m?.diretorias)) {
    return m.diretorias
      .map((d) => (typeof d === "string" ? d.trim() : ""))
      .filter(Boolean);
  }
  return [];
}

function getMemberUens(m) {
  if (Array.isArray(m?.uens)) {
    return m.uens
      .map((u) => (typeof u === "string" ? u.trim() : ""))
      .filter(Boolean);
  }
  return [];
}

function compareMembers(a, b, nivelRankMap) {
  const rankA =
    a.nivelId && nivelRankMap.has(a.nivelId)
      ? nivelRankMap.get(a.nivelId)
      : Number.MAX_SAFE_INTEGER;
  const rankB =
    b.nivelId && nivelRankMap.has(b.nivelId)
      ? nivelRankMap.get(b.nivelId)
      : Number.MAX_SAFE_INTEGER;

  if (rankA !== rankB) return rankA - rankB;

  const ordemA = typeof a.ordem === "number" ? a.ordem : 0;
  const ordemB = typeof b.ordem === "number" ? b.ordem : 0;
  if (ordemA !== ordemB) return ordemA - ordemB;

  return (a.nome || "").localeCompare(b.nome || "", "pt-BR");
}

function buildDirectChildrenMap(membros = []) {
  const memberByUid = new Map();
  const childrenMap = new Map();
  for (const m of membros) {
    if (m?.uid) memberByUid.set(m.uid, m);
  }
  for (const m of membros) {
    if (!m?.uid || !m.superiorUid || m.superiorUid === m.uid) continue;
    if (!memberByUid.has(m.superiorUid)) continue;
    const list = childrenMap.get(m.superiorUid) || [];
    list.push(m.uid);
    childrenMap.set(m.superiorUid, list);
  }
  return { memberByUid, childrenMap };
}

/**
 * Calcula todos os ancestrais (acima) e descendentes (abaixo) de um colaborador
 * para destaque da cadeia de comando no fluxograma fixo.
 */
export function getLineageSets(membros = [], selectedUid) {
  const ancestorUids = new Set();
  const descendantUids = new Set();
  const highlightedEdgeIds = new Set();

  if (!selectedUid || !Array.isArray(membros) || membros.length === 0) {
    return { ancestorUids, descendantUids, highlightedEdgeIds };
  }

  const { memberByUid, childrenMap } = buildDirectChildrenMap(membros);

  let curUid = selectedUid;
  const visitedUp = new Set([selectedUid]);
  let guard = 0;
  while (curUid && guard < 500) {
    const cur = memberByUid.get(curUid);
    const sup = cur?.superiorUid;
    if (!sup || !memberByUid.has(sup) || visitedUp.has(sup)) break;
    visitedUp.add(sup);
    ancestorUids.add(sup);
    highlightedEdgeIds.add(`edge-${sup}-${curUid}`);
    curUid = sup;
    guard += 1;
  }

  const queue = [selectedUid];
  const visitedDown = new Set([selectedUid]);
  while (queue.length > 0) {
    const parentUid = queue.shift();
    for (const childUid of childrenMap.get(parentUid) || []) {
      if (visitedDown.has(childUid)) continue;
      visitedDown.add(childUid);
      descendantUids.add(childUid);
      highlightedEdgeIds.add(`edge-${parentUid}-${childUid}`);
      queue.push(childUid);
    }
  }

  return { ancestorUids, descendantUids, highlightedEdgeIds };
}

/**
 * Monta o fluxograma fixo no padrão:
 * 1. Nó Raiz no topo (Nome do Time / Organograma + contagem de conexões)
 * 2. Lideranças organizadas em níveis hierárquicos conectados por arestas
 * 3. Caixas de Operação agrupadas por UEN na base, conectadas aos líderes da UEN (ou ao nó raiz)
 */
export function buildOrganogramaGraph(
  organograma,
  { currentUserUid = null, selectedUid = null, isShowTime = false } = {}
) {
  if (!organograma) {
    return { nodes: [], edges: [], memberNodeIdMap: {} };
  }

  const niveis = Array.isArray(organograma.niveis)
    ? [...organograma.niveis].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
    : [];
  const membros = Array.isArray(organograma.membros) ? organograma.membros : [];

  if (membros.length === 0) {
    return { nodes: [], edges: [], memberNodeIdMap: {} };
  }

  const nivelRankMap = new Map();
  const nivelInfoMap = new Map();
  niveis.forEach((n, idx) => {
    nivelRankMap.set(n.id, idx);
    nivelInfoMap.set(n.id, {
      id: n.id,
      nome: n.nome,
      rank: idx,
      isLeaderNivel: isLeaderLevel(n, idx),
    });
  });

  const { memberByUid, childrenMap } = buildDirectChildrenMap(membros);

  const { ancestorUids, descendantUids } = getLineageSets(membros, selectedUid);
  const hasSelection = Boolean(selectedUid && memberByUid.has(selectedUid));

  // Separa líderes (níveis de gestão ou quem possui subordinados diretos) de equipe operacional
  const leaders = [];
  const operational = [];

  for (const m of membros) {
    if (!m?.uid) continue;
    const nivelInfo = m.nivelId ? nivelInfoMap.get(m.nivelId) : null;
    const hasSubordinates = (childrenMap.get(m.uid) || []).length > 0;
    const isLeader = Boolean(nivelInfo?.isLeaderNivel || hasSubordinates);
    if (isLeader) {
      leaders.push(m);
    } else {
      operational.push(m);
    }
  }

  const leaderSet = new Set(leaders.map((l) => l.uid));

  // Agrupa líderes por nível hierárquico populado
  const populatedLeaderNivelIds = new Set();
  for (const l of leaders) {
    const key =
      l.nivelId && nivelRankMap.has(l.nivelId) ? l.nivelId : "__sem_nivel__";
    populatedLeaderNivelIds.add(key);
  }

  const leaderLanes = [];
  for (let i = 0; i < niveis.length; i += 1) {
    if (populatedLeaderNivelIds.has(niveis[i].id)) {
      leaderLanes.push(niveis[i].id);
    }
  }
  if (populatedLeaderNivelIds.has("__sem_nivel__")) {
    leaderLanes.push("__sem_nivel__");
  }

  const leaderRowIndexMap = new Map();
  leaderLanes.forEach((key, idx) => leaderRowIndexMap.set(key, idx));

  const getLeaderRowIndex = (l) => {
    const key =
      l.nivelId && nivelRankMap.has(l.nivelId) ? l.nivelId : "__sem_nivel__";
    return leaderRowIndexMap.get(key) ?? 0;
  };

  // Constrói árvore entre líderes para posicionamento horizontal equilibrado
  const leaderTreeChildren = new Map();
  const leaderTreeParent = new Map();

  for (const l of leaders) {
    if (l.superiorUid && leaderSet.has(l.superiorUid) && l.superiorUid !== l.uid) {
      const list = leaderTreeChildren.get(l.superiorUid) || [];
      list.push(l.uid);
      leaderTreeChildren.set(l.superiorUid, list);
      leaderTreeParent.set(l.uid, l.superiorUid);
    }
  }

  const leadersByRow = new Map();
  for (const l of leaders) {
    const r = getLeaderRowIndex(l);
    const list = leadersByRow.get(r) || [];
    list.push(l);
    leadersByRow.set(r, list);
  }
  for (const [r, list] of leadersByRow.entries()) {
    list.sort((a, b) => compareMembers(a, b, nivelRankMap));
    leadersByRow.set(r, list);
  }

  // Para posicionamento em árvore: se um nível acima tiver 1 líder único,
  // ajuda a centralizar os líderes abaixo sem superior definido
  for (let r = 1; r < leaderLanes.length; r += 1) {
    const prevRow = leadersByRow.get(r - 1) || [];
    const curRow = leadersByRow.get(r) || [];
    if (prevRow.length === 1) {
      for (const l of curRow) {
        if (!leaderTreeParent.has(l.uid)) {
          const pUid = prevRow[0].uid;
          const list = leaderTreeChildren.get(pUid) || [];
          list.push(l.uid);
          leaderTreeChildren.set(pUid, list);
          leaderTreeParent.set(l.uid, pUid);
        }
      }
    }
  }

  for (const [pUid, list] of leaderTreeChildren.entries()) {
    list.sort((aUid, bUid) =>
      compareMembers(memberByUid.get(aUid), memberByUid.get(bUid), nivelRankMap)
    );
    leaderTreeChildren.set(pUid, list);
  }

  const leaderRoots = leaders
    .filter((l) => !leaderTreeParent.has(l.uid))
    .sort((a, b) => compareMembers(a, b, nivelRankMap));

  const spanMap = new Map();
  const calcSpan = (uid, active = new Set()) => {
    if (spanMap.has(uid)) return spanMap.get(uid);
    if (active.has(uid)) return 1;
    active.add(uid);

    const children = (leaderTreeChildren.get(uid) || []).filter(
      (c) => !active.has(c)
    );
    if (children.length === 0) {
      spanMap.set(uid, 1);
      active.delete(uid);
      return 1;
    }

    let sum = 0;
    for (const c of children) sum += calcSpan(c, active);
    const span = Math.max(1, sum);
    spanMap.set(uid, span);
    active.delete(uid);
    return span;
  };
  for (const r of leaderRoots) calcSpan(r.uid);

  const idealLeaderX = new Map();
  const placedLeaders = new Set();
  const placeLeaderSubtree = (uid, startSlot) => {
    if (placedLeaders.has(uid)) return;
    placedLeaders.add(uid);

    const span = spanMap.get(uid) || 1;
    const children = (leaderTreeChildren.get(uid) || []).filter(
      (c) => !placedLeaders.has(c)
    );

    if (children.length === 0) {
      idealLeaderX.set(
        uid,
        (startSlot + span / 2) * ORG_SLOT_WIDTH - ORG_NODE_WIDTH / 2
      );
      return;
    }

    let cursor = startSlot;
    for (const cUid of children) {
      const cSpan = spanMap.get(cUid) || 1;
      placeLeaderSubtree(cUid, cursor);
      cursor += cSpan;
    }

    const first = idealLeaderX.get(children[0]);
    const last = idealLeaderX.get(children[children.length - 1]);
    if (typeof first === "number" && typeof last === "number") {
      idealLeaderX.set(uid, (first + last) / 2);
    } else {
      idealLeaderX.set(
        uid,
        (startSlot + span / 2) * ORG_SLOT_WIDTH - ORG_NODE_WIDTH / 2
      );
    }
  };

  let rootCursor = 0;
  for (const r of leaderRoots) {
    const rSpan = spanMap.get(r.uid) || 1;
    placeLeaderSubtree(r.uid, rootCursor);
    rootCursor += rSpan;
  }

  const finalLeaderX = new Map();
  for (const [, rowLeaders] of leadersByRow.entries()) {
    const sorted = [...rowLeaders].sort((a, b) => {
      const xa = idealLeaderX.get(a.uid) ?? 0;
      const xb = idealLeaderX.get(b.uid) ?? 0;
      if (Math.abs(xa - xb) > 1) return xa - xb;
      return compareMembers(a, b, nivelRankMap);
    });

    let minAllowedX = -Infinity;
    for (const l of sorted) {
      const desired = idealLeaderX.get(l.uid) ?? 0;
      const x = Math.max(desired, minAllowedX);
      finalLeaderX.set(l.uid, x);
      minAllowedX = x + ORG_SLOT_WIDTH;
    }
  }

  if (finalLeaderX.size > 0) {
    let minLX = Infinity;
    let maxLX = -Infinity;
    for (const x of finalLeaderX.values()) {
      if (x < minLX) minLX = x;
      if (x + ORG_NODE_WIDTH > maxLX) maxLX = x + ORG_NODE_WIDTH;
    }
    const offset = (minLX + maxLX) / 2;
    for (const [uid, x] of finalLeaderX.entries()) {
      finalLeaderX.set(uid, Math.round(x - offset));
    }
  }

  // Agrupa equipe operacional em caixas de UEN (um colaborador pode estar em mais de uma UEN)
  const uenGroupsMap = new Map();
  for (const m of operational) {
    const memberUens = getMemberUens(m);
    const targets = memberUens.length > 0 ? memberUens : ["__sem_uen__"];
    for (const uenLabel of targets) {
      const list = uenGroupsMap.get(uenLabel) || [];
      if (!list.some((existing) => existing.uid === m.uid)) {
        list.push(m);
      }
      uenGroupsMap.set(uenLabel, list);
    }
  }

  const uenEntries = Array.from(uenGroupsMap.entries()).sort(([a], [b]) => {
    if (a === "__sem_uen__") return 1;
    if (b === "__sem_uen__") return -1;
    return a.localeCompare(b, "pt-BR");
  });

  const nodes = [];
  const edges = [];
  const memberNodeIdMap = {};

  const ROOT_ID = "org-root-node";
  const ROOT_Y = 0;
  const FIRST_LEADER_Y = ORG_ROOT_HEIGHT + 92;

  // 1) Nó Raiz fixo no topo
  nodes.push({
    id: ROOT_ID,
    type: "orgRoot",
    position: { x: Math.round(-ORG_ROOT_WIDTH / 2), y: ROOT_Y },
    draggable: false,
    selectable: false,
    zIndex: 20,
    data: {
      nome: organograma.nome || "Meu Time",
      diretoriaNome: organograma.diretoriaNome || null,
      totalMembros: membros.length,
      totalNiveis: niveis.length,
      isDimmed: hasSelection,
    },
    style: {
      width: ORG_ROOT_WIDTH,
      height: ORG_ROOT_HEIGHT,
    },
  });

  // 2) Nós de Liderança por nível hierárquico
  for (const l of leaders) {
    const rowIdx = getLeaderRowIndex(l);
    const nivelInfo = l.nivelId ? nivelInfoMap.get(l.nivelId) : null;
    const totalDirectSubordinates = (childrenMap.get(l.uid) || []).length;

    const isSelected = selectedUid === l.uid;
    const isAncestor = ancestorUids.has(l.uid);
    const isDescendant = descendantUids.has(l.uid);
    const isHighlighted = isSelected || isAncestor || isDescendant;
    const isDimmed = hasSelection && !isHighlighted;

    memberNodeIdMap[l.uid] = l.uid;

    const leaderDirs = getMemberDiretorias(l);
    const leaderUens = getMemberUens(l);

    nodes.push({
      id: l.uid,
      type: "orgUser",
      position: {
        x: finalLeaderX.get(l.uid) ?? Math.round(-ORG_NODE_WIDTH / 2),
        y: FIRST_LEADER_Y + rowIdx * ORG_ROW_HEIGHT,
      },
      draggable: false,
      zIndex: 20,
      data: {
        uid: l.uid,
        nome: l.nome || "Colaborador",
        email: l.email || "",
        cargo: l.cargo || "",
        avatarUrl: l.avatarUrl || "",
        diretoriaNome: leaderDirs[0] || null,
        uenNome: leaderUens[0] || null,
        diretorias: leaderDirs,
        uens: leaderUens,
        alterEgo: l.alterEgo || null,
        isShowTime: Boolean(isShowTime),
        nivelId: l.nivelId || null,
        nivelNome: nivelInfo?.nome || "Liderança",
        nivelRank: nivelInfo ? nivelInfo.rank + 1 : null,
        subordinadosCount: totalDirectSubordinates,
        isCurrentUser: Boolean(currentUserUid && currentUserUid === l.uid),
        isSelected,
        isAncestor,
        isDescendant,
        isDimmed,
      },
      style: {
        width: ORG_NODE_WIDTH,
        height: ORG_NODE_HEIGHT,
      },
    });
  }

  // Arestas entre Raiz e Lideranças (e entre líderes)
  for (const l of leaders) {
    const hasExplicitLeaderParent =
      l.superiorUid && leaderSet.has(l.superiorUid) && l.superiorUid !== l.uid;

    const rowIdx = getLeaderRowIndex(l);
    const prevRow = rowIdx > 0 ? leadersByRow.get(rowIdx - 1) || [] : [];

    let sourceId = ROOT_ID;
    let kind = "root";

    if (hasExplicitLeaderParent) {
      sourceId = l.superiorUid;
      kind = "direct";
    } else if (rowIdx > 0 && prevRow.length === 1) {
      sourceId = prevRow[0].uid;
      kind = "hierarchy";
    }

    const edgeId =
      kind === "direct"
        ? `edge-${sourceId}-${l.uid}`
        : `edge-flow-${sourceId}-${l.uid}`;

    const isHighlighted =
      hasSelection &&
      kind === "direct" &&
      (selectedUid === l.uid ||
        selectedUid === sourceId ||
        ancestorUids.has(l.uid) ||
        descendantUids.has(l.uid)) &&
      (selectedUid === sourceId ||
        ancestorUids.has(sourceId) ||
        selectedUid === l.uid ||
        descendantUids.has(l.uid));

    edges.push({
      id: edgeId,
      source: sourceId,
      target: l.uid,
      type: "smoothstep",
      pathOptions: { borderRadius: 14 },
      animated: isHighlighted,
      zIndex: isHighlighted ? 2 : kind === "direct" ? 1 : 0,
      style: {
        strokeWidth: isHighlighted ? 2.4 : kind === "direct" ? 1.8 : 1.5,
        strokeDasharray: kind === "hierarchy" ? "5 4" : undefined,
        opacity: hasSelection && !isHighlighted ? 0.2 : 1,
      },
      data: {
        kind,
        isHighlighted,
      },
    });
  }

  // 3) Caixas de Operação agrupadas por UEN abaixo das lideranças
  if (uenEntries.length > 0) {
    const uenRowY =
      leaderLanes.length > 0
        ? FIRST_LEADER_Y + leaderLanes.length * ORG_ROW_HEIGHT + 16
        : FIRST_LEADER_Y;

    const uenLayouts = uenEntries.map(([uenKey, uenMembers]) => {
      const sortedMembers = [...uenMembers].sort((a, b) =>
        compareMembers(a, b, nivelRankMap)
      );
      const count = sortedMembers.length;
      const cols = count === 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4;
      const rows = Math.ceil(count / cols);
      const width = Math.max(
        300,
        cols * UEN_CARD_WIDTH + (cols - 1) * UEN_CARD_GAP + 48
      );
      const height =
        68 + rows * UEN_CARD_HEIGHT + Math.max(0, rows - 1) * UEN_CARD_GAP + 24;

      return {
        uenKey,
        isSemUen: uenKey === "__sem_uen__",
        title: uenKey === "__sem_uen__" ? "Sem UEN Definida" : uenKey,
        members: sortedMembers,
        cols,
        width,
        height,
      };
    });

    const totalUenWidth =
      uenLayouts.reduce((acc, item) => acc + item.width, 0) +
      Math.max(0, uenLayouts.length - 1) * UEN_BOX_GAP;

    let cursorX = Math.round(-totalUenWidth / 2);

    for (const box of uenLayouts) {
      const boxId = `uen-box-${box.uenKey}`;
      const enrichedMembers = box.members.map((m) => {
        if (!memberNodeIdMap[m.uid]) {
          memberNodeIdMap[m.uid] = boxId;
        }
        const nivelInfo = m.nivelId ? nivelInfoMap.get(m.nivelId) : null;
        const superior = m.superiorUid ? memberByUid.get(m.superiorUid) : null;
        const mDirs = getMemberDiretorias(m);
        const mUens = getMemberUens(m);

        const isSelected = selectedUid === m.uid;
        const isAncestor = ancestorUids.has(m.uid);
        const isDescendant = descendantUids.has(m.uid);
        const isHighlighted = isSelected || isAncestor || isDescendant;

        return {
          uid: m.uid,
          nome: m.nome || "Colaborador",
          cargo: m.cargo || "",
          avatarUrl: m.avatarUrl || "",
          diretoriaNome: mDirs[0] || null,
          uenNome: mUens[0] || null,
          diretorias: mDirs,
          uens: mUens,
          alterEgo: m.alterEgo || null,
          isShowTime: Boolean(isShowTime),
          nivelNome: nivelInfo?.nome || "Operação",
          nivelRank: nivelInfo ? nivelInfo.rank + 1 : null,
          superiorUid: superior ? superior.uid : null,
          superiorNome: superior ? superior.nome : null,
          isCurrentUser: Boolean(currentUserUid && currentUserUid === m.uid),
          isSelected,
          isAncestor,
          isDescendant,
          isDimmed: hasSelection && !isHighlighted,
        };
      });

      const boxHasHighlightedMember = enrichedMembers.some(
        (m) => m.isSelected || m.isAncestor || m.isDescendant
      );

      nodes.push({
        id: boxId,
        type: "orgUenBox",
        position: { x: cursorX, y: uenRowY },
        draggable: false,
        selectable: false,
        zIndex: 20,
        data: {
          title: box.title,
          isSemUen: box.isSemUen,
          cols: box.cols,
          members: enrichedMembers,
          hasSelection,
          isHighlighted: boxHasHighlightedMember,
          isShowTime: Boolean(isShowTime),
        },
        style: {
          width: box.width,
          height: box.height,
        },
      });

      // Conecta líderes responsáveis por esta UEN (por vínculo direto superiorUid ou mesma UEN)
      const directSuperiorLeaderIds = new Set();
      for (const m of box.members) {
        if (m.superiorUid && leaderSet.has(m.superiorUid)) {
          directSuperiorLeaderIds.add(m.superiorUid);
        }
      }

      const matchingUenLeaderIds = new Set();
      if (!box.isSemUen) {
        const targetUenLower = box.title.toLowerCase();
        for (const l of leaders) {
          const leaderUens = getMemberUens(l);
          if (leaderUens.some((u) => u.toLowerCase() === targetUenLower)) {
            matchingUenLeaderIds.add(l.uid);
          }
        }
      }

      const connectedLeaderIds = Array.from(
        new Set([...directSuperiorLeaderIds, ...matchingUenLeaderIds])
      );

      if (connectedLeaderIds.length > 0) {
        for (const lUid of connectedLeaderIds) {
          const isDirectLink = directSuperiorLeaderIds.has(lUid);
          const isEdgeHighlighted =
            hasSelection &&
            (selectedUid === lUid ||
              enrichedMembers.some(
                (m) =>
                  (m.isSelected || m.isDescendant) &&
                  (m.superiorUid === lUid || !isDirectLink)
              ));

          edges.push({
            id: `edge-uen-${lUid}-${boxId}`,
            source: lUid,
            target: boxId,
            type: "smoothstep",
            pathOptions: { borderRadius: 14 },
            animated: isEdgeHighlighted,
            zIndex: isEdgeHighlighted ? 2 : isDirectLink ? 1 : 0,
            style: {
              strokeWidth: isEdgeHighlighted ? 2.4 : isDirectLink ? 1.8 : 1.5,
              strokeDasharray: isDirectLink ? undefined : "5 4",
              opacity: hasSelection && !isEdgeHighlighted ? 0.2 : 1,
            },
            data: {
              kind: isDirectLink ? "direct" : "hierarchy",
              isHighlighted: isEdgeHighlighted,
            },
          });
        }
      } else {
        edges.push({
          id: `edge-root-${boxId}`,
          source: ROOT_ID,
          target: boxId,
          type: "smoothstep",
          pathOptions: { borderRadius: 14 },
          animated: boxHasHighlightedMember,
          zIndex: boxHasHighlightedMember ? 2 : 0,
          style: {
            strokeWidth: boxHasHighlightedMember ? 2.2 : 1.5,
            opacity: hasSelection && !boxHasHighlightedMember ? 0.2 : 1,
          },
          data: {
            kind: "root",
            isHighlighted: boxHasHighlightedMember,
          },
        });
      }

      cursorX += box.width + UEN_BOX_GAP;
    }
  }

  return { nodes, edges, memberNodeIdMap };
}
