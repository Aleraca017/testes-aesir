"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  Layers,
  Lock,
  Minus,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  collectAllLeafIds,
  collectBranchIds,
  collectLeafIds,
  filterMenuNode,
  getDiretoriaVisualConfig,
  normalizeSearchText,
} from "./grupos-acesso-route-utils";

function buildInitialExpandedSet(menuSectionsPorDiretoria, permissoes, isClienteScope) {
  const expanded = new Set();
  const selectedSet = new Set(Array.isArray(permissoes) ? permissoes : []);

  for (const section of menuSectionsPorDiretoria) {
    for (const item of section.items) {
      const hasChildren =
        Array.isArray(item.children) && item.children.length > 0;
      if (!hasChildren) continue;

      if (isClienteScope) {
        expanded.add(item.id);
      } else {
        const leafIds = collectLeafIds(item);
        const selectedLeaves = leafIds.filter((id) => selectedSet.has(id)).length;
        if (selectedLeaves > 0 && selectedLeaves < leafIds.length) {
          expanded.add(item.id);
        }
      }
    }
  }

  return expanded;
}

export function GrupoAcessoRoutesPicker({
  isClienteScope = false,
  dirAccess,
  menuSectionsPorDiretoria = [],
  permissoes = [],
  onToggleRota,
  onToggleBatch,
  onApplyCopiedRoutes,
  outrosGrupos = [],
  grupoPermDiretoriaFilter = "todas",
  onChangeDiretoriaFilter,
}) {
  const [routeSearch, setRouteSearch] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [expandedModules, setExpandedModules] = useState(() =>
    buildInitialExpandedSet(menuSectionsPorDiretoria, permissoes, isClienteScope)
  );

  const selectedSet = useMemo(() => new Set(permissoes), [permissoes]);
  const normalizedTerm = useMemo(
    () => normalizeSearchText(routeSearch),
    [routeSearch]
  );
  const forceExpand = Boolean(normalizedTerm) || onlySelected;

  const menuSectionsByDirFilter = useMemo(() => {
    if (grupoPermDiretoriaFilter === "todas") {
      return menuSectionsPorDiretoria;
    }
    return menuSectionsPorDiretoria.filter(
      (sec) => sec.escopo === grupoPermDiretoriaFilter
    );
  }, [menuSectionsPorDiretoria, grupoPermDiretoriaFilter]);

  const totalLeafIdsAll = useMemo(
    () =>
      menuSectionsPorDiretoria.flatMap((sec) => collectAllLeafIds(sec.items)),
    [menuSectionsPorDiretoria]
  );

  const selectedLeafCountAll = useMemo(
    () => totalLeafIdsAll.filter((id) => selectedSet.has(id)).length,
    [totalLeafIdsAll, selectedSet]
  );

  const filteredBatchIds = useMemo(
    () => menuSectionsByDirFilter.flatMap((sec) => sec.ids),
    [menuSectionsByDirFilter]
  );

  const allFilteredBatchSelected =
    filteredBatchIds.length > 0 &&
    filteredBatchIds.every((id) => selectedSet.has(id));

  const renderedSections = useMemo(() => {
    return menuSectionsByDirFilter
      .map((sec) => {
        const filteredItems = sec.items
          .map((item) =>
            filterMenuNode(item, {
              normalizedTerm,
              onlySelected,
              selectedSet,
            })
          )
          .filter(Boolean);

        return {
          ...sec,
          totalLeafIds: collectAllLeafIds(sec.items),
          filteredItems,
        };
      })
      .filter((sec) => (!forceExpand ? true : sec.filteredItems.length > 0));
  }, [
    menuSectionsByDirFilter,
    normalizedTerm,
    onlySelected,
    selectedSet,
    forceExpand,
  ]);

  const allBranchIdsInView = useMemo(
    () =>
      menuSectionsByDirFilter.flatMap((sec) => collectBranchIds(sec.items)),
    [menuSectionsByDirFilter]
  );

  const allExpandedInView =
    allBranchIdsInView.length > 0 &&
    allBranchIdsInView.every((id) => expandedModules.has(id));

  const copyGroupOptions = useMemo(() => {
    return outrosGrupos.map((g) => ({
      value: g.id,
      label: g.nome,
      description: g.diretoriaNome
        ? `${g.diretoriaNome} • ${(g.permissoes || []).length} ID(s)`
        : `${(g.permissoes || []).length} permissão(ões)`,
    }));
  }, [outrosGrupos]);

  const toggleExpand = (id) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleExpandAll = () => {
    if (allExpandedInView) {
      setExpandedModules((prev) => {
        const next = new Set(prev);
        for (const id of allBranchIdsInView) next.delete(id);
        return next;
      });
    } else {
      setExpandedModules((prev) => {
        const next = new Set(prev);
        for (const id of allBranchIdsInView) next.add(id);
        return next;
      });
    }
  };

  const handleClearFilters = () => {
    setRouteSearch("");
    setOnlySelected(false);
    if (grupoPermDiretoriaFilter !== "todas") {
      onChangeDiretoriaFilter?.("todas");
    }
  };

  const renderLeafCard = (leaf, ancestors) => {
    const isChecked = selectedSet.has(leaf.id);
    const LeafIcon = leaf.icon || KeyRound;

    return (
      <button
        key={leaf.id}
        type="button"
        onClick={() => onToggleRota(leaf, ancestors)}
        className={cn(
          "group flex w-full items-center justify-between gap-2.5 rounded-lg border px-2.5 py-2 text-left text-xs transition-all cursor-pointer select-none",
          isChecked
            ? "border-zinc-900 bg-zinc-900/5 text-zinc-950 dark:border-zinc-300/70 dark:bg-zinc-100/10 dark:text-zinc-50"
            : "border-zinc-200/80 bg-zinc-50/40 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900/70"
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <LeafIcon
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              isChecked
                ? "text-zinc-900 dark:text-zinc-100"
                : "text-zinc-400 dark:text-zinc-500"
            )}
          />
          <div className="min-w-0 flex-1">
            <Tooltip content={leaf.label} onlyWhenTruncated hideFromScreenReader>
              <p
                className={cn(
                  "truncate leading-tight",
                  isChecked ? "font-semibold" : "font-medium"
                )}
              >
                {leaf.label}
              </p>
            </Tooltip>
            {leaf.href && (
              <Tooltip content={leaf.href} onlyWhenTruncated hideFromScreenReader>
                <p className="truncate font-mono text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                  {leaf.href}
                </p>
              </Tooltip>
            )}
          </div>
        </div>

        <span
          aria-hidden="true"
          className={cn(
            "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
            isChecked
              ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
              : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950"
          )}
        >
          {isChecked && <Check className="h-3 w-3 stroke-[2.5]" />}
        </span>
      </button>
    );
  };

  const renderBranchNode = (node, ancestors, depth = 1) => {
    const children = node.children || [];
    const leafChildren = children.filter(
      (c) => !Array.isArray(c.children) || c.children.length === 0
    );
    const branchChildren = children.filter(
      (c) => Array.isArray(c.children) && c.children.length > 0
    );

    const leafIds = collectLeafIds(node);
    const selectedLeavesCount = leafIds.filter((id) =>
      selectedSet.has(id)
    ).length;
    const isAllSelected =
      leafIds.length > 0
        ? selectedLeavesCount === leafIds.length && selectedSet.has(node.id)
        : selectedSet.has(node.id);
    const isSomeSelected = !isAllSelected && selectedLeavesCount > 0;
    const isExpanded = forceExpand || expandedModules.has(node.id);
    const NodeIcon = node.icon || Layers;

    return (
      <div
        key={node.id}
        className={cn(
          "rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950/80 overflow-hidden",
          depth > 1 && "bg-zinc-50/40 dark:bg-zinc-900/20"
        )}
      >
        <div
          className={cn(
            "flex items-center gap-2 px-2.5 py-2 transition-colors",
            isAllSelected
              ? "bg-zinc-100/90 dark:bg-zinc-900/80"
              : isSomeSelected
              ? "bg-amber-500/5 dark:bg-amber-500/5"
              : "hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
          )}
        >
          <button
            type="button"
            onClick={() => toggleExpand(node.id)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
            aria-expanded={isExpanded}
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            )}
            <NodeIcon className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <span className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-100">
              {node.label}
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                isAllSelected
                  ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                  : isSomeSelected
                  ? "border border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
              )}
            >
              {selectedLeavesCount}/{leafIds.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleRota(node, ancestors)}
            aria-label={
              isAllSelected
                ? `Desmarcar ${node.label}`
                : `Selecionar ${node.label}`
            }
            aria-pressed={isAllSelected}
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer",
              isAllSelected
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                : isSomeSelected
                ? "border-amber-600 bg-amber-500 text-white"
                : "border-zinc-300 bg-white hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-zinc-500"
            )}
          >
            {isAllSelected ? (
              <Check className="h-3 w-3 stroke-[2.5]" />
            ) : isSomeSelected ? (
              <Minus className="h-3 w-3 stroke-[3]" />
            ) : null}
          </button>
        </div>

        {isExpanded && (
          <div className="border-t border-zinc-200/70 dark:border-zinc-800/70 p-2.5 space-y-2">
            {leafChildren.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {leafChildren.map((leaf) =>
                  renderLeafCard(leaf, [...ancestors, node])
                )}
              </div>
            )}

            {branchChildren.length > 0 && (
              <div className="space-y-1.5 pl-2 border-l-2 border-zinc-200 dark:border-zinc-800">
                {branchChildren.map((branch) =>
                  renderBranchNode(branch, [...ancestors, node], depth + 1)
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  if (!dirAccess?.hasAny) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/30 space-y-2">
        <Lock className="h-7 w-7 text-zinc-400 mx-auto" />
        <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          Visualização de rotas bloqueada por diretoria
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
          Você precisa da permissão{" "}
          <code className="font-mono font-semibold">permissoes_dips</code>{" "}
          (Inteligência) e/ou{" "}
          <code className="font-mono font-semibold">permissoes_dop</code>{" "}
          (Operação) para visualizar e configurar permissões de rotas.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra de Busca, Filtro "Só selecionadas" e "Copiar de outro grupo" */}
      <div className="space-y-2.5 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3 dark:border-zinc-800/90 dark:bg-zinc-900/40">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
            <Input
              type="search"
              placeholder="Buscar rota ou caminho (ex.: sindicância, sites, /tickets)..."
              value={routeSearch}
              onChange={(e) => setRouteSearch(e.target.value)}
              className="pl-8 pr-8 h-9 text-xs bg-white dark:bg-zinc-950"
            />
            {routeSearch && (
              <button
                type="button"
                onClick={() => setRouteSearch("")}
                aria-label="Limpar busca de rotas"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOnlySelected((prev) => !prev)}
            className={cn(
              "sm:col-span-3 inline-flex h-9 items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap",
              onlySelected
                ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
            )}
          >
            <Check className="h-3.5 w-3.5 shrink-0" />
            Só selecionadas ({selectedLeafCountAll})
          </button>

          {outrosGrupos.length > 0 && (
            <div className="sm:col-span-3">
              <SearchableSelect
                value=""
                onValueChange={(grupoId) => {
                  if (!grupoId) return;
                  const source = outrosGrupos.find((g) => g.id === grupoId);
                  if (source) onApplyCopiedRoutes?.(source);
                }}
                options={copyGroupOptions}
                placeholder="Copiar de grupo..."
                searchPlaceholder="Buscar grupo..."
                emptyMessage="Nenhum outro grupo."
                icon={Copy}
                className="h-9 text-xs bg-white dark:bg-zinc-950"
              />
            </div>
          )}
        </div>

        {/* Filtros de Diretoria + Ações em lote */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5 flex-wrap">
            {menuSectionsPorDiretoria.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => onChangeDiretoriaFilter?.("todas")}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer border",
                    grupoPermDiretoriaFilter === "todas"
                      ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                  )}
                >
                  Todas ({totalLeafIdsAll.length})
                </button>
                {menuSectionsPorDiretoria.map((sec) => (
                  <button
                    key={sec.escopo}
                    type="button"
                    onClick={() => onChangeDiretoriaFilter?.(sec.escopo)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer border",
                      grupoPermDiretoriaFilter === sec.escopo
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                    )}
                  >
                    {sec.meta.rotulo}
                  </button>
                ))}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
            {allBranchIdsInView.length > 0 && !forceExpand && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleToggleExpandAll}
                className="h-7 px-2 text-[11px] text-zinc-600 dark:text-zinc-400"
              >
                {allExpandedInView ? "Recolher tudo" : "Expandir tudo"}
              </Button>
            )}
            {filteredBatchIds.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onToggleBatch(filteredBatchIds)}
                className="h-7 px-2.5 text-[11px]"
              >
                {allFilteredBatchSelected
                  ? "Desmarcar todas"
                  : "Selecionar todas"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Lista de Diretorias e Acordeão de Módulos */}
      {renderedSections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-950 space-y-2">
          <Search className="h-6 w-6 text-zinc-400 mx-auto" />
          <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            {onlySelected && selectedLeafCountAll === 0
              ? "Nenhuma rota selecionada ainda"
              : "Nenhuma rota encontrada para os filtros aplicados"}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {isClienteScope
              ? "Ajuste a busca ou limpe os filtros para visualizar os módulos do Portal do Cliente."
              : "Ajuste a busca ou limpe os filtros para visualizar as rotas disponíveis."}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClearFilters}
            className="h-7 text-xs mt-1"
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {renderedSections.map((section) => {
            const visual = getDiretoriaVisualConfig(section.escopo);
            const DirIcon = visual.icon;
            const sectionSelectedLeaves = section.totalLeafIds.filter((id) =>
              selectedSet.has(id)
            ).length;
            const allSectionSelected =
              section.ids.length > 0 &&
              section.ids.every((id) => selectedSet.has(id));

            return (
              <div
                key={section.escopo}
                className="rounded-xl border border-zinc-200/90 bg-white/80 dark:border-zinc-800/90 dark:bg-zinc-950/60 overflow-hidden"
              >
                {/* Cabeçalho da Diretoria */}
                <div
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2",
                    visual.headerBgClass
                  )}
                >
                  <div className="flex items-center gap-2">
                    <DirIcon className={cn("h-4 w-4", visual.iconClass)} />
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                      {section.meta.rotulo}
                    </span>
                    <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-300">
                      {sectionSelectedLeaves}/{section.totalLeafIds.length}{" "}
                      rota(s)
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleBatch(section.ids)}
                    className="text-[11px] font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    {allSectionSelected
                      ? "Desmarcar diretoria"
                      : "Selecionar diretoria"}
                  </button>
                </div>

                {/* Módulos da Diretoria */}
                <div className="space-y-2 p-2.5">
                  {section.filteredItems.map((modulo) => {
                    const children = modulo.children || [];
                    const hasChildren = children.length > 0;
                    const initialAncestors = Array.isArray(modulo._ancestors)
                      ? modulo._ancestors
                      : [];
                    const ModuloIcon = modulo.icon || Layers;

                    if (!hasChildren) {
                      const isChecked = selectedSet.has(modulo.id);
                      return (
                        <button
                          key={modulo.id}
                          type="button"
                          onClick={() => onToggleRota(modulo, initialAncestors)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer select-none",
                            isChecked
                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                              : "border-zinc-200 bg-zinc-50/70 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
                                isChecked
                                  ? "border-zinc-700 bg-zinc-800 text-zinc-100 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-900"
                                  : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                              )}
                            >
                              <ModuloIcon className="h-3.5 w-3.5" />
                            </div>
                            <div className="min-w-0">
                              {initialAncestors.length > 0 && (
                                <p
                                  className={cn(
                                    "text-[10px] font-medium uppercase tracking-wider truncate",
                                    isChecked
                                      ? "text-zinc-300 dark:text-zinc-600"
                                      : "text-zinc-400 dark:text-zinc-500"
                                  )}
                                >
                                  {initialAncestors
                                    .map((a) => a.label)
                                    .join(" / ")}
                                </p>
                              )}
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-bold uppercase tracking-wider">
                                  {modulo.label}
                                </span>
                                {modulo.href && (
                                  <span
                                    className={cn(
                                      "hidden sm:inline truncate font-mono text-[10px]",
                                      isChecked
                                        ? "text-zinc-300 dark:text-zinc-600"
                                        : "text-zinc-400 dark:text-zinc-500"
                                    )}
                                  >
                                    {modulo.href}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all",
                              isChecked
                                ? "border-zinc-50 bg-zinc-50 text-zinc-950 dark:border-zinc-950 dark:bg-zinc-950 dark:text-zinc-50"
                                : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950"
                            )}
                          >
                            {isChecked && (
                              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                            )}
                          </span>
                        </button>
                      );
                    }

                    const leafIds = collectLeafIds(modulo);
                    const selectedLeavesCount = leafIds.filter((id) =>
                      selectedSet.has(id)
                    ).length;
                    const isAllSelected =
                      selectedLeavesCount === leafIds.length &&
                      selectedSet.has(modulo.id);
                    const isSomeSelected =
                      !isAllSelected && selectedLeavesCount > 0;
                    const isExpanded = forceExpand || expandedModules.has(modulo.id);

                    const leafChildren = children.filter(
                      (c) =>
                        !Array.isArray(c.children) || c.children.length === 0
                    );
                    const branchChildren = children.filter(
                      (c) => Array.isArray(c.children) && c.children.length > 0
                    );

                    return (
                      <div
                        key={modulo.id}
                        className="rounded-xl border border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-zinc-950 overflow-hidden"
                      >
                        <div
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-2.5 transition-colors",
                            isAllSelected
                              ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                              : isSomeSelected
                              ? "bg-zinc-100/90 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                              : "bg-zinc-50/70 text-zinc-800 hover:bg-zinc-100/80 dark:bg-zinc-900/40 dark:text-zinc-200 dark:hover:bg-zinc-900/70"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => toggleExpand(modulo.id)}
                            aria-expanded={isExpanded}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown
                                className={cn(
                                  "h-4 w-4 shrink-0",
                                  isAllSelected
                                    ? "text-zinc-300 dark:text-zinc-600"
                                    : "text-zinc-500"
                                )}
                              />
                            ) : (
                              <ChevronRight
                                className={cn(
                                  "h-4 w-4 shrink-0",
                                  isAllSelected
                                    ? "text-zinc-300 dark:text-zinc-600"
                                    : "text-zinc-400"
                                )}
                              />
                            )}
                            <div
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
                                isAllSelected
                                  ? "border-zinc-700 bg-zinc-800 text-zinc-100 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-900"
                                  : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                              )}
                            >
                              <ModuloIcon className="h-3.5 w-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              {initialAncestors.length > 0 && (
                                <p
                                  className={cn(
                                    "text-[10px] font-medium uppercase tracking-wider truncate",
                                    isAllSelected
                                      ? "text-zinc-300 dark:text-zinc-600"
                                      : "text-zinc-400 dark:text-zinc-500"
                                  )}
                                >
                                  {initialAncestors
                                    .map((a) => a.label)
                                    .join(" / ")}
                                </p>
                              )}
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-bold uppercase tracking-wider">
                                  {modulo.label}
                                </span>
                                <span
                                  className={cn(
                                    "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                    isAllSelected
                                      ? "bg-zinc-800 text-zinc-200 dark:bg-zinc-200 dark:text-zinc-800"
                                      : isSomeSelected
                                      ? "border border-amber-500/30 bg-amber-500/20 text-amber-700 dark:text-amber-400"
                                      : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                                  )}
                                >
                                  {selectedLeavesCount}/{leafIds.length}
                                </span>
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onToggleRota(modulo, initialAncestors)
                            }
                            aria-label={
                              isAllSelected
                                ? `Desmarcar módulo ${modulo.label}`
                                : `Selecionar módulo ${modulo.label}`
                            }
                            aria-pressed={isAllSelected}
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all cursor-pointer",
                              isAllSelected
                                ? "border-zinc-50 bg-zinc-50 text-zinc-950 dark:border-zinc-950 dark:bg-zinc-950 dark:text-zinc-50"
                                : isSomeSelected
                                ? "border-amber-600 bg-amber-500 text-white"
                                : "border-zinc-300 bg-white hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-zinc-500"
                            )}
                          >
                            {isAllSelected ? (
                              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                            ) : isSomeSelected ? (
                              <Minus className="h-3.5 w-3.5 stroke-[3]" />
                            ) : null}
                          </button>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 p-3 space-y-2">
                            {leafChildren.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {leafChildren.map((leaf) =>
                                  renderLeafCard(leaf, [
                                    ...initialAncestors,
                                    modulo,
                                  ])
                                )}
                              </div>
                            )}

                            {branchChildren.length > 0 && (
                              <div className="space-y-2">
                                {branchChildren.map((branch) =>
                                  renderBranchNode(
                                    branch,
                                    [...initialAncestors, modulo],
                                    1
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
