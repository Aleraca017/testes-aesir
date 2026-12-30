"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import {
  Compass,
  Play,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useRegisterPageTour } from "@/components/providers/tour-provider";
import { cn } from "@/lib/utils";

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildPopoverDescription(description, instruction) {
  const safeDesc = escapeHtml(description);
  if (!instruction) return safeDesc;
  const safeTip = escapeHtml(instruction);
  return `${safeDesc}<div class="aesir-tour-tip">${safeTip}</div>`;
}

function waitForElement(selectorOrFn, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const start = performance.now();

    function check() {
      const el =
        typeof selectorOrFn === "function"
          ? selectorOrFn()
          : typeof selectorOrFn === "string"
          ? document.querySelector(selectorOrFn)
          : selectorOrFn;

      if (el) {
        // Aguarda 2 frames para estabilizar layout/scroll após transição
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve(el));
        });
        return;
      }

      if (performance.now() - start >= timeoutMs) {
        resolve(null);
        return;
      }

      requestAnimationFrame(check);
    }

    check();
  });
}

/**
 * Hook para orquestrar tours guiados com driver.js, inclusive entre abas dinâmicas.
 */
export function useComercialDriverTour({
  steps = [],
  onPrepareStep,
  onTourStateChange,
}) {
  const driverRef = useRef(null);
  const stepsRef = useRef(steps);
  const prepareRef = useRef(onPrepareStep);
  const stateChangeRef = useRef(onTourStateChange);
  const isTransitioningRef = useRef(false);
  const [isTourActive, setIsTourActive] = useState(false);

  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);

  useEffect(() => {
    prepareRef.current = onPrepareStep;
  }, [onPrepareStep]);

  useEffect(() => {
    stateChangeRef.current = onTourStateChange;
  }, [onTourStateChange]);

  const destroyTour = useCallback(() => {
    if (driverRef.current) {
      try {
        driverRef.current.destroy();
      } catch {
        // ignora cleanup
      }
      driverRef.current = null;
    }
    isTransitioningRef.current = false;
    setIsTourActive(false);
    stateChangeRef.current?.(false);
  }, []);

  useEffect(() => {
    return () => {
      isTransitioningRef.current = false;
      if (driverRef.current) {
        try {
          driverRef.current.destroy();
        } catch {
          // ignora cleanup
        }
      }
    };
  }, []);

  const goToIndex = useCallback(async (driverInstance, targetIndex, stepList) => {
    if (isTransitioningRef.current) return;
    const step = stepList[targetIndex];
    if (!step) {
      driverInstance.destroy();
      return;
    }

    isTransitioningRef.current = true;
    try {
      if (prepareRef.current) {
        await prepareRef.current(step, targetIndex);
      }

      if (step.element) {
        await waitForElement(step.element, 1200);
      }

      if (driverRef.current === driverInstance) {
        driverInstance.moveTo(targetIndex);
      }
    } finally {
      isTransitioningRef.current = false;
    }
  }, []);

  const startTour = useCallback(
    async (startIndex = 0, customSteps = null) => {
      const activeSteps =
        Array.isArray(customSteps) && customSteps.length > 0
          ? customSteps
          : stepsRef.current;

      if (!activeSteps || activeSteps.length === 0) return;

      destroyTour();

      const clampedIndex = Math.max(
        0,
        Math.min(startIndex, activeSteps.length - 1)
      );
      const firstStep = activeSteps[clampedIndex];

      if (prepareRef.current) {
        await prepareRef.current(firstStep, clampedIndex);
      }

      if (firstStep?.element) {
        await waitForElement(firstStep.element, 1200);
      }

      // Não passamos popover.instruction nativo do driver.js v1.14, pois ele ativa modo "gated" e bloqueia o botão Próximo.
      const driverSteps = activeSteps.map((s) => ({
        element: s.element,
        disableActiveInteraction: s.disableActiveInteraction ?? false,
        popover: {
          title: s.title,
          description: buildPopoverDescription(s.description, s.instruction),
          side: s.side || "bottom",
          align: s.align || "start",
        },
      }));

      const instance = driver({
        showProgress: true,
        progressText: "Passo {{current}} de {{total}}",
        nextBtnText: "Próximo",
        prevBtnText: "Anterior",
        doneBtnText: "Concluir tour",
        closeBtnLabel: "Fechar tour guiado",
        allowClose: true,
        smoothScroll: true,
        allowScroll: true,
        stagePadding: 8,
        stageRadius: 14,
        overlayOpacity: 0.62,
        popoverOffset: 12,
        popoverClass: "aesir-driver-popover",
        disableActiveInteraction: false,
        steps: driverSteps,
        onNextClick: (_el, _step, opts) => {
          const currentIdx = opts?.state?.activeIndex ?? 0;
          if (currentIdx + 1 >= activeSteps.length) {
            opts.driver.destroy();
            return;
          }
          goToIndex(opts.driver, currentIdx + 1, activeSteps);
        },
        onPrevClick: (_el, _step, opts) => {
          const currentIdx = opts?.state?.activeIndex ?? 0;
          if (currentIdx <= 0) return;
          goToIndex(opts.driver, currentIdx - 1, activeSteps);
        },
        onDoneClick: (_el, _step, opts) => {
          opts?.driver?.destroy();
        },
        onDestroyed: () => {
          isTransitioningRef.current = false;
          if (driverRef.current === instance) {
            driverRef.current = null;
          }
          setIsTourActive(false);
          stateChangeRef.current?.(false);
        },
      });

      driverRef.current = instance;
      setIsTourActive(true);
      stateChangeRef.current?.(true);
      instance.drive(clampedIndex);
    },
    [destroyTour, goToIndex]
  );

  useRegisterPageTour({
    startTour: () => startTour(0),
    destroyTour,
    isTourActive,
  });

  return {
    startTour,
    destroyTour,
    isTourActive,
  };
}

