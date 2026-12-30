"use client";

import { driver } from "driver.js";
import "driver.js/dist/driver.css";

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function buildTourDescription(description, tip) {
  const safeDesc = escapeHtml(description);
  if (!tip) return safeDesc;
  const safeTip = escapeHtml(tip);
  return `${safeDesc}<div class="aesir-tour-tip">${safeTip}</div>`;
}

export function isTourElementVisible(el) {
  if (!el || typeof el.getBoundingClientRect !== "function") return false;
  const style = window.getComputedStyle(el);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.opacity === "0"
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function resolveTourElement(selectorOrList) {
  if (!selectorOrList) return undefined;

  if (typeof selectorOrList === "function") {
    const el = selectorOrList();
    return isTourElementVisible(el) ? el : null;
  }

  const selectors = Array.isArray(selectorOrList)
    ? selectorOrList
    : [selectorOrList];

  for (const selector of selectors) {
    if (!selector) continue;
    if (typeof selector !== "string") {
      if (isTourElementVisible(selector)) return selector;
      continue;
    }

    try {
      const candidates = document.querySelectorAll(selector);
      for (const candidate of candidates) {
        if (isTourElementVisible(candidate)) {
          return candidate;
        }
      }
    } catch {
      // ignora seletor inválido
    }
  }

  return null;
}

export function resolveTourSteps(rawSteps = []) {
  const resolved = [];

  for (const step of rawSteps) {
    if (!step) continue;

    if (!step.element) {
      resolved.push({
        disableActiveInteraction: step.disableActiveInteraction ?? false,
        popover: {
          title: step.title,
          description: buildTourDescription(step.description, step.tip),
          side: step.side || "bottom",
          align: step.align || "center",
        },
      });
      continue;
    }

    const el = resolveTourElement(step.element);
    if (!el) continue;

    resolved.push({
      element: el,
      disableActiveInteraction: step.disableActiveInteraction ?? false,
      popover: {
        title: step.title,
        description: buildTourDescription(step.description, step.tip),
        side: step.side || "bottom",
        align: step.align || "start",
      },
    });
  }

  return resolved;
}

/**
 * Inicia um tour guiado padronizado do AESIR com driver.js.
 * Filtra etapas cujo elemento não esteja visível na tela atual e usa fallback se necessário.
 */
export function launchAesirTour({ steps = [], fallback = null, onDestroyed } = {}) {
  const resolvedSteps = resolveTourSteps(steps);

  if (resolvedSteps.length === 0) {
    if (!fallback) return null;
    resolvedSteps.push({
      popover: {
        title: fallback.title || "Guia da página",
        description: buildTourDescription(
          fallback.description ||
            "Explore os controles principais desta tela para operar o módulo.",
          fallback.tip
        ),
      },
    });
  }

  const instance = driver({
    showProgress: resolvedSteps.length > 1,
    progressText: "Passo {{current}} de {{total}}",
    nextBtnText: "Próximo",
    prevBtnText: "Anterior",
    doneBtnText: "Concluir",
    closeBtnLabel: "Fechar guia",
    allowClose: true,
    allowKeyboardControl: true,
    smoothScroll: true,
    allowScroll: true,
    skipMissingElement: true,
    stagePadding: 8,
    stageRadius: 14,
    overlayOpacity: 0.58,
    popoverOffset: 12,
    popoverClass: "aesir-driver-popover",
    disableActiveInteraction: false,
    steps: resolvedSteps,
    onDestroyed: () => {
      onDestroyed?.();
    },
  });

  instance.drive(0);
  return instance;
}
