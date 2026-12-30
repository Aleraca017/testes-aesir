"use client";

import React from "react";
import { Handle, Position } from "reactflow";
import { Boxes, Building2, Network, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { TimeMemberTcgCard } from "@/components/time/tcg-card";

export const OrganogramaRootNode = React.memo(function OrganogramaRootNode({
  data,
}) {
  return (
    <div
      className={cn(
        "relative flex h-[96px] w-[340px] flex-col items-center justify-center rounded-2xl border-2 bg-white px-6 py-4 text-center shadow-md transition-colors dark:bg-zinc-950",
        data.isDimmed
          ? "border-zinc-200 dark:border-zinc-800"
          : "border-zinc-900/80 dark:border-zinc-200/80"
      )}
    >
      {data.isDimmed && (
        <div className="pointer-events-none absolute inset-0 z-10 rounded-[14px] bg-white/65 dark:bg-zinc-950/65" />
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="!h-2.5 !w-2.5 !border-2 !border-zinc-900 !bg-white dark:!border-zinc-100 dark:!bg-zinc-950"
      />

      <div className="flex items-center gap-2">
        <Network className="h-4 w-4 text-zinc-700 dark:text-zinc-300 shrink-0" />
        <h2 className="truncate text-base font-extrabold uppercase tracking-wider text-zinc-950 dark:text-zinc-50 max-w-[260px]">
          {data.nome}
        </h2>
      </div>

      <div className="mt-1.5 flex items-center justify-center gap-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        {data.diretoriaNome && (
          <>
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3 w-3" />
              {data.diretoriaNome}
            </span>
            <span>&bull;</span>
          </>
        )}
        <span className="inline-flex items-center gap-1">
          <Users className="h-3 w-3" />
          {data.totalMembros} colaborador{data.totalMembros === 1 ? "" : "es"}
        </span>
      </div>
    </div>
  );
});

export const OrganogramaUserNode = React.memo(function OrganogramaUserNode({
  data,
}) {
  const showTimeOn = Boolean(data.isShowTime);

  return (
    <div className="relative cursor-pointer">
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        className={cn(
          "!z-30 !h-2.5 !w-2.5 !border-2",
          showTimeOn
            ? "!border-amber-400 !bg-zinc-950"
            : data.isSelected || data.isDescendant || data.isAncestor
            ? "!border-emerald-500 !bg-white dark:!bg-zinc-950"
            : "!border-zinc-400 !bg-white dark:!border-zinc-600 dark:!bg-zinc-950"
        )}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className={cn(
          "!z-30 !h-2.5 !w-2.5 !border-2",
          showTimeOn
            ? "!border-amber-400 !bg-zinc-950"
            : data.isSelected || data.isDescendant || data.isAncestor
            ? "!border-emerald-500 !bg-white dark:!bg-zinc-950"
            : "!border-zinc-400 !bg-white dark:!border-zinc-600 dark:!bg-zinc-950"
        )}
      />

      <TimeMemberTcgCard member={data} isShowTime={showTimeOn} />
    </div>
  );
});

export const OrganogramaUenBoxNode = React.memo(function OrganogramaUenBoxNode({
  data,
}) {
  const members = data.members || [];
  const showTimeOn = Boolean(data.isShowTime);
  const gridColsClass =
    data.cols === 1
      ? "grid-cols-1"
      : data.cols === 2
      ? "grid-cols-2"
      : data.cols === 3
      ? "grid-cols-3"
      : "grid-cols-4";

  const isBoxDimmed = Boolean(data.hasSelection && !data.isHighlighted);

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col rounded-3xl border-2 px-6 pb-6 pt-8 shadow-sm transition-colors",
        isBoxDimmed
          ? showTimeOn
            ? "border-zinc-800 bg-zinc-950"
            : data.isSemUen
            ? "border-dashed border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
            : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
          : showTimeOn
          ? "border-amber-500/35 bg-zinc-950 shadow-[0_0_24px_rgba(251,191,36,0.12)]"
          : data.isSemUen
          ? "border-dashed border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900"
          : data.isHighlighted
          ? "border-emerald-500/55 bg-white dark:border-emerald-400/55 dark:bg-zinc-950"
          : "border-zinc-300/80 bg-white dark:border-zinc-800 dark:bg-zinc-950"
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        className={cn(
          "!h-2.5 !w-2.5 !border-2",
          showTimeOn
            ? "!border-amber-400 !bg-zinc-950"
            : "!border-zinc-500 !bg-white dark:!border-zinc-400 dark:!bg-zinc-950"
        )}
      />

      {/* Cabeçalho flutuante da Caixa de UEN */}
      <div
        className={cn(
          "absolute -top-5 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border-2 px-5 py-1.5 shadow-sm",
          isBoxDimmed
            ? showTimeOn
              ? "border-zinc-800 bg-zinc-950 text-zinc-500"
              : "border-zinc-200 bg-white text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500"
            : showTimeOn
            ? "border-amber-400/60 bg-zinc-950 text-amber-200"
            : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900"
        )}
      >
        <Boxes
          className={cn(
            "h-4 w-4 shrink-0",
            isBoxDimmed
              ? "text-zinc-400 dark:text-zinc-600"
              : showTimeOn
              ? "text-amber-400"
              : "text-zinc-700 dark:text-zinc-300"
          )}
        />
        <span
          className={cn(
            "whitespace-nowrap text-xs font-extrabold uppercase tracking-wider",
            isBoxDimmed
              ? "text-zinc-400 dark:text-zinc-500"
              : showTimeOn
              ? "text-amber-100"
              : "text-zinc-900 dark:text-zinc-100"
          )}
        >
          {data.title}
        </span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-bold",
            isBoxDimmed
              ? showTimeOn
                ? "bg-zinc-900 text-zinc-500"
                : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500"
              : showTimeOn
              ? "bg-amber-400/20 text-amber-200"
              : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          )}
        >
          {members.length}
        </span>
      </div>

      <p
        className={cn(
          "mb-3 text-center text-[10px] font-semibold uppercase tracking-widest",
          showTimeOn
            ? "text-amber-400/70"
            : "text-zinc-400 dark:text-zinc-500"
        )}
      >
        Operação e Execução
      </p>

      {/* Grid fixo de cards verticais TCG ordenados por nível de cargo */}
      <div className={cn("grid gap-[18px] justify-items-center", gridColsClass)}>
        {members.map((m) => (
          <button
            key={m.uid}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data.onSelectMember?.(m.uid);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              data.onOpenMemberDetails?.(m.uid);
            }}
            className="nodrag nopan cursor-pointer text-left"
          >
            <TimeMemberTcgCard member={m} isShowTime={showTimeOn} compact />
          </button>
        ))}
      </div>
    </div>
  );
});

export const ORGANOGRAMA_NODE_TYPES = {
  orgRoot: OrganogramaRootNode,
  orgUser: OrganogramaUserNode,
  orgUenBox: OrganogramaUenBoxNode,
};
