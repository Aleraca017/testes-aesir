"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Tooltip reutilizável com posicionamento automático (portal),
 * suporte a temas claro/escuro (zinc & black), animação Framer Motion
 * e detecção opcional de truncamento (`onlyWhenTruncated`).
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children - Elemento gatilho
 * @param {React.ReactNode} props.content - Conteúdo exibido no tooltip
 * @param {"top"|"bottom"} [props.side="top"] - Posição preferencial
 * @param {boolean} [props.onlyWhenTruncated=false] - Exibe apenas quando o texto estiver truncado (ellipsis)
 * @param {boolean} [props.hideFromScreenReader=false] - Usa aria-hidden="true" quando o tooltip apenas repete o texto visível
 * @param {number} [props.delay=120] - Atraso em ms para abrir no hover
 * @param {string} [props.className] - Classes adicionais para o wrapper gatilho
 * @param {string} [props.contentClassName] - Classes adicionais para o balão do tooltip
 */
export function Tooltip({
  children,
  content,
  side = "top",
  onlyWhenTruncated = false,
  hideFromScreenReader = false,
  delay = 120,
  className,
  contentClassName,
}) {
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState({
    top: 0,
    left: 0,
    resolvedSide: side,
  });

  const triggerRef = React.useRef(null);
  const openTimerRef = React.useRef(null);
  const closeTimerRef = React.useRef(null);
  const tooltipId = React.useId();

  const clearTimers = React.useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const checkIsTruncated = React.useCallback(() => {
    if (!onlyWhenTruncated) return true;
    const container = triggerRef.current;
    if (!container) return false;
    const target = container.firstElementChild || container;
    return (
      target.scrollWidth > target.clientWidth + 1 ||
      target.scrollHeight > target.clientHeight + 1
    );
  }, [onlyWhenTruncated]);

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const margin = 10;

    let resolvedSide = side;
    if (side === "top" && rect.top < 72) {
      resolvedSide = "bottom";
    } else if (side === "bottom" && window.innerHeight - rect.bottom < 72) {
      resolvedSide = "top";
    }

    const centerX = rect.left + rect.width / 2;
    const clampedX = Math.min(
      Math.max(centerX, margin + 120),
      viewportW - margin - 120
    );

    const top = resolvedSide === "top" ? rect.top - 8 : rect.bottom + 8;

    setCoords({
      top,
      left: clampedX,
      resolvedSide,
    });
  }, [side]);

  const handleOpen = React.useCallback(
    (immediate = false) => {
      if (!content) return;
      clearTimers();

      if (!checkIsTruncated()) return;

      const show = () => {
        updatePosition();
        setOpen(true);
      };

      if (immediate || delay <= 0) {
        show();
      } else {
        openTimerRef.current = setTimeout(show, delay);
      }
    },
    [content, clearTimers, checkIsTruncated, updatePosition, delay]
  );

  const handleClose = React.useCallback(() => {
    clearTimers();
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 80);
  }, [clearTimers]);

  React.useEffect(() => {
    if (!open) return;

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        clearTimers();
        setOpen(false);
      }
    }

    function handleScrollOrResize() {
      updatePosition();
    }

    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, clearTimers, updatePosition]);

  React.useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  if (!content) {
    return children;
  }

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={() => handleOpen(false)}
        onMouseLeave={handleClose}
        onFocus={() => handleOpen(true)}
        onBlur={handleClose}
        aria-describedby={!hideFromScreenReader && open ? tooltipId : undefined}
        className={cn("block min-w-0 max-w-full", className)}
      >
        {children}
      </span>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                id={tooltipId}
                role={hideFromScreenReader ? undefined : "tooltip"}
                aria-hidden={hideFromScreenReader || undefined}
                onMouseEnter={() => {
                  if (closeTimerRef.current) {
                    clearTimeout(closeTimerRef.current);
                    closeTimerRef.current = null;
                  }
                }}
                onMouseLeave={handleClose}
                initial={{
                  opacity: 0,
                  y: coords.resolvedSide === "top" ? 4 : -4,
                  scale: 0.97,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: coords.resolvedSide === "top" ? 4 : -4,
                  scale: 0.97,
                }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                  transform:
                    coords.resolvedSide === "top"
                      ? "translate(-50%, -100%)"
                      : "translate(-50%, 0)",
                }}
                className={cn(
                  "pointer-events-auto z-[100] max-w-xs break-words rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium leading-relaxed text-zinc-50 shadow-lg dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100",
                  contentClassName
                )}
              >
                {content}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
