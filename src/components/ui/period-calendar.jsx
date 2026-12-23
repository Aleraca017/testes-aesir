"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  formatDateBr,
  parseDateParts,
  toDateKey,
} from "@/lib/escalas-utils";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const MESES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function diffDaysInclusive(inicioKey, fimKey) {
  const a = parseDateParts(inicioKey);
  const b = parseDateParts(fimKey);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.year, a.monthIndex, a.day);
  const utcB = Date.UTC(b.year, b.monthIndex, b.day);
  if (utcB < utcA) return 0;
  return Math.round((utcB - utcA) / 86400000) + 1;
}

const ACCENT_STYLES = {
  emerald: {
    icon: "text-emerald-600 dark:text-emerald-400",
    selected:
      "bg-emerald-600 text-white font-semibold shadow-xs dark:bg-emerald-500 dark:text-zinc-950",
    inRange:
      "bg-emerald-500/15 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
    inRangeHover: "hover:bg-emerald-500/25",
    rangeStart:
      "bg-gradient-to-r from-transparent via-emerald-500/15 to-emerald-500/15 rounded-l-lg dark:via-emerald-500/20 dark:to-emerald-500/20",
    rangeEnd:
      "bg-gradient-to-l from-transparent via-emerald-500/15 to-emerald-500/15 rounded-r-lg dark:via-emerald-500/20 dark:to-emerald-500/20",
    todayRing: "ring-1 ring-zinc-400 dark:ring-zinc-600",
  },
  red: {
    icon: "text-red-600 dark:text-red-400",
    selected:
      "bg-red-600 text-white font-semibold shadow-xs hover:bg-red-700 dark:bg-red-600 dark:text-white dark:hover:bg-red-500",
    inRange:
      "bg-red-500/15 text-red-900 dark:bg-red-500/20 dark:text-red-100",
    inRangeHover: "hover:bg-red-500/25",
    rangeStart:
      "bg-gradient-to-r from-transparent via-red-500/15 to-red-500/15 rounded-l-lg dark:via-red-500/20 dark:to-red-500/20",
    rangeEnd:
      "bg-gradient-to-l from-transparent via-red-500/15 to-red-500/15 rounded-r-lg dark:via-red-500/20 dark:to-red-500/20",
    todayRing: "ring-1 ring-red-500/50 dark:ring-red-400/50",
  },
  blue: {
    icon: "text-blue-600 dark:text-blue-400",
    selected:
      "bg-blue-600 text-white font-semibold shadow-xs hover:bg-blue-700 dark:bg-blue-600 dark:text-white",
    inRange:
      "bg-blue-500/15 text-blue-900 dark:bg-blue-500/20 dark:text-blue-100",
    inRangeHover: "hover:bg-blue-500/25",
    rangeStart:
      "bg-gradient-to-r from-transparent via-blue-500/15 to-blue-500/15 rounded-l-lg dark:via-blue-500/20 dark:to-blue-500/20",
    rangeEnd:
      "bg-gradient-to-l from-transparent via-blue-500/15 to-blue-500/15 rounded-r-lg dark:via-blue-500/20 dark:to-blue-500/20",
    todayRing: "ring-1 ring-blue-500/50 dark:ring-blue-400/50",
  },
  amber: {
    icon: "text-amber-600 dark:text-amber-400",
    selected:
      "bg-amber-600 text-white font-semibold shadow-xs hover:bg-amber-700 dark:bg-amber-500 dark:text-zinc-950",
    inRange:
      "bg-amber-500/15 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
    inRangeHover: "hover:bg-amber-500/25",
    rangeStart:
      "bg-gradient-to-r from-transparent via-amber-500/15 to-amber-500/15 rounded-l-lg dark:via-amber-500/20 dark:to-amber-500/20",
    rangeEnd:
      "bg-gradient-to-l from-transparent via-amber-500/15 to-amber-500/15 rounded-r-lg dark:via-amber-500/20 dark:to-amber-500/20",
    todayRing: "ring-1 ring-amber-500/50 dark:ring-amber-400/50",
  },
};

/**
 * Calendário personalizado para seleção de intervalo (mode="range")
 * ou data única (mode="single") sem inputs nativos.
 */
