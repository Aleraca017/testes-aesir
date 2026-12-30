"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Check, Clock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PeriodCalendar } from "@/components/ui/period-calendar";
import { cn } from "@/lib/utils";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
import {
  formatDateBr,
  getTodayDateKeySaoPaulo,
  pad2,
  parseDateParts,
} from "@/lib/escalas-utils";

const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));

function getCurrentTimeSaoPaulo() {
  try {
    const parts = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const rawH = parts.find((p) => p.type === "hour")?.value;
    const h = rawH === "24" ? "00" : rawH;
    const m = parts.find((p) => p.type === "minute")?.value;
    if (h && m) return `${h.padStart(2, "0")}:${m.padStart(2, "0")}`;
  } catch {
    // Fallback local
  }
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function parseTimeParts(timeStr) {
  if (typeof timeStr !== "string") return { hour: "", minute: "" };
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return { hour: "", minute: "" };
  return { hour: match[1], minute: match[2] };
}

/**
 * Seletor unificado de Data e Hora 100% personalizado (PeriodCalendar + seletor de Hora/Minuto).
 */
export function DateTimeCalendarPicker({
  id,
  dateValue = "",
  timeValue = "",
  defaultMonthDate = "",
  onChangeDate,
  onChangeTime,
  title = "Selecionar data e hora",
  placeholder = "Selecionar data e hora...",
  accent = "emerald",
  disabled = false,
  invalid = false,
  align = "left",
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const hourListRef = useRef(null);
  const minuteListRef = useRef(null);

  const fallbackParts = useMemo(
    () => parseDateParts(defaultMonthDate),
    [defaultMonthDate]
  );

  const { hour: selectedHour, minute: selectedMinute } = useMemo(
    () => parseTimeParts(timeValue),
    [timeValue]
  );

  useEscapeToClose(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
    };
  }, [open]);

  // Centraliza suavemente a hora/minuto selecionados ao abrir o popover
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      if (hourListRef.current && selectedHour) {
        const el = hourListRef.current.querySelector(
          `[data-hour="${selectedHour}"]`
        );
        el?.scrollIntoView({ block: "center" });
      }
      if (minuteListRef.current && selectedMinute) {
        const el = minuteListRef.current.querySelector(
          `[data-minute="${selectedMinute}"]`
        );
        el?.scrollIntoView({ block: "center" });
      }
    }, 40);
    return () => clearTimeout(timer);
  }, [open, selectedHour, selectedMinute]);

  const handleSelectHour = (h) => {
    const min = selectedMinute || "00";
    onChangeTime?.(`${h}:${min}`);
  };

  const handleSelectMinute = (m) => {
    const hr = selectedHour || "00";
    onChangeTime?.(`${hr}:${m}`);
  };

  const handleNow = () => {
    onChangeDate?.(getTodayDateKeySaoPaulo());
    onChangeTime?.(getCurrentTimeSaoPaulo());
  };

  const handleClear = (e) => {
    e?.stopPropagation?.();
    onChangeDate?.("");
    onChangeTime?.("");
  };

  const hasAnyValue = Boolean(dateValue || timeValue);
  const isComplete = Boolean(dateValue && selectedHour && selectedMinute);

  const displayLabel = useMemo(() => {
    if (dateValue && timeValue) {
      return `${formatDateBr(dateValue)} às ${timeValue}`;
    }
    if (dateValue) {
      return `${formatDateBr(dateValue)} • selecione a hora`;
    }
    if (timeValue) {
      return `Selecione a data • ${timeValue}`;
    }
    return placeholder;
  }, [dateValue, timeValue, placeholder]);

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Trigger unificado */}
      <div className="flex items-center gap-1">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-md border bg-white px-3 text-xs font-medium transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-950/60",
            open && "ring-2 ring-emerald-500/40",
            invalid
              ? "border-red-500 text-red-700 dark:text-red-300"
              : isComplete
              ? "border-emerald-500/40 text-zinc-900 dark:text-zinc-100"
              : hasAnyValue
              ? "border-amber-500/40 text-zinc-800 dark:text-zinc-200"
              : "border-zinc-200 text-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
          )}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <CalendarDays
              className={cn(
                "h-4 w-4 shrink-0",
                invalid ? "text-red-500" : "text-emerald-500"
              )}
            />
            <span className="truncate">{displayLabel}</span>
          </span>

          <div className="flex items-center gap-1 shrink-0">
            {hasAnyValue && !disabled && (
              <span
                role="button"
                tabIndex={0}
                onClick={handleClear}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") handleClear(e);
                }}
                title="Limpar data e hora"
                className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <Clock className="h-3.5 w-3.5 text-zinc-400" />
          </div>
        </button>
      </div>

      {/* Popover unificado: Calendário (esquerda) + Seletor de Hora/Minuto (direita) */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className={cn(
              "absolute top-12 z-50 rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 overflow-hidden",
              align === "right" ? "right-0" : "left-0"
            )}
          >
            <div className="flex flex-col sm:flex-row">
              {/* Calendário personalizado */}
              <PeriodCalendar
                mode="single"
                accent={accent}
                title={title}
                value={dateValue}
                initialYear={fallbackParts?.year}
                initialMonth={fallbackParts?.monthIndex}
                onSelectDate={(d) => onChangeDate?.(d)}
                className="border-0 shadow-none rounded-none"
              />

              {/* Coluna personalizada de Horário (Hora + Minuto) */}
              <div className="flex flex-col border-t sm:border-t-0 sm:border-l border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 p-3 w-full sm:w-[164px]">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <Clock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Horário
                  </span>
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {selectedHour || "--"}:{selectedMinute || "--"}
                  </span>
                </div>

                {/* Colunas Hora | Minuto */}
                <div className="grid grid-cols-2 gap-1.5 pt-2 flex-1">
                  {/* Horas 00–23 */}
                  <div className="flex flex-col min-h-0">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-center text-zinc-400 pb-1">
                      Hora
                    </span>
                    <div
                      ref={hourListRef}
                      className="h-[224px] overflow-y-auto overscroll-contain pr-0.5 space-y-0.5"
                    >
                      {HOURS.map((h) => {
                        const active = selectedHour === h;
                        return (
                          <button
                            key={h}
                            type="button"
                            data-hour={h}
                            onClick={() => handleSelectHour(h)}
                            className={cn(
                              "w-full rounded-md py-1 text-center font-mono text-xs transition-colors cursor-pointer",
                              active
                                ? "bg-emerald-600 text-white font-bold shadow-xs dark:bg-emerald-500 dark:text-zinc-950"
                                : "text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                            )}
                          >
                            {h}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Minutos 00–59 */}
                  <div className="flex flex-col min-h-0">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-center text-zinc-400 pb-1">
                      Min
                    </span>
                    <div
                      ref={minuteListRef}
                      className="h-[224px] overflow-y-auto overscroll-contain pr-0.5 space-y-0.5"
                    >
                      {MINUTES.map((m) => {
                        const active = selectedMinute === m;
                        const isQuarter =
                          m === "00" || m === "15" || m === "30" || m === "45";
                        return (
                          <button
                            key={m}
                            type="button"
                            data-minute={m}
                            onClick={() => handleSelectMinute(m)}
                            className={cn(
                              "w-full rounded-md py-1 text-center font-mono text-xs transition-colors cursor-pointer",
                              active
                                ? "bg-emerald-600 text-white font-bold shadow-xs dark:bg-emerald-500 dark:text-zinc-950"
                                : isQuarter
                                ? "font-semibold text-zinc-900 hover:bg-zinc-200/70 dark:text-zinc-100 dark:hover:bg-zinc-800"
                                : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
                            )}
                          >
                            {m}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Rodapé unificado */}
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 px-3 py-2">
              <button
                type="button"
                onClick={handleNow}
                className="text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400 cursor-pointer"
              >
                Agora
              </button>

              <div className="flex items-center gap-1.5">
                {hasAnyValue && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleClear}
                    className="h-7 px-2 text-xs"
                  >
                    Limpar
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setOpen(false)}
                  className="h-7 px-3 text-xs bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Check className="h-3 w-3 mr-1" />
                  OK
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
