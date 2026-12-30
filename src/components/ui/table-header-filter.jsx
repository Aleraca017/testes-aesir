"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Filter, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ACCENT_STYLES = {
  blue: {
    triggerActive: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
    filterIconActive:
      "text-blue-600 dark:text-blue-400 fill-blue-600/20 dark:fill-blue-400/20",
    badge: "bg-blue-600 text-white",
    clearText: "text-blue-600 hover:underline dark:text-blue-400",
    inputRing: "focus:ring-blue-500",
    spinner: "text-blue-500",
    optionSelected: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
    checkboxChecked: "bg-blue-600 border-blue-600 text-white",
    checkIcon: "text-blue-600 dark:text-blue-400",
    chip: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25 hover:bg-blue-500/20",
  },
  red: {
    triggerActive: "bg-red-500/12 text-red-700 dark:text-red-300",
    filterIconActive:
      "text-red-600 dark:text-red-400 fill-red-600/20 dark:fill-red-400/20",
    badge: "bg-red-600 text-white",
    clearText: "text-red-600 hover:underline dark:text-red-400",
    inputRing: "focus:ring-red-500",
    spinner: "text-red-500",
    optionSelected: "bg-red-500/10 text-red-700 dark:text-red-300",
    checkboxChecked: "bg-red-600 border-red-600 text-white",
    checkIcon: "text-red-600 dark:text-red-400",
    chip: "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25 hover:bg-red-500/20",
  },
  emerald: {
    triggerActive: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    filterIconActive:
      "text-emerald-600 dark:text-emerald-400 fill-emerald-600/20 dark:fill-emerald-400/20",
    badge: "bg-emerald-600 text-white",
    clearText: "text-emerald-600 hover:underline dark:text-emerald-400",
    inputRing: "focus:ring-emerald-500",
    spinner: "text-emerald-500",
    optionSelected: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    checkboxChecked: "bg-emerald-600 border-emerald-600 text-white",
    checkIcon: "text-emerald-600 dark:text-emerald-400",
    chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20",
  },
};

function getAccent(accent) {
  return ACCENT_STYLES[accent] || ACCENT_STYLES.blue;
}

export function HeaderFilterPopover({
  label,
  active = false,
  activeCount = 0,
  widthClass = "w-72",
  popoverWidth = 288,
  align = "left",
  accent = "blue",
  onOpenChange,
  children,
}) {
  const styles = getAccent(accent);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const effectiveW = Math.min(popoverWidth, window.innerWidth - 24);
    const rawLeft =
      align === "center"
        ? rect.left + rect.width / 2 - effectiveW / 2
        : rect.left;
    const clampedLeft = Math.min(
      Math.max(rawLeft, 12),
      Math.max(12, window.innerWidth - effectiveW - 12)
    );
    return {
      top: rect.bottom + 6,
      left: clampedLeft,
    };
  }, [popoverWidth, align]);

  const closePopover = useCallback(() => {
    setOpen((prev) => {
      if (!prev) return prev;
      onOpenChange?.(false);
      return false;
    });
  }, [onOpenChange]);

  const handleToggle = () => {
    setOpen((prev) => {
      if (prev) {
        onOpenChange?.(false);
        return false;
      }
      const nextCoords = computeCoords();
      if (nextCoords) setCoords(nextCoords);
      onOpenChange?.(true);
      return true;
    });
  };

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(e) {
      if (
        triggerRef.current?.contains(e.target) ||
        popoverRef.current?.contains(e.target)
      ) {
        return;
      }
      closePopover();
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") closePopover();
    }

    function handlePositionUpdate() {
      const nextCoords = computeCoords();
      if (nextCoords) setCoords(nextCoords);
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handlePositionUpdate, true);
    window.addEventListener("resize", handlePositionUpdate);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handlePositionUpdate, true);
      window.removeEventListener("resize", handlePositionUpdate);
    };
  }, [open, computeCoords, closePopover]);

  return (
    <div
      className={cn(
        "inline-flex items-center",
        align === "center" && "justify-center"
      )}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        className={cn(
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-1 text-left text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer",
          align !== "center" && "-ml-1.5",
          active
            ? styles.triggerActive
            : open
            ? "bg-zinc-200/70 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
            : "text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100"
        )}
      >
        <span>{label}</span>
        <Filter
          className={cn(
            "h-3 w-3 shrink-0",
            active ? styles.filterIconActive : "opacity-60"
          )}
        />
        {activeCount > 0 && (
          <span
            className={cn(
              "inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold normal-case tracking-normal",
              styles.badge
            )}
          >
            {activeCount}
          </span>
        )}
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                }}
                className={cn(
                  "z-50 max-w-[calc(100vw-24px)] rounded-xl border border-zinc-200 bg-white/98 p-3 text-zinc-950 shadow-2xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/98 dark:text-zinc-50",
                  widthClass
                )}
              >
                {typeof children === "function"
                  ? children({ close: closePopover })
                  : children}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

