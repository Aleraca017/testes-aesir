"use client";

import { useEffect, useId, useRef } from "react";

const escapeStack = [];
let listenerAttached = false;

function handleGlobalKeyDown(event) {
  if (
    event.key !== "Escape" ||
    event.defaultPrevented ||
    event.isComposing ||
    escapeStack.length === 0
  ) {
    return;
  }

  if (typeof document !== "undefined") {
    if (document.querySelector("dialog[open]")) return;
    if (document.body?.classList.contains("driver-active")) return;
  }

  const top = escapeStack[escapeStack.length - 1];
  event.preventDefault();
  event.stopPropagation();

  if (top.enabledRef.current !== false) {
    top.onCloseRef.current?.(event);
  }
}

function attachListener() {
  if (listenerAttached || typeof document === "undefined") return;
  document.addEventListener("keydown", handleGlobalKeyDown);
  listenerAttached = true;
}

function detachListenerIfEmpty() {
  if (!listenerAttached || escapeStack.length > 0 || typeof document === "undefined") {
    return;
  }
  document.removeEventListener("keydown", handleGlobalKeyDown);
  listenerAttached = false;
}

/**
 * Registra uma camada na pilha global LIFO para fechamento com a tecla Escape.
 * Apenas a camada mais alta (mais recentemente aberta) responde ao Escape.
 * Quando `enabled` é false na camada do topo, o Escape é bloqueado e não vaza
 * para camadas inferiores.
 */
export function useEscapeToClose(isOpen, onClose, options = {}) {
  const { enabled = true } = options;
  const id = useId();
  const onCloseRef = useRef(onClose);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    onCloseRef.current = onClose;
    enabledRef.current = enabled;
  }, [onClose, enabled]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const entry = { id, onCloseRef, enabledRef };
    escapeStack.push(entry);
    attachListener();

    return () => {
      const idx = escapeStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        escapeStack.splice(idx, 1);
      }
      detachListenerIfEmpty();
    };
  }, [isOpen, id]);
}