/**
 * Barra superior reutilizável do ambiente comercial com guia interativo.
 * Exibe botões de tour guiado (driver.js), roteiro clicável e reinício do cenário.
 */
export function ComercialTourBar({
  moduloNome,
  resumoExplicativo,
  steps = [],
  onStartFullTour,
  onStartTabTour,
  activeTabLabel,
  onJumpToStep,
  onResetMock,
  extraActions,
}) {
  const [roteiroAberto, setRoteiroAberto] = useState(true);

  return (
    <Card
      data-tour="comercial-tour-bar"
      className="border-amber-500/35 bg-gradient-to-r from-amber-500/[0.07] via-white to-emerald-500/[0.05] dark:from-amber-500/[0.09] dark:via-zinc-950 dark:to-emerald-500/[0.06] shadow-xs"
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <Sparkles className="h-3 w-3" />
                Guia Interativo
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                <BookOpen className="h-3 w-3 text-emerald-500" />
                {moduloNome}
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {resumoExplicativo}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {extraActions}

            {onStartTabTour && activeTabLabel && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onStartTabTour}
                className="h-9 border-zinc-300 dark:border-zinc-700 bg-white/90 dark:bg-zinc-900/90 text-xs font-semibold"
              >
                <Layers className="h-3.5 w-3.5 mr-1.5 text-sky-500" />
                Tour: {activeTabLabel}
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={onStartFullTour}
              className="h-9 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-zinc-950 text-xs font-semibold shadow-xs"
            >
              <Play className="h-3.5 w-3.5 mr-1.5 fill-current" />
              Iniciar Tour
            </Button>

            {onResetMock && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onResetMock}
                title="Voltar ao estado inicial desta tela"
                className="h-9 px-2.5 text-xs text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reiniciar
              </Button>
            )}

            {steps.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRoteiroAberto((prev) => !prev)}
                className="h-9 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                title={roteiroAberto ? "Ocultar etapas" : "Mostrar etapas"}
              >
                <Compass className="h-3.5 w-3.5 mr-1 text-amber-500" />
                Etapas ({steps.length})
                {roteiroAberto ? (
                  <ChevronUp className="h-3.5 w-3.5 ml-1" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 ml-1" />
                )}
              </Button>
            )}
          </div>
        </div>

        {roteiroAberto && steps.length > 0 && (
          <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800/80 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mr-1">
              Ir para:
            </span>
            {steps.map((step, idx) => (
              <button
                key={step.id || `${step.title}-${idx}`}
                type="button"
                onClick={() => onJumpToStep?.(idx)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-white/85 dark:bg-zinc-900/75 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-800 dark:hover:text-emerald-200 transition-colors cursor-pointer"
                )}
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-zinc-900 text-[9px] font-bold text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shrink-0">
                  {idx + 1}
                </span>
                <span className="truncate max-w-[200px]">
                  {step.shortLabel || step.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