export function ChecklistColumnBody({
  title,
  options = [],
  selectedValues = [],
  onToggleValue,
  onClear,
  searchable = false,
  searchPlaceholder = "Buscar...",
  loading = false,
  emptyText = "Nenhuma opção encontrada.",
  extraTopContent = null,
  accent = "blue",
}) {
  const styles = getAccent(accent);
  const [query, setQuery] = useState("");

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("pt-BR");
    if (!q) return options;
    return options.filter((opt) => {
      const labelMatch = String(opt.label || "")
        .toLocaleLowerCase("pt-BR")
        .includes(q);
      const descMatch = opt.description
        ? String(opt.description).toLocaleLowerCase("pt-BR").includes(q)
        : false;
      return labelMatch || descMatch;
    });
  }, [options, query]);

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  return (
    <div className="space-y-2.5 min-w-0">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
          {title}
        </span>
        {selectedValues.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className={cn(
              "text-[11px] font-medium shrink-0 cursor-pointer",
              styles.clearText
            )}
          >
            Limpar ({selectedValues.length})
          </button>
        )}
      </div>

      {extraTopContent}

      {searchable && (
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className={cn(
              "w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1",
              styles.inputRing
            )}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-500 dark:text-zinc-400">
            <Loader2 className={cn("h-4 w-4 animate-spin", styles.spinner)} />
            <span>Carregando opções...</span>
          </div>
        ) : filteredOptions.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
            {emptyText}
          </div>
        ) : (
          filteredOptions.map((opt) => {
            const checked = selectedSet.has(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onToggleValue(opt.value)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                  checked
                    ? cn(styles.optionSelected, "font-medium")
                    : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                )}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className={cn(
                      "h-3.5 w-3.5 rounded border flex items-center justify-center shrink-0 transition-colors",
                      checked
                        ? styles.checkboxChecked
                        : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    )}
                  >
                    {checked && <Check className="h-2.5 w-2.5" />}
                  </span>
                  {opt.color && (
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="truncate block">{opt.label}</span>
                    {opt.description && (
                      <span className="truncate block text-[10px] font-mono text-zinc-400 dark:text-zinc-500">
                        {opt.description}
                      </span>
                    )}
                  </div>
                </div>
                {typeof opt.count === "number" && (
                  <span className="text-[11px] text-zinc-400 shrink-0">
                    {opt.count}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function CheckboxHeaderFilterContent({
  onClose,
  accent = "blue",
  ...rest
}) {
  return (
    <div className="space-y-2.5">
      <ChecklistColumnBody accent={accent} {...rest} />
      <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 flex justify-end">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onClose}
          className="h-7 px-2.5 text-xs"
        >
          Fechar
        </Button>
      </div>
    </div>
  );
}

export function DualCheckboxHeaderFilterContent({
  left,
  right,
  onClearAll,
  onClose,
  accent = "blue",
}) {
  const styles = getAccent(accent);
  const totalSelected =
    (left.selectedValues?.length || 0) + (right.selectedValues?.length || 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-100 dark:divide-zinc-800/80">
        <div className="min-w-0">
          <ChecklistColumnBody accent={left.accent || accent} {...left} />
        </div>
        <div className="pt-3 sm:pt-0 sm:pl-4 min-w-0">
          <ChecklistColumnBody accent={right.accent || accent} {...right} />
        </div>
      </div>

      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
        {totalSelected > 0 ? (
          <button
            type="button"
            onClick={onClearAll}
            className={cn(
              "text-[11px] font-medium cursor-pointer",
              styles.clearText
            )}
          >
            Limpar ambos ({totalSelected})
          </button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onClose}
          className="h-7 px-2.5 text-xs"
        >
          Fechar
        </Button>
      </div>
    </div>
  );
}

export function SingleSelectHeaderFilterContent({
  title,
  options = [],
  selectedValue = "",
  onSelect,
  onClear,
  onClose,
  searchable = false,
  searchPlaceholder = "Buscar...",
  loading = false,
  emptyText = "Nenhuma opção encontrada.",
  extraTopContent = null,
  accent = "blue",
}) {
  const styles = getAccent(accent);
  const [query, setQuery] = useState("");

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("pt-BR");
    if (!q) return options;
    return options.filter((opt) => {
      const labelMatch = String(opt.label || "")
        .toLocaleLowerCase("pt-BR")
        .includes(q);
      const descMatch = opt.description
        ? String(opt.description).toLocaleLowerCase("pt-BR").includes(q)
        : false;
      return labelMatch || descMatch;
    });
  }, [options, query]);

  return (
    <div className="space-y-2.5 min-w-0">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
          {title}
        </span>
        {selectedValue && (
          <button
            type="button"
            onClick={onClear}
            className={cn(
              "text-[11px] font-medium shrink-0 cursor-pointer",
              styles.clearText
            )}
          >
            Limpar
          </button>
        )}
      </div>

      {extraTopContent}

      {searchable && (
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className={cn(
              "w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1",
              styles.inputRing
            )}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-500 dark:text-zinc-400">
            <Loader2 className={cn("h-4 w-4 animate-spin", styles.spinner)} />
            <span>Carregando opções...</span>
          </div>
        ) : filteredOptions.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
            {emptyText}
          </div>
        ) : (
          filteredOptions.map((opt) => {
            const selected = selectedValue === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSelect(selected ? "" : opt.value)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                  selected
                    ? cn(styles.optionSelected, "font-medium")
                    : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                )}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {opt.color && (
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{opt.label}</div>
                    {opt.description && (
                      <div className="truncate text-[10px] font-mono text-zinc-400 dark:text-zinc-500">
                        {opt.description}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {typeof opt.count === "number" && (
                    <span className="text-[11px] text-zinc-400">
                      {opt.count}
                    </span>
                  )}
                  {selected && (
                    <Check className={cn("h-3.5 w-3.5 shrink-0", styles.checkIcon)} />
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 flex justify-end">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onClose}
          className="h-7 px-2.5 text-xs"
        >
          Fechar
        </Button>
      </div>
    </div>
  );
}

export function TableFilterChip({
  children,
  onRemove,
  accent = "blue",
  variant = "accent",
  className,
}) {
  const styles = getAccent(accent);
  return (
    <button
      type="button"
      onClick={onRemove}
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] transition-colors cursor-pointer",
        variant === "neutral"
          ? "bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-700"
          : styles.chip,
        className
      )}
    >
      {children}
      <X className="h-3 w-3 shrink-0" />
    </button>
  );
}
