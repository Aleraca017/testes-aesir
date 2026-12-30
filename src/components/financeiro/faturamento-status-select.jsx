"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  STATUS_FATURAMENTO_OPTIONS,
  STATUS_FATURAMENTO_STYLES,
  getStatusFaturamentoLabel,
} from "@/lib/faturamento";

export function FaturamentoStatusSelect({
  value,
  onChange,
  disabled = false,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const badgeStyle =
    STATUS_FATURAMENTO_STYLES[value] ||
    "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200";

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const estimatedMenuHeight = 250;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight;
      const width = Math.max(rect.width, 180);
      const maxLeft = window.innerWidth - width - 8;
      const left = Math.max(8, Math.min(rect.left, maxLeft));

      setPosition({
        top: openUpward ? rect.top - 6 : rect.bottom + 6,
        left,
        width,
        openUpward,
      });
    }

    updatePosition();

    function handleClickOutside(e) {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") setOpen(false);
    }

    function handleScroll() {
      setOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [open]);

  const handleToggle = (e) => {
    e.stopPropagation();
    if (disabled) return;
    setOpen((prev) => !prev);
  };

  const handleSelect = (option, e) => {
    e.stopPropagation();
    setOpen(false);
    if (option === value || disabled) return;
    onChange?.(option);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        onMouseDown={(e) => e.stopPropagation()}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "inline-flex h-8 w-full min-w-[148px] items-center justify-between gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 hover:brightness-95 dark:hover:brightness-110",
          badgeStyle,
          className
        )}
      >
        <span className="truncate">{getStatusFaturamentoLabel(value)}</span>
        {disabled ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        ) : (
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 shrink-0 transition-transform duration-150",
              open && "rotate-180"
            )}
          />
        )}
      </button>

      {open &&
        position &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: position.top,
              left: position.left,
              width: position.width,
              transform: position.openUpward ? "translateY(-100%)" : undefined,
            }}
            className="z-[120] rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="space-y-0.5">
              {STATUS_FATURAMENTO_OPTIONS.map((option) => {
                const isActive = option === value;
                const optionStyle =
                  STATUS_FATURAMENTO_STYLES[option] ||
                  "border-zinc-300 bg-zinc-100 text-zinc-700";

                return (
                  <button
                    key={option}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={(e) => handleSelect(option, e)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold transition-colors cursor-pointer",
                      isActive
                        ? "bg-zinc-100 dark:bg-zinc-900"
                        : "hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                        optionStyle
                      )}
                    >
                      {getStatusFaturamentoLabel(option)}
                    </span>
                    {isActive && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
