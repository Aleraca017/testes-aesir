"use client";

import React, { useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronUp,
  GitBranch,
  GripVertical,
  Link2,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { getDescendantUids, getUserInitials } from "@/lib/meu-time";

export function MembroCard({
  membro,
  usuario,
  niveis = [],
  nivelIndex = -1,
  allMembros = [],
  usuariosMap,
  subordinadosCount = 0,
  canMoveLeft = false,
  canMoveRight = false,
  podeEditar = false,
  isDragging = false,
  onDragStart,
  onDragEnd,
  onChangeNivel,
  onMoveInNivel,
  onChangeSuperior,
  onOpenConfig,
  onRemove,
}) {
  const nivelNomeMap = useMemo(() => {
    const map = new Map();
    niveis.forEach((n, idx) => {
      map.set(n.id, { nome: n.nome, ordem: idx });
    });
    return map;
  }, [niveis]);

  const superiorOptions = useMemo(() => {
    const descendants = getDescendantUids(allMembros, membro.uid);
    const candidates = [];

    for (const other of allMembros) {
      if (!other?.uid || other.uid === membro.uid) continue;
      if (descendants.has(other.uid)) continue;

      const u = usuariosMap?.get(other.uid);
      if (!u) continue;

      const nivelInfo = other.nivelId ? nivelNomeMap.get(other.nivelId) : null;
      const nivelOrdem = nivelInfo ? nivelInfo.ordem : 999;
      const descParts = [nivelInfo?.nome, u.cargo].filter(Boolean);

      candidates.push({
        value: other.uid,
        label: u.nome,
        description: descParts.join(" • ") || "Colaborador interno",
        _nivelOrdem: nivelOrdem,
      });
    }

    candidates.sort((a, b) => {
      if (a._nivelOrdem !== b._nivelOrdem) {
        return a._nivelOrdem - b._nivelOrdem;
      }
      return a.label.localeCompare(b.label, "pt-BR");
    });

    return candidates.map((item) => ({
      value: item.value,
      label: item.label,
      description: item.description,
    }));
  }, [allMembros, membro.uid, usuariosMap, nivelNomeMap]);

  const diretoriasList = Array.isArray(membro.diretorias)
    ? membro.diretorias
    : usuario?.diretoriaNome
    ? [usuario.diretoriaNome]
    : [];
  const uensList = Array.isArray(membro.uens)
    ? membro.uens
    : usuario?.uenNome
    ? [usuario.uenNome]
    : [];

  const canStepUp = nivelIndex > 0;
  const canStepDown =
    nivelIndex === -1 ? niveis.length > 0 : nivelIndex < niveis.length - 1;

  return (
    <div
      draggable={podeEditar}
      onDragStart={(e) => onDragStart?.(e, membro.uid)}
      onDragEnd={onDragEnd}
      className={cn(
        "group relative focus-within:z-30 flex flex-col justify-between rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-2xs transition-all dark:border-zinc-800 dark:bg-zinc-950",
        podeEditar
          ? "hover:border-zinc-400 dark:hover:border-zinc-700"
          : "opacity-90",
        isDragging && "opacity-40 scale-95"
      )}
    >
      {/* Topo: Grip + Avatar + Nome + Cargo + Configurar/Remover */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={cn(
              "mt-1 shrink-0 text-zinc-400 dark:text-zinc-500",
              podeEditar ? "cursor-grab active:cursor-grabbing" : "opacity-40"
            )}
            title={podeEditar ? "Arraste para mover de nível" : undefined}
          >
            <GripVertical className="h-4 w-4" />
          </div>

          {usuario?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={usuario.avatarUrl}
              alt={usuario.nome}
              className="h-9 w-9 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-800"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-xs font-bold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              {getUserInitials(usuario?.nome)}
            </div>
          )}

          <div className="min-w-0">
            <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
              {usuario?.nome || "Colaborador interno"}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {usuario?.cargo || "Cargo não informado"}
            </p>
          </div>
        </div>

        {podeEditar && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenConfig?.(membro.uid)}
              title="Configurar múltiplas Diretorias e UENs neste time"
              className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRemove?.(membro.uid)}
              title="Remover deste organograma"
              className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-900 dark:hover:text-red-400 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Badges de Múltiplas Diretorias, Múltiplas UENs e Subordinados */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {diretoriasList.map((dirNome) => (
          <span
            key={`dir-${dirNome}`}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <Building2 className="h-2.5 w-2.5 opacity-70" />
            {dirNome}
          </span>
        ))}
        {uensList.map((uenNome) => (
          <span
            key={`uen-${uenNome}`}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
          >
            <GitBranch className="h-2.5 w-2.5 opacity-70" />
            {uenNome}
          </span>
        ))}
        {podeEditar && (
          <button
            type="button"
            onClick={() => onOpenConfig?.(membro.uid)}
            className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-300 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 transition-colors hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-500 dark:hover:text-zinc-100 cursor-pointer"
          >
            {diretoriasList.length === 0 && uensList.length === 0
              ? "+ Diretoria / UEN"
              : "+ Editar UEN/Dir."}
          </button>
        )}
        {subordinadosCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
            <Users className="h-2.5 w-2.5" />
            {subordinadosCount} subordinado{subordinadosCount === 1 ? "" : "s"}
          </span>
        )}
        {membro.alterEgo?.ativo && (
          <span
            title={
              membro.alterEgo?.nome
                ? `Alter Ego: ${membro.alterEgo.nome}`
                : "Alter Ego ShowTime configurado"
            }
            className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-gradient-to-r from-amber-500/15 to-fuchsia-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
          >
            <Sparkles className="h-2.5 w-2.5" />
            ShowTime
          </span>
        )}
      </div>

      {/* Vínculo opcional de superior direto (Reporta a) */}
      <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-900 space-y-1.5">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
          <Link2 className="h-3 w-3" />
          <span>Reporta a</span>
        </div>

        <SearchableSelect
          value={membro.superiorUid || ""}
          onValueChange={(val) => onChangeSuperior?.(membro.uid, val || null)}
          options={superiorOptions}
          placeholder="Sem superior direto"
          searchPlaceholder="Buscar superior no time..."
          emptyMessage="Nenhum superior disponível."
          clearOptionLabel="Sem superior direto"
          clearOptionValue=""
          allowClear
          disabled={!podeEditar || superiorOptions.length === 0}
          className="h-8 px-2.5 text-xs"
        />
      </div>

      {/* Controles rápidos de Nível e Ordem */}
      {podeEditar && (
        <div className="mt-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canStepUp}
              onClick={() =>
                canStepUp &&
                onChangeNivel?.(membro.uid, niveis[nivelIndex - 1].id)
              }
              title={
                canStepUp
                  ? `Subir para ${niveis[nivelIndex - 1]?.nome}`
                  : "Já está no topo"
              }
              className="inline-flex h-6 items-center gap-0.5 rounded border border-zinc-200 bg-zinc-50 px-1.5 text-[10px] font-medium text-zinc-600 transition-colors hover:bg-zinc-900 hover:text-white disabled:opacity-35 disabled:pointer-events-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-100 dark:hover:text-zinc-950 cursor-pointer"
            >
              <ChevronUp className="h-3 w-3" />
              Nível
            </button>
            <button
              type="button"
              disabled={!canStepDown}
              onClick={() => {
                if (!canStepDown) return;
                const nextNivel =
                  nivelIndex === -1 ? niveis[0] : niveis[nivelIndex + 1];
                if (nextNivel) onChangeNivel?.(membro.uid, nextNivel.id);
              }}
              title={
                canStepDown
                  ? `Mover para ${
                      nivelIndex === -1
                        ? niveis[0]?.nome
                        : niveis[nivelIndex + 1]?.nome
                    }`
                  : "Já está na base"
              }
              className="inline-flex h-6 items-center gap-0.5 rounded border border-zinc-200 bg-zinc-50 px-1.5 text-[10px] font-medium text-zinc-600 transition-colors hover:bg-zinc-900 hover:text-white disabled:opacity-35 disabled:pointer-events-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-100 dark:hover:text-zinc-950 cursor-pointer"
            >
              <ChevronDown className="h-3 w-3" />
              Nível
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canMoveLeft}
              onClick={() => onMoveInNivel?.(membro.uid, -1)}
              title="Mover card para antes"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-zinc-50 text-zinc-600 transition-colors hover:bg-zinc-200 disabled:opacity-35 disabled:pointer-events-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <ArrowLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={!canMoveRight}
              onClick={() => onMoveInNivel?.(membro.uid, 1)}
              title="Mover card para depois"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-zinc-50 text-zinc-600 transition-colors hover:bg-zinc-200 disabled:opacity-35 disabled:pointer-events-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
