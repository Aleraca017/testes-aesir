"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Inbox, MousePointerClick } from "lucide-react";
import { cn } from "@/lib/utils";

export const SENTIMENT_COLORS = {
  POSITIVO: "#10b981",
  NEUTRO: "#94a3b8",
  NEGATIVO: "#ef4444",
};

export const SERIES_PALETTE = [
  "#3b82f6",
  "#8b5cf6",
  "#f59e0b",
  "#10b981",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#6366f1",
];

export function ChartTotalBadge({ total = 0, suffix = "menções" }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 shrink-0">
      <span className="text-zinc-500 dark:text-zinc-400 font-normal">Total:</span>
      <span>{total}</span>
      {suffix && (
        <span className="text-zinc-500 dark:text-zinc-400 font-normal">
          {suffix}
        </span>
      )}
    </span>
  );
}

export function ChartEmptyState({
  message = "Sem dados para os filtros selecionados.",
}) {
  return (
    <div className="flex flex-col items-center justify-center h-56 text-center gap-2 px-4">
      <div className="h-10 w-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
        <Inbox className="h-5 w-5 text-zinc-400 dark:text-zinc-500" />
      </div>
      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs">
        {message}
      </p>
    </div>
  );
}

export function ChartModeToggle({ value, onChange, options }) {
  return (
    <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/80 p-0.5 shrink-0">
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            title={opt.label}
            className={cn(
              "inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer",
              active
                ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-2xs"
                : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
            )}
          >
            {Icon && <Icon className="h-3 w-3" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Gráfico de barras agrupadas para comparação de Sentimento (Positivo, Neutro, Negativo)
 * Suporta legenda clicável + clique nas barras para explorar publicações (onSelectBar)
 */
export function GroupedSentimentBarChart({
  data = [],
  emptyMessage,
  onSelectBar,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [hiddenSentiments, setHiddenSentiments] = useState({});

  const totalsBySentiment = useMemo(() => {
    let pos = 0;
    let neu = 0;
    let neg = 0;
    for (const row of data) {
      pos += row.positivo || 0;
      neu += row.neutro || 0;
      neg += row.negativo || 0;
    }
    return { POSITIVO: pos, NEUTRO: neu, NEGATIVO: neg };
  }, [data]);

  const maxVal = useMemo(() => {
    let m = 0;
    for (const row of data) {
      if (!hiddenSentiments.POSITIVO) m = Math.max(m, row.positivo || 0);
      if (!hiddenSentiments.NEUTRO) m = Math.max(m, row.neutro || 0);
      if (!hiddenSentiments.NEGATIVO) m = Math.max(m, row.negativo || 0);
    }
    return Math.max(m, 1);
  }, [data, hiddenSentiments]);

  const hasAnyValue =
    totalsBySentiment.POSITIVO +
      totalsBySentiment.NEUTRO +
      totalsBySentiment.NEGATIVO >
    0;

  const toggleSentiment = (key) => {
    setHiddenSentiments((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (data.length === 0 || !hasAnyValue) {
    return <ChartEmptyState message={emptyMessage} />;
  }

  const legendItems = [
    {
      key: "POSITIVO",
      label: "Positivo",
      color: SENTIMENT_COLORS.POSITIVO,
      count: totalsBySentiment.POSITIVO,
    },
    {
      key: "NEUTRO",
      label: "Neutro",
      color: SENTIMENT_COLORS.NEUTRO,
      count: totalsBySentiment.NEUTRO,
    },
    {
      key: "NEGATIVO",
      label: "Negativo",
      color: SENTIMENT_COLORS.NEGATIVO,
      count: totalsBySentiment.NEGATIVO,
    },
  ];

  return (
    <div className="space-y-3">
      {/* Legenda clicável + dica de clique */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        {onSelectBar ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500">
            <MousePointerClick className="h-3 w-3" />
            Clique em uma barra para ver as publicações
          </span>
        ) : (
          <span />
        )}

        <div className="flex flex-wrap items-center gap-2">
          {legendItems.map((leg) => {
            const isHidden = Boolean(hiddenSentiments[leg.key]);
            return (
              <button
                key={leg.key}
                type="button"
                onClick={() => toggleSentiment(leg.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs transition-all cursor-pointer",
                  isHidden
                    ? "opacity-40 border-zinc-200 dark:border-zinc-800 text-zinc-400"
                    : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200"
                )}
              >
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: leg.color }}
                />
                <span>{leg.label}</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {leg.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Área das barras */}
      <div className="relative pt-6 pb-2">
        <div
          className="grid gap-3 border-b border-zinc-200 dark:border-zinc-800 px-2"
          style={{
            gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))`,
          }}
        >
          {data.map((row, idx) => {
            const pos = hiddenSentiments.POSITIVO ? 0 : row.positivo || 0;
            const neu = hiddenSentiments.NEUTRO ? 0 : row.neutro || 0;
            const neg = hiddenSentiments.NEGATIVO ? 0 : row.negativo || 0;
            const total = pos + neu + neg;

            const posPx = pos > 0 ? Math.max(Math.round((pos / maxVal) * 168), 6) : 0;
            const neuPx = neu > 0 ? Math.max(Math.round((neu / maxVal) * 168), 6) : 0;
            const negPx = neg > 0 ? Math.max(Math.round((neg / maxVal) * 168), 6) : 0;
            const isHovered = hoveredIdx === idx;

            return (
              <div
                key={row.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => total > 0 && onSelectBar?.(row, null)}
                className={cn(
                  "relative flex flex-col items-center justify-end h-44 rounded-t-lg transition-colors",
                  total > 0 && onSelectBar && "cursor-pointer",
                  isHovered && "bg-zinc-100/70 dark:bg-zinc-900/60"
                )}
              >
                {isHovered && (
                  <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 z-30 w-44 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md p-2.5 text-[11px] shadow-xl">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate mb-1">
                      {row.label}
                    </p>
                    <div className="space-y-0.5">
                      {!hiddenSentiments.POSITIVO && (
                        <p className="flex justify-between text-emerald-600 dark:text-emerald-400">
                          <span>Positivo:</span>
                          <strong>{row.positivo || 0}</strong>
                        </p>
                      )}
                      {!hiddenSentiments.NEUTRO && (
                        <p className="flex justify-between text-zinc-600 dark:text-zinc-300">
                          <span>Neutro:</span>
                          <strong>{row.neutro || 0}</strong>
                        </p>
                      )}
                      {!hiddenSentiments.NEGATIVO && (
                        <p className="flex justify-between text-red-600 dark:text-red-400">
                          <span>Negativo:</span>
                          <strong>{row.negativo || 0}</strong>
                        </p>
                      )}
                      <p className="flex justify-between pt-1 mt-1 border-t border-zinc-100 dark:border-zinc-800 text-zinc-500">
                        <span>Total visível:</span>
                        <strong>{total}</strong>
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-end justify-center gap-1.5 w-full h-44 px-1">
                  {!hiddenSentiments.POSITIVO && (
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: posPx }}
                      transition={{ duration: 0.3 }}
                      onClick={(e) => {
                        if (pos > 0 && onSelectBar) {
                          e.stopPropagation();
                          onSelectBar(row, "POSITIVO");
                        }
                      }}
                      className="w-full max-w-5 rounded-t-sm bg-emerald-500 hover:brightness-110"
                    />
                  )}
                  {!hiddenSentiments.NEUTRO && (
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: neuPx }}
                      transition={{ duration: 0.3, delay: 0.03 }}
                      onClick={(e) => {
                        if (neu > 0 && onSelectBar) {
                          e.stopPropagation();
                          onSelectBar(row, "NEUTRO");
                        }
                      }}
                      className="w-full max-w-5 rounded-t-sm bg-slate-400 dark:bg-slate-500 hover:brightness-110"
                    />
                  )}
                  {!hiddenSentiments.NEGATIVO && (
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: negPx }}
                      transition={{ duration: 0.3, delay: 0.06 }}
                      onClick={(e) => {
                        if (neg > 0 && onSelectBar) {
                          e.stopPropagation();
                          onSelectBar(row, "NEGATIVO");
                        }
                      }}
                      className="w-full max-w-5 rounded-t-sm bg-red-500 hover:brightness-110"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Rótulos do eixo X */}
        <div
          className="grid gap-2 pt-2 px-2"
          style={{
            gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))`,
          }}
        >
          {data.map((row) => {
            const rowTotal =
              (hiddenSentiments.POSITIVO ? 0 : row.positivo || 0) +
              (hiddenSentiments.NEUTRO ? 0 : row.neutro || 0) +
              (hiddenSentiments.NEGATIVO ? 0 : row.negativo || 0);
            return (
              <button
                key={row.label}
                type="button"
                onClick={() => rowTotal > 0 && onSelectBar?.(row, null)}
                className={cn(
                  "text-center min-w-0",
                  rowTotal > 0 && onSelectBar && "cursor-pointer hover:opacity-80"
                )}
              >
                <p
                  title={row.label}
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate"
                >
                  {row.label}
                </p>
                <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                  {rowTotal} {rowTotal === 1 ? "menção" : "menções"}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Gráfico de Rosca (Donut) interativo para Top 5 Fontes
 */
export function DonutSourcesChart({ data = [], emptyMessage, onSelectSource }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const total = useMemo(
    () => data.reduce((acc, item) => acc + (item.value || 0), 0),
    [data]
  );

  const segments = useMemo(() => {
    if (total <= 0) return [];
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    return data.reduce((acc, item, idx) => {
      const prevCumulative =
        acc.length > 0 ? acc[acc.length - 1].nextCumulative : 0;
      const pct = (item.value || 0) / total;
      const dash = pct * circumference;
      acc.push({
        ...item,
        color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
        pct,
        dash,
        circumference,
        offset: -prevCumulative * circumference,
        nextCumulative: prevCumulative + pct,
      });
      return acc;
    }, []);
  }, [data, total]);

  if (data.length === 0 || total === 0) {
    return <ChartEmptyState message={emptyMessage} />;
  }

  const activeSeg = hoveredIdx !== null ? segments[hoveredIdx] : null;

  return (
    <div className="space-y-2">
      {onSelectSource && (
        <p className="inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500">
          <MousePointerClick className="h-3 w-3" />
          Clique em uma fonte para inspecionar ou filtrar
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center py-1">
        <div className="sm:col-span-5 flex items-center justify-center">
          <div className="relative h-44 w-44 flex items-center justify-center">
            <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90">
              <circle
                cx="75"
                cy="75"
                r="58"
                fill="transparent"
                stroke="currentColor"
                strokeWidth="18"
                className="text-zinc-100 dark:text-zinc-900"
              />
              {segments.map((seg, idx) => (
                <motion.circle
                  key={seg.label}
                  cx="75"
                  cy="75"
                  r="58"
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth={hoveredIdx === idx ? 22 : 18}
                  strokeDasharray={`${seg.dash} ${seg.circumference}`}
                  strokeDashoffset={seg.offset}
                  initial={{ opacity: 0 }}
                  animate={{
                    opacity: hoveredIdx === null || hoveredIdx === idx ? 1 : 0.45,
                  }}
                  transition={{ duration: 0.2 }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onSelectSource?.(seg)}
                  className="cursor-pointer transition-all"
                />
              ))}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              <span className="text-xl font-bold text-zinc-900 dark:text-zinc-50 leading-none">
                {activeSeg ? activeSeg.value : total}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[96px] mt-1">
                {activeSeg
                  ? `${Math.round(activeSeg.pct * 100)}% do Top 5`
                  : "Total Top 5"}
              </span>
            </div>
          </div>
        </div>

        <div className="sm:col-span-7 space-y-2">
          {segments.map((seg, idx) => (
            <button
              key={seg.label}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectSource?.(seg)}
              className={cn(
                "w-full p-2 rounded-lg border text-left transition-colors cursor-pointer",
                hoveredIdx === idx
                  ? "border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/70"
                  : "border-transparent hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
              )}
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                    {seg.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {seg.value}
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 w-10 text-right">
                    {Math.round(seg.pct * 100)}%
                  </span>
                </div>
              </div>
              <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(Math.round(seg.pct * 100), 2)}%`,
                    backgroundColor: seg.color,
                  }}
                />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Gráfico Temporal Multi-Séries em SVG (suporta mode="line" e mode="bar")
 * Renderiza ambos os modos em SVG para precisão matemática de alturas, eixos e cliques!
 */
export function MultiSeriesTimeChart({
  buckets = [],
  series = [],
  mode = "line",
  emptyMessage,
  onSelectBucket,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [hiddenSeries, setHiddenSeries] = useState({});

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenSeries[s.key]),
    [series, hiddenSeries]
  );

  const seriesTotals = useMemo(() => {
    const map = {};
    for (const s of series) {
      let sum = 0;
      for (const b of buckets) {
        sum += b.values?.[s.key] || 0;
      }
      map[s.key] = sum;
    }
    return map;
  }, [buckets, series]);

  const maxValue = useMemo(() => {
    let m = 0;
    for (const b of buckets) {
      for (const s of visibleSeries) {
        m = Math.max(m, b.values?.[s.key] || 0);
      }
    }
    return Math.max(m, 1);
  }, [buckets, visibleSeries]);

  const totalPointsValue = useMemo(() => {
    let sum = 0;
    for (const s of series) {
      sum += seriesTotals[s.key] || 0;
    }
    return sum;
  }, [series, seriesTotals]);

  const toggleSeries = (key) => {
    setHiddenSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (buckets.length === 0 || series.length === 0 || totalPointsValue === 0) {
    return <ChartEmptyState message={emptyMessage} />;
  }

  const svgWidth = 760;
  const svgHeight = 220;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const slotW = plotW / Math.max(buckets.length, 1);

  const getLineX = (idx) => {
    if (buckets.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (buckets.length - 1)) * plotW;
  };

  const getBarCenterX = (idx) => padLeft + idx * slotW + slotW / 2;

  const getX = (idx) => (mode === "bar" ? getBarCenterX(idx) : getLineX(idx));

  const getY = (val) => {
    const ratio = Math.min(Math.max(val / maxValue, 0), 1);
    return padTop + plotH - ratio * plotH;
  };

  const yTicks = Array.from(new Set([0, Math.ceil(maxValue / 2), maxValue]));
  const labelStep = Math.max(1, Math.ceil(buckets.length / 8));
  const hoveredBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      {/* Legenda interativa com totais por série */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {series.map((s) => {
            const isHidden = Boolean(hiddenSeries[s.key]);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleSeries(s.key)}
                title={isHidden ? "Clique para exibir série" : "Clique para ocultar série"}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-all cursor-pointer",
                  isHidden
                    ? "opacity-40 border-zinc-200 dark:border-zinc-800 text-zinc-400"
                    : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200"
                )}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="truncate max-w-[140px]">{s.label}</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {seriesTotals[s.key] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {onSelectBucket && (
          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500">
            <MousePointerClick className="h-3 w-3" />
            Clique em um período para ver as publicações
          </span>
        )}
      </div>

      {/* Área do gráfico SVG unificado (Linhas e Barras) */}
      <div className="relative w-full">
        {hoveredBucket && (
          <div className="pointer-events-none absolute top-1 right-2 z-20 min-w-44 max-w-60 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md p-2.5 text-[11px] shadow-xl">
            <p className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
              {hoveredBucket.fullLabel || hoveredBucket.label}
            </p>
            <div className="space-y-0.5">
              {visibleSeries.map((s) => (
                <div
                  key={s.key}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 truncate">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="truncate">{s.label}</span>
                  </span>
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {hoveredBucket.values?.[s.key] || 0}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        )}

        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-56 overflow-visible"
        >
          {/* Linhas de grade Y */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={`ytick-${tick}`}>
                <line
                  x1={padLeft}
                  x2={svgWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeDasharray={tick === 0 ? undefined : "3 3"}
                  className="text-zinc-200 dark:text-zinc-800"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-zinc-400 dark:fill-zinc-500 text-[10px]"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {mode === "line" ? (
            <>
              {/* Guia vertical no hover */}
              {hoveredIdx !== null && (
                <line
                  x1={getLineX(hoveredIdx)}
                  x2={getLineX(hoveredIdx)}
                  y1={padTop}
                  y2={padTop + plotH}
                  stroke="currentColor"
                  strokeDasharray="2 2"
                  className="text-zinc-400 dark:text-zinc-600"
                />
              )}

              {/* Séries em linha */}
              {visibleSeries.map((s) => {
                const points = buckets
                  .map((b, i) => `${getLineX(i)},${getY(b.values?.[s.key] || 0)}`)
                  .join(" ");

                return (
                  <g key={s.key}>
                    <polyline
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={points}
                    />
                    {buckets.map((b, i) => {
                      const val = b.values?.[s.key] || 0;
                      if (val === 0 && hoveredIdx !== i && buckets.length > 14) {
                        return null;
                      }
                      return (
                        <circle
                          key={`${s.key}-${b.key}`}
                          cx={getLineX(i)}
                          cy={getY(val)}
                          r={hoveredIdx === i ? 4.8 : 3}
                          fill={s.color}
                          className="transition-all"
                        />
                      );
                    })}
                  </g>
                );
              })}
            </>
          ) : (
            <>
              {/* Destaque de fundo da coluna no hover */}
              {hoveredIdx !== null && (
                <rect
                  x={padLeft + hoveredIdx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  rx="4"
                  className="fill-zinc-100/80 dark:fill-zinc-900/70"
                />
              )}

              {/* Séries em Barras Agrupadas em SVG */}
              {buckets.map((b, bIdx) => {
                const groupPadding = Math.min(slotW * 0.18, 10);
                const usableW = Math.max(slotW - groupPadding * 2, 4);
                const seriesCount = Math.max(visibleSeries.length, 1);
                const gap = seriesCount > 1 ? Math.min(2, usableW * 0.08) : 0;
                const rawBarW =
                  (usableW - gap * (seriesCount - 1)) / seriesCount;
                const barW = Math.min(Math.max(rawBarW, 2), 22);
                const totalGroupW =
                  barW * seriesCount + gap * (seriesCount - 1);
                const startX = getBarCenterX(bIdx) - totalGroupW / 2;

                return (
                  <g key={`bars-${b.key}`}>
                    {visibleSeries.map((s, sIdx) => {
                      const val = b.values?.[s.key] || 0;
                      if (val <= 0) return null;
                      const barY = getY(val);
                      const barH = Math.max(padTop + plotH - barY, 3);
                      const barX = startX + sIdx * (barW + gap);

                      return (
                        <rect
                          key={`${b.key}-${s.key}`}
                          x={barX}
                          y={padTop + plotH - barH}
                          width={barW}
                          height={barH}
                          rx={Math.min(barW / 2, 3)}
                          fill={s.color}
                          opacity={
                            hoveredIdx === null || hoveredIdx === bIdx ? 1 : 0.72
                          }
                          onClick={(e) => {
                            if (onSelectBucket) {
                              e.stopPropagation();
                              onSelectBucket(b, s.key);
                            }
                          }}
                          className={cn(
                            "transition-opacity",
                            onSelectBucket && "cursor-pointer"
                          )}
                        />
                      );
                    })}
                  </g>
                );
              })}
            </>
          )}

          {/* Rótulos X */}
          {buckets.map((b, i) => {
            if (i % labelStep !== 0 && i !== buckets.length - 1) return null;
            return (
              <text
                key={`xlabel-${b.key}`}
                x={getX(i)}
                y={svgHeight - 8}
                textAnchor="middle"
                className="fill-zinc-500 dark:fill-zinc-400 text-[10px]"
              >
                {b.label}
              </text>
            );
          })}

          {/* Zonas interativas de hover e clique por bucket */}
          {buckets.map((b, i) => {
            const x =
              mode === "bar"
                ? padLeft + i * slotW
                : buckets.length <= 1
                ? padLeft
                : Math.max(padLeft, getLineX(i) - slotW / 2);

            const bucketSum = visibleSeries.reduce(
              (acc, s) => acc + (b.values?.[s.key] || 0),
              0
            );

            return (
              <rect
                key={`hit-${b.key}`}
                x={x}
                y={padTop}
                width={buckets.length <= 1 ? plotW : slotW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => {
                  if (bucketSum > 0 && onSelectBucket) {
                    onSelectBucket(b, null);
                  }
                }}
                className={cn(
                  bucketSum > 0 && onSelectBucket
                    ? "cursor-pointer"
                    : "cursor-crosshair"
                )}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Gráfico Radar interativo para distribuição de Keywords / Assuntos
 */
export function KeywordRadarChart({ items = [], emptyMessage, onSelectItem }) {
  const maxValue = useMemo(() => {
    let m = 0;
    for (const it of items) m = Math.max(m, it.value || 0);
    return Math.max(m, 1);
  }, [items]);

  const hasData = useMemo(
    () => items.length >= 3 && items.some((i) => (i.value || 0) > 0),
    [items]
  );

  if (!hasData) {
    return (
      <ChartEmptyState
        message={
          items.length > 0 && items.length < 3
            ? "O modo Radar requer ao menos 3 termos com dados (use Linhas ou Barras para menos itens)."
            : emptyMessage
        }
      />
    );
  }

  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 84;
  const levels = [0.25, 0.5, 0.75, 1];

  const getCoords = (idx, ratio) => {
    const angle = (Math.PI * 2 * idx) / items.length - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  const polygonPoints = items
    .map((it, idx) => {
      const r = Math.min(Math.max((it.value || 0) / maxValue, 0.04), 1);
      const { x, y } = getCoords(idx, r);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="flex flex-col items-center justify-center py-2 space-y-2">
      {onSelectItem && (
        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500 self-end">
          <MousePointerClick className="h-3 w-3" />
          Clique em um assunto para ver as publicações
        </span>
      )}
      <svg viewBox={`0 0 ${size} ${size}`} className="h-60 w-60 overflow-visible">
        {levels.map((lvl) => {
          const pts = items
            .map((_, idx) => {
              const { x, y } = getCoords(idx, lvl);
              return `${x},${y}`;
            })
            .join(" ");
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              stroke="currentColor"
              className="text-zinc-200 dark:text-zinc-800"
              strokeWidth="1"
            />
          );
        })}

        {items.map((it, idx) => {
          const end = getCoords(idx, 1);
          const lbl = getCoords(idx, 1.22);
          return (
            <g
              key={it.label}
              onClick={() => (it.value || 0) > 0 && onSelectItem?.(it)}
              className={cn((it.value || 0) > 0 && onSelectItem && "cursor-pointer")}
            >
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="currentColor"
                className="text-zinc-200 dark:text-zinc-800"
              />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-zinc-700 dark:fill-zinc-300 hover:fill-blue-600 dark:hover:fill-blue-400 text-[10px] font-medium"
              >
                {it.label.length > 14 ? `${it.label.slice(0, 13)}…` : it.label} ({it.value})
              </text>
            </g>
          );
        })}

        <polygon
          points={polygonPoints}
          fill="#3b82f6"
          fillOpacity="0.22"
          stroke="#3b82f6"
          strokeWidth="2"
        />

        {items.map((it, idx) => {
          const r = Math.min(Math.max((it.value || 0) / maxValue, 0.04), 1);
          const { x, y } = getCoords(idx, r);
          return (
            <circle
              key={`pt-${it.label}`}
              cx={x}
              cy={y}
              r="4.5"
              fill="#3b82f6"
              onClick={() => (it.value || 0) > 0 && onSelectItem?.(it)}
              className={cn((it.value || 0) > 0 && onSelectItem && "cursor-pointer")}
            />
          );
        })}
      </svg>
    </div>
  );
}
