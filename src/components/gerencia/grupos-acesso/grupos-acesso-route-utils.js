import { BrainCircuit, Radio, Layers } from "lucide-react";
import { SIDEBAR_MENU } from "@/constants/sidebar-menu";
import {
  DIRETORIA_ESCOPO,
  getRouteDiretoriaEscopo,
  canAccessDiretoriaEscopo,
} from "@/lib/diretorias-permissoes";

export function normalizeSearchText(value) {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function collectSubtreeIds(node) {
  if (!node) return [];
  const ids = node.id ? [node.id] : [];
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      ids.push(...collectSubtreeIds(child));
    }
  }
  return ids;
}

export function collectDescendantIds(node) {
  if (!node || !Array.isArray(node.children)) return [];
  return node.children.flatMap((child) => collectSubtreeIds(child));
}

export function collectAllMenuIds(items = []) {
  return items.flatMap((item) => collectSubtreeIds(item));
}

export function collectLeafIds(node) {
  if (!node) return [];
  if (Array.isArray(node.children) && node.children.length > 0) {
    return node.children.flatMap((child) => collectLeafIds(child));
  }
  return node.id ? [node.id] : [];
}

export function collectAllLeafIds(items = []) {
  return items.flatMap((item) => collectLeafIds(item));
}

export function collectBranchIds(items = []) {
  const ids = [];
  for (const item of items) {
    if (Array.isArray(item?.children) && item.children.length > 0) {
      if (item.id) ids.push(item.id);
      ids.push(...collectBranchIds(item.children));
    }
  }
  return ids;
}

export function buildMenuNodeIndex(items = [], map = new Map()) {
  for (const item of items) {
    if (item?.id) {
      map.set(item.id, item);
    }
    if (Array.isArray(item?.children) && item.children.length > 0) {
      buildMenuNodeIndex(item.children, map);
    }
  }
  return map;
}

export const FULL_MENU_NODE_BY_ID = buildMenuNodeIndex(SIDEBAR_MENU);

export function buildRouteAncestorsMap(
  items = [],
  ancestors = [],
  map = new Map()
) {
  for (const item of items) {
    if (item?.id) {
      map.set(item.id, ancestors);
    }
    if (Array.isArray(item?.children) && item.children.length > 0) {
      buildRouteAncestorsMap(
        item.children,
        item?.id ? [...ancestors, item.id] : ancestors,
        map
      );
    }
  }
  return map;
}

export const ROUTE_ANCESTORS_BY_ID = buildRouteAncestorsMap(SIDEBAR_MENU);

function filterDescendantByEscopo(node, targetEscopo) {
  if (!node?.id) return null;
  if (getRouteDiretoriaEscopo(node.id) !== targetEscopo) return null;
  if (!Array.isArray(node.children) || node.children.length === 0) {
    return node;
  }
  const children = node.children
    .map((child) => filterDescendantByEscopo(child, targetEscopo))
    .filter(Boolean);
  return children.length > 0 ? { ...node, children } : null;
}

export function extractMenuNodesForEscopo(
  items = [],
  targetEscopo,
  ancestors = []
) {
  const result = [];
  for (const item of items) {
    if (!item?.id) continue;
    const itemEscopo = getRouteDiretoriaEscopo(item.id);
    const hasChildren =
      Array.isArray(item.children) && item.children.length > 0;

    if (!hasChildren) {
      if (itemEscopo === targetEscopo) {
        result.push({ ...item, _ancestors: ancestors });
      }
      continue;
    }

    if (itemEscopo === targetEscopo) {
      const matchingChildren = item.children
        .map((child) => filterDescendantByEscopo(child, targetEscopo))
        .filter(Boolean);
      if (matchingChildren.length > 0) {
        result.push({
          ...item,
          children: matchingChildren,
          _ancestors: ancestors,
        });
      }
    } else {
      const extracted = extractMenuNodesForEscopo(
        item.children,
        targetEscopo,
        [...ancestors, item]
      );
      result.push(...extracted);
    }
  }
  return result;
}

export function getDiretoriaVisualConfig(escopo) {
  if (escopo === DIRETORIA_ESCOPO.DIPS) {
    return {
      icon: BrainCircuit,
      badgeClass:
        "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
      headerBgClass:
        "border-sky-500/20 bg-sky-50/70 dark:border-sky-500/20 dark:bg-sky-950/20",
      iconClass: "text-sky-600 dark:text-sky-400",
    };
  }
  if (escopo === DIRETORIA_ESCOPO.DOP) {
    return {
      icon: Radio,
      badgeClass:
        "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      headerBgClass:
        "border-amber-500/20 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-950/20",
      iconClass: "text-amber-600 dark:text-amber-400",
    };
  }
  return {
    icon: Layers,
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    headerBgClass:
      "border-violet-500/20 bg-violet-50/70 dark:border-violet-500/20 dark:bg-violet-950/20",
    iconClass: "text-violet-600 dark:text-violet-400",
  };
}

function nodeMatchesSearch(node, normalizedTerm) {
  if (!normalizedTerm) return true;
  return (
    normalizeSearchText(node?.label).includes(normalizedTerm) ||
    normalizeSearchText(node?.href).includes(normalizedTerm) ||
    normalizeSearchText(node?.id).includes(normalizedTerm)
  );
}

export function filterMenuNode(
  node,
  { normalizedTerm = "", onlySelected = false, selectedSet = new Set() } = {}
) {
  if (!node?.id) return null;

  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const selfMatches = nodeMatchesSearch(node, normalizedTerm);

  if (!hasChildren) {
    const passesSearch = selfMatches;
    const passesSelected = !onlySelected || selectedSet.has(node.id);
    return passesSearch && passesSelected ? node : null;
  }

  if (normalizedTerm && selfMatches && !onlySelected) {
    return node;
  }

  const filteredChildren = node.children
    .map((child) =>
      filterMenuNode(child, { normalizedTerm, onlySelected, selectedSet })
    )
    .filter(Boolean);

  if (filteredChildren.length === 0) return null;
  return { ...node, children: filteredChildren };
}

function collectVisibleLeaves(node, dirAccess, result = []) {
  if (!node?.id) return result;
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  if (!hasChildren) {
    if (canAccessDiretoriaEscopo(getRouteDiretoriaEscopo(node.id), dirAccess)) {
      result.push(node);
    }
    return result;
  }
  for (const child of node.children) {
    collectVisibleLeaves(child, dirAccess, result);
  }
  return result;
}

export function summarizeGroupRoutesByModule(
  permissoes = [],
  menuVisivelParaTipo = [],
  dirAccess
) {
  if (!dirAccess?.hasAny) {
    return { totalVisibleLeaves: 0, modules: [] };
  }

  const selectedSet = new Set(Array.isArray(permissoes) ? permissoes : []);
  const modules = [];
  let totalVisibleLeaves = 0;

  for (const root of menuVisivelParaTipo) {
    const visibleLeaves = collectVisibleLeaves(root, dirAccess, []);
    if (visibleLeaves.length === 0) continue;

    const selectedLeaves = visibleLeaves.filter((leaf) =>
      selectedSet.has(leaf.id)
    );
    if (selectedLeaves.length === 0) continue;

    totalVisibleLeaves += selectedLeaves.length;
    modules.push({
      id: root.id,
      label: root.label,
      icon: root.icon || Layers,
      selectedCount: selectedLeaves.length,
      totalCount: visibleLeaves.length,
      selectedLabels: selectedLeaves.map((leaf) => leaf.label),
    });
  }

  return { totalVisibleLeaves, modules };
}
