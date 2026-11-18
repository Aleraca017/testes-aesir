"use client";

import React from "react";
import { Check, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import {
  STATUS_ETAPAS_SEQUENCIAIS,
  STATUS_DESFECHOS_FINAIS,
  STATUS_RECRUTAMENTO_MAP,
} from "@/constants/recrutamento";
import { cn } from "@/lib/utils";

/**
 * Stepper de recrutamento:
 * Etapas 1..3 (Verificação -> APTO -> Contato) e Etapa 4 exclusiva (Prospectado OU Não prospectado).
 */
export function RecrutamentoStepper({
  value = "verificacao",
  onChange,
  disabled = false,
  loadingStatus = null,
}) {
  const currentMeta =
    STATUS_RECRUTAMENTO_MAP[value] || STATUS_ETAPAS_SEQUENCIAIS[0];
  const currentStepNumber = currentMeta.step;
  const isInteractive = typeof onChange === "function" && !disabled;

  return (
    <div className="space-y-3">
      {/* Etapas 1 a 3 (Sequenciais) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {STATUS_ETAPAS_SEQUENCIAIS.map((etapa) => {
          const isCurrent = value === etapa.id;
          const isCompleted = currentStepNumber > etapa.step;
          const isLoading = loadingStatus === etapa.id;

          return (
            <button
              key={etapa.id}
              type="button"
              disabled={!isInteractive || Boolean(loadingStatus)}
              onClick={() => isInteractive && onChange(etapa.id)}
              className={cn(
                "relative flex items-center gap-3 rounded-xl border p-3 text-left transition-all",
                isInteractive && !loadingStatus
                  ? "cursor-pointer"
                  : "cursor-default",
                isCurrent
                  ? "border-zinc-900 bg-zinc-900 text-zinc-50 shadow-sm dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                  : isCompleted
                  ? "border-emerald-500/30 bg-emerald-500/10 text-zinc-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-zinc-100 hover:border-emerald-500/50"
                  : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400",
                isInteractive &&
                  !isCurrent &&
                  !loadingStatus &&
                  "hover:border-zinc-400 dark:hover:border-zinc-600"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold border",
                  isCurrent
                    ? "border-white/30 bg-white/15 text-white dark:border-zinc-900/20 dark:bg-zinc-900/10 dark:text-zinc-950"
                    : isCompleted
                    ? "border-emerald-500/40 bg-emerald-500 text-white"
                    : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
                )}
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isCompleted ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  etapa.step
                )}
              </span>

              <div className="min-w-0">
                <p className="truncate text-xs font-bold uppercase tracking-wide">
                  {etapa.label}
                </p>
                <p
                  className={cn(
                    "truncate text-[11px]",
                    isCurrent
                      ? "text-zinc-300 dark:text-zinc-700"
                      : "text-zinc-500 dark:text-zinc-400"
                  )}
                >
                  {etapa.sublabel}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Etapa 4: Desfecho exclusivo (um ou outro, nunca sequencial entre si) */}
      <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 p-3 dark:border-zinc-800 dark:bg-zinc-900/30 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <span>4. Desfecho Final (escolha exclusiva)</span>
          <span>Prospectado ou Não prospectado</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STATUS_DESFECHOS_FINAIS.map((desfecho) => {
            const isSelected = value === desfecho.id;
            const isPositive = desfecho.outcome === "positive";
            const isLoading = loadingStatus === desfecho.id;

            return (
              <button
                key={desfecho.id}
                type="button"
                disabled={!isInteractive || Boolean(loadingStatus)}
                onClick={() => isInteractive && onChange(desfecho.id)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-left transition-all",
                  isInteractive && !loadingStatus
                    ? "cursor-pointer"
                    : "cursor-default",
                  isSelected
                    ? isPositive
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-sm dark:border-emerald-500 dark:bg-emerald-600"
                      : "border-red-600 bg-red-600 text-white shadow-sm dark:border-red-500 dark:bg-red-700"
                    : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-300",
                  isInteractive &&
                    !isSelected &&
                    !loadingStatus &&
                    (isPositive
                      ? "hover:border-emerald-500/60 hover:bg-emerald-500/5"
                      : "hover:border-red-500/60 hover:bg-red-500/5")
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                    isSelected
                      ? "border-white/30 bg-white/15 text-white"
                      : isPositive
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                  )}
                >
                  {isLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isPositive ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                </span>

                <div className="min-w-0">
                  <p className="truncate text-xs font-bold uppercase tracking-wide">
                    {desfecho.label}
                  </p>
                  <p
                    className={cn(
                      "truncate text-[11px]",
                      isSelected
                        ? "text-white/85"
                        : "text-zinc-500 dark:text-zinc-400"
                    )}
                  >
                    {desfecho.sublabel}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