export function PeriodCalendar({
  mode = "range",
  accent = "emerald",
  title,
  value = "",
  initialYear,
  initialMonth,
  inicio,
  fim,
  maxDays = 62,
  hasActivePeriod = false,
  onSelectDate,
  onSelectRange,
  onApply,
  onClear,
  onClose,
  onExceedMaxDays,
  className,
}) {
  const isSingleMode = mode === "single";
  const palette = ACCENT_STYLES[accent] || ACCENT_STYLES.emerald;
  const headerTitle =
    title || (isSingleMode ? "Selecionar data" : "Selecionar período");

  const hoje = useMemo(() => new Date(), []);
  const hojeKey = useMemo(
    () => toDateKey(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()),
    [hoje]
  );

  const initialDateStr = isSingleMode ? value : inicio;
  const startParts = parseDateParts(initialDateStr);
  const [viewYear, setViewYear] = useState(
    () => startParts?.year ?? initialYear ?? hoje.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState(
    () => startParts?.monthIndex ?? initialMonth ?? hoje.getMonth()
  );
  const [hoverKey, setHoverKey] = useState(null);

  const isSelectingEnd = !isSingleMode && Boolean(inicio && !fim);

  const cells = useMemo(() => {
    const firstWeekDay = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevLastDay = new Date(viewYear, viewMonth, 0).getDate();

    const list = [];
    for (let i = firstWeekDay - 1; i >= 0; i--) {
      const day = prevLastDay - i;
      const dt = new Date(viewYear, viewMonth - 1, day);
      list.push({
        isCurrentMonth: false,
        day,
        dateKey: toDateKey(dt.getFullYear(), dt.getMonth(), day),
      });
    }

    for (let day = 1; day <= totalDays; day++) {
      list.push({
        isCurrentMonth: true,
        day,
        dateKey: toDateKey(viewYear, viewMonth, day),
      });
    }

    const rem = list.length % 7;
    if (rem !== 0) {
      for (let i = 1; i <= 7 - rem; i++) {
        const dt = new Date(viewYear, viewMonth + 1, i);
        list.push({
          isCurrentMonth: false,
          day: i,
          dateKey: toDateKey(dt.getFullYear(), dt.getMonth(), i),
        });
      }
    }

    return list;
  }, [viewYear, viewMonth]);

  const previewRange = useMemo(() => {
    if (isSingleMode) {
      return value ? { start: value, end: value } : null;
    }
    if (inicio && fim) {
      return inicio <= fim
        ? { start: inicio, end: fim }
        : { start: fim, end: inicio };
    }
    if (inicio && hoverKey) {
      return inicio <= hoverKey
        ? { start: inicio, end: hoverKey }
        : { start: hoverKey, end: inicio };
    }
    if (inicio) {
      return { start: inicio, end: inicio };
    }
    return null;
  }, [isSingleMode, value, inicio, fim, hoverKey]);

  const totalDiasSelecionados = useMemo(() => {
    if (isSingleMode) return value ? 1 : 0;
    if (inicio && fim) return diffDaysInclusive(inicio, fim);
    if (inicio && hoverKey && isSelectingEnd) {
      const a = inicio <= hoverKey ? inicio : hoverKey;
      const b = inicio <= hoverKey ? hoverKey : inicio;
      return diffDaysInclusive(a, b);
    }
    return inicio ? 1 : 0;
  }, [isSingleMode, value, inicio, fim, hoverKey, isSelectingEnd]);

  const excedeLimite =
    !isSingleMode && maxDays > 0 && totalDiasSelecionados > maxDays;

  const navegarMes = (delta) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleDayClick = (dateKey) => {
    if (isSingleMode) {
      onSelectDate?.(dateKey);
      return;
    }

    if (!inicio || (inicio && fim)) {
      onSelectRange?.({ inicio: dateKey, fim: "" });
      setHoverKey(null);
      return;
    }

    const rangeStart = inicio <= dateKey ? inicio : dateKey;
    const rangeEnd = inicio <= dateKey ? dateKey : inicio;
    const total = diffDaysInclusive(rangeStart, rangeEnd);

    if (maxDays > 0 && total > maxDays) {
      onExceedMaxDays?.(maxDays);
      return;
    }

    onSelectRange?.({ inicio: rangeStart, fim: rangeEnd });
    setHoverKey(null);
  };

  return (
    <div
      className={cn(
        "w-[310px] rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950 space-y-3",
        className
      )}
    >
      {/* Cabeçalho */}
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          <CalendarDays className={`h-3.5 w-3.5 ${palette.icon}`} />
          {headerTitle}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar calendário"
            className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Navegação do mês no calendário */}
      <div className="flex items-center justify-between rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-1.5 py-1 dark:border-zinc-800 dark:bg-zinc-900/60">
        <button
          type="button"
          onClick={() => navegarMes(-1)}
          aria-label="Mês anterior"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {MESES_PT[viewMonth]} de {viewYear}
        </span>
        <button
          type="button"
          onClick={() => navegarMes(1)}
          aria-label="Próximo mês"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Grade personalizada */}
      <div
        className="space-y-1"
        onMouseLeave={() => {
          if (isSelectingEnd) setHoverKey(null);
        }}
      >
        <div className="grid grid-cols-7 gap-0.5">
          {DIAS_SEMANA.map((d) => (
            <div
              key={d}
              className="py-1 text-center text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500"
            >
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-0.5">
          {cells.map((cell) => {
            const { dateKey, day, isCurrentMonth } = cell;
            const isStart = Boolean(
              previewRange && dateKey === previewRange.start
            );
            const isEnd = Boolean(previewRange && dateKey === previewRange.end);
            const isInRange =
              !isSingleMode &&
              Boolean(
                previewRange &&
                  dateKey > previewRange.start &&
                  dateKey < previewRange.end
              );
            const isToday = dateKey === hojeKey;
            const isEndpoint = isStart || isEnd;

            const rangeBg = isInRange
              ? excedeLimite
                ? "bg-rose-500/15 text-rose-800 dark:text-rose-200"
                : palette.inRange
              : isEndpoint &&
                !isSingleMode &&
                previewRange &&
                previewRange.start !== previewRange.end
              ? isStart
                ? excedeLimite
                  ? "bg-gradient-to-r from-transparent via-rose-500/15 to-rose-500/15 rounded-l-lg"
                  : palette.rangeStart
                : excedeLimite
                ? "bg-gradient-to-l from-transparent via-rose-500/15 to-rose-500/15 rounded-r-lg"
                : palette.rangeEnd
              : "";

            return (
              <div
                key={dateKey}
                className={`flex items-center justify-center py-0.5 ${rangeBg}`}
              >
                <button
                  type="button"
                  onMouseEnter={() => {
                    if (isSelectingEnd) setHoverKey(dateKey);
                  }}
                  onClick={() => handleDayClick(dateKey)}
                  aria-pressed={isEndpoint}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isEndpoint
                      ? excedeLimite
                        ? "bg-rose-600 text-white font-semibold shadow-xs"
                        : palette.selected
                      : isInRange
                      ? palette.inRangeHover
                      : isCurrentMonth
                      ? "text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      : "text-zinc-400 hover:bg-zinc-100/70 dark:text-zinc-600 dark:hover:bg-zinc-900"
                  } ${isToday && !isEndpoint ? palette.todayRing : ""}`}
                >
                  {day}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Resumo visual + ações */}
      {isSingleMode ? (
        <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => {
              setViewYear(hoje.getFullYear());
              setViewMonth(hoje.getMonth());
              onSelectDate?.(hojeKey);
            }}
            className="text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
          >
            Hoje ({formatDateBr(hojeKey)})
          </button>

          {value && onClear && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClear}
              className="h-7 px-2 text-xs"
            >
              Limpar
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/80 px-2.5 py-2 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/50">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">
                Início:{" "}
                <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {inicio ? formatDateBr(inicio) : "Clique no 1º dia"}
                </strong>
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                Fim:{" "}
                <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {fim
                    ? formatDateBr(fim)
                    : isSelectingEnd
                    ? "Clique no último dia"
                    : "—"}
                </strong>
              </span>
            </div>

            <p
              className={`mt-1 text-[10px] font-medium ${
                excedeLimite
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              {excedeLimite
                ? `Limite máximo de ${maxDays} dias (${totalDiasSelecionados} selecionados).`
                : inicio && fim
                ? `${totalDiasSelecionados} ${
                    totalDiasSelecionados === 1
                      ? "dia selecionado"
                      : "dias selecionados"
                  }`
                : isSelectingEnd
                ? "Selecione a data final no calendário acima."
                : "Selecione a data inicial no calendário acima."}
            </p>
          </div>

          <div className="flex items-center justify-end gap-2">
            {(hasActivePeriod || inicio) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onClear}
                className="h-7 px-2 text-xs"
              >
                Limpar
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!inicio || !fim || excedeLimite}
              onClick={() => onApply?.({ inicio, fim })}
              className="h-7 px-3 text-xs"
            >
              Aplicar
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
