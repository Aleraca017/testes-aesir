"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Inbox,
  MapPin,
  Wrench,
  Building2,
  Users,
  Calendar,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  X,
  MousePointerClick,
  Filter,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const CREDENTIAL_PALETTE = [
  "#3b82f6",
  "#8b5cf6",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
];

const PERIODO_PRESETS = [
  { value: "7", label: "7d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
  { value: "all", label: "Todos" },
];

const TURNO_META = {
  Madrugada: { icon: Moon, color: "text-indigo-500", bar: "bg-indigo-500" },
  Manhã: { icon: Sunrise, color: "text-amber-500", bar: "bg-amber-500" },
  Tarde: { icon: Sun, color: "text-orange-500", bar: "bg-orange-500" },
  Noite: { icon: Sunset, color: "text-blue-500", bar: "bg-blue-500" },
};

function formatDuracao(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return "—";
  }
  const totalMin = Math.max(0, Math.round(minutes));
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

function formatYmdBr(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

function getGranularidadeLabel(g) {
  if (g === "semana") return "Visão semanal";
  if (g === "mes") return "Visão mensal";
  return "Visão diária";
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card
            key={`kpi-skel-${i}`}
            className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
          >
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div className="space-y-2 flex-1">
                <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-7 w-16 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-2.5 w-32 rounded bg-zinc-100 dark:bg-zinc-900" />
              </div>
              <div className="h-10 w-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 shrink-0" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-8 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-5">
            <div className="h-52 w-full rounded-lg bg-zinc-100 dark:bg-zinc-900" />
          </CardContent>
        </Card>
        <Card className="lg:col-span-4 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-5">
            <div className="h-52 w-full rounded-lg bg-zinc-100 dark:bg-zinc-900" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card
            key={`rank-skel-${i}`}
            className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
          >
            <CardContent className="p-5 space-y-3">
              {Array.from({ length: 4 }).map((__, j) => (
                <div
                  key={`row-${i}-${j}`}
                  className="h-7 w-full rounded bg-zinc-100 dark:bg-zinc-900"
                />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function EvolucaoChart({
  evolucao = [],
  chartView = "status",
  total = 0,
  activeRange = null,
  hasCustomDateRange = false,
  onSelectBucket,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const hasData = useMemo(() => {
    if (!Array.isArray(evolucao) || evolucao.length === 0 || total === 0) {
      return false;
    }
    if (chartView === "erros") {
      return evolucao.some((b) => (b.comErro || 0) > 0);
    }
    return evolucao.some((b) => (b.total || 0) > 0);
  }, [evolucao, chartView, total]);

  const maxValue = useMemo(() => {
    let m = 0;
    for (const b of evolucao) {
      const val =
        chartView === "erros"
          ? b.comErro || 0
          : (b.aprovados || 0) + (b.naoAprovados || 0);
      if (val > m) m = val;
    }
    return Math.max(m, 1);
  }, [evolucao, chartView]);

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center h-52 text-center gap-2 px-4">
        <div className="h-10 w-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
          <Inbox className="h-5 w-5 text-zinc-400 dark:text-zinc-500" />
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs">
          {chartView === "erros"
            ? "Nenhum erro na abertura registrado para os filtros atuais."
            : "Sem acessos registrados para os filtros selecionados."}
        </p>
      </div>
    );
  }

  const svgWidth = 720;
  const svgHeight = 210;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 28;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const slotW = plotW / Math.max(evolucao.length, 1);
  const barW = Math.min(Math.max(slotW * 0.62, 4), 28);

  const getY = (val) => {
    const ratio = Math.min(Math.max(val / maxValue, 0), 1);
    return padTop + plotH - ratio * plotH;
  };

  const yTicks = Array.from(new Set([0, Math.ceil(maxValue / 2), maxValue]));
  const labelStep = Math.max(1, Math.ceil(evolucao.length / 8));
  const hoveredBucket = hoveredIdx !== null ? evolucao[hoveredIdx] : null;

  return (
    <div className="relative w-full">
      {hoveredBucket && (
        <div className="pointer-events-none absolute top-1 right-2 z-20 min-w-44 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md p-2.5 text-[11px] shadow-xl">
          <p className="font-semibold text-zinc-900 dark:text-zinc-100 capitalize mb-1.5">
            {hoveredBucket.fullLabel || hoveredBucket.label}
          </p>
          <div className="space-y-0.5">
            <p className="flex items-center justify-between gap-3 text-zinc-600 dark:text-zinc-300">
              <span>Total:</span>
              <strong className="text-zinc-950 dark:text-zinc-50">
                {hoveredBucket.total || 0}
              </strong>
            </p>
            <p className="flex items-center justify-between gap-3 text-blue-600 dark:text-blue-400">
              <span>Aprovados:</span>
              <strong>{hoveredBucket.aprovados || 0}</strong>
            </p>
            <p className="flex items-center justify-between gap-3 text-amber-600 dark:text-amber-400">
              <span>Não aprovados:</span>
              <strong>{hoveredBucket.naoAprovados || 0}</strong>
            </p>
            <p className="flex items-center justify-between gap-3 text-red-600 dark:text-red-400 pt-1 mt-1 border-t border-zinc-100 dark:border-zinc-800">
              <span>Com erro:</span>
              <strong>{hoveredBucket.comErro || 0}</strong>
            </p>
            {(chartView === "erros"
              ? hoveredBucket.comErro || 0
              : hoveredBucket.total || 0) > 0 && (
              <p className="text-[10px] text-blue-600 dark:text-blue-400 pt-1">
                Clique para filtrar este período
              </p>
            )}
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="w-full h-52 overflow-visible"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* Linhas de grade horizontais e ticks Y */}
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

        {/* Destaque do slot selecionado / hover */}
        {evolucao.map((b, idx) => {
          const isSelected = Boolean(
            hasCustomDateRange &&
              activeRange?.dataInicio &&
              activeRange?.dataFim &&
              b.startYmd === activeRange.dataInicio &&
              b.endYmd === activeRange.dataFim
          );
          if (isSelected) {
            return (
              <rect
                key={`sel-${b.key}`}
                x={padLeft + idx * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                rx="4"
                className="fill-blue-500/15"
              />
            );
          }
          if (hoveredIdx === idx) {
            return (
              <rect
                key={`hov-${b.key}`}
                x={padLeft + idx * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                rx="4"
                className="fill-zinc-100/80 dark:fill-zinc-900/70"
              />
            );
          }
          return null;
        })}

        {/* Barras */}
        {evolucao.map((b, idx) => {
          const centerX = padLeft + idx * slotW + slotW / 2;
          const barX = centerX - barW / 2;
          const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;

          if (chartView === "erros") {
            const val = b.comErro || 0;
            const yTop = getY(val);
            const h = val > 0 ? Math.max(padTop + plotH - yTop, 3) : 0;
            return (
              <g key={`bar-${b.key}`}>
                {val > 0 && (
                  <rect
                    x={barX}
                    y={padTop + plotH - h}
                    width={barW}
                    height={h}
                    rx={Math.min(barW / 2, 4)}
                    fill="#ef4444"
                    opacity={isDimmed ? 0.55 : 1}
                    className="transition-opacity"
                  />
                )}
              </g>
            );
          }

          const aprov = b.aprovados || 0;
          const naoAprov = b.naoAprovados || 0;
          const sum = aprov + naoAprov;
          const aprovH = aprov > 0 ? Math.max((aprov / maxValue) * plotH, 3) : 0;
          const naoAprovH =
            naoAprov > 0 ? Math.max((naoAprov / maxValue) * plotH, 3) : 0;
          const totalH = Math.min(aprovH + naoAprovH, plotH);
          const adjAprovH =
            aprovH + naoAprovH > plotH && aprov > 0
              ? (aprovH / (aprovH + naoAprovH)) * plotH
              : aprovH;
          const adjNaoAprovH =
            aprovH + naoAprovH > plotH && naoAprov > 0
              ? (naoAprovH / (aprovH + naoAprovH)) * plotH
              : naoAprovH;

          const baseBottom = padTop + plotH;
          const aprovY = baseBottom - adjAprovH;
          const naoAprovY = aprovY - adjNaoAprovH;
          const topY = baseBottom - totalH;

          return (
            <g key={`bar-${b.key}`}>
              {sum > 0 && (
                <>
                  {aprov > 0 && (
                    <rect
                      x={barX}
                      y={aprovY}
                      width={barW}
                      height={adjAprovH}
                      rx={naoAprov > 0 ? 0 : Math.min(barW / 2, 4)}
                      fill="#3b82f6"
                      opacity={isDimmed ? 0.5 : 1}
                      className="transition-opacity"
                    />
                  )}
                  {naoAprov > 0 && (
                    <rect
                      x={barX}
                      y={naoAprovY}
                      width={barW}
                      height={adjNaoAprovH}
                      rx={Math.min(barW / 2, 4)}
                      fill="#f59e0b"
                      opacity={isDimmed ? 0.5 : 1}
                      className="transition-opacity"
                    />
                  )}
                  {(b.comErro || 0) > 0 && (
                    <circle
                      cx={centerX}
                      cy={Math.max(padTop - 6, topY - 6)}
                      r="3"
                      fill="#ef4444"
                      opacity={isDimmed ? 0.55 : 1}
                    />
                  )}
                </>
              )}
            </g>
          );
        })}

        {/* Rótulos eixo X */}
        {evolucao.map((b, idx) => {
          if (idx % labelStep !== 0 && idx !== evolucao.length - 1) return null;
          const centerX = padLeft + idx * slotW + slotW / 2;
          return (
            <text
              key={`xlabel-${b.key}`}
              x={centerX}
              y={svgHeight - 8}
              textAnchor="middle"
              className="fill-zinc-400 dark:fill-zinc-500 text-[10px]"
            >
              {b.label}
            </text>
          );
        })}

        {/* Áreas invisíveis de hover e clique por slot */}
        {evolucao.map((b, idx) => {
          const clickable =
            Boolean(onSelectBucket) &&
            (chartView === "erros" ? (b.comErro || 0) > 0 : (b.total || 0) > 0);
          return (
            <rect
              key={`hit-${b.key}`}
              x={padLeft + idx * slotW}
              y={padTop}
              width={slotW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={() => clickable && onSelectBucket(b)}
              className={clickable ? "cursor-pointer" : "cursor-default"}
            />
          );
        })}
      </svg>
    </div>
  );
}

function CredenciaisDonut({
  porCredencial = [],
  activeCredencial = "",
  onSelectCredencial,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const total = useMemo(
    () => porCredencial.reduce((acc, item) => acc + (item.value || 0), 0),
    [porCredencial]
  );

  const segments = useMemo(() => {
    if (total <= 0) return [];
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    return porCredencial.reduce((acc, item, idx) => {
      const prevCumulative =
        acc.length > 0 ? acc[acc.length - 1].nextCumulative : 0;
      const pct = (item.value || 0) / total;
      const dash = pct * circumference;
      acc.push({
        ...item,
        color: CREDENTIAL_PALETTE[idx % CREDENTIAL_PALETTE.length],
        pctFloat: pct,
        dash,
        circumference,
        offset: -prevCumulative * circumference,
        nextCumulative: prevCumulative + pct,
      });
      return acc;
    }, []);
  }, [porCredencial, total]);

  if (segments.length === 0 || total === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-36 text-center gap-1.5">
        <Inbox className="h-5 w-5 text-zinc-400" />
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Sem dados de credencial no período.
        </p>
      </div>
    );
  }

  const activeIdx = activeCredencial
    ? segments.findIndex((s) => s.label === activeCredencial)
    : -1;
  const focusSeg =
    hoveredIdx !== null
      ? segments[hoveredIdx]
      : activeIdx >= 0
      ? segments[activeIdx]
      : null;

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90">
          <circle
            cx="75"
            cy="75"
            r="56"
            fill="transparent"
            stroke="currentColor"
            strokeWidth="18"
            className="text-zinc-100 dark:text-zinc-900"
          />
          {segments.map((seg, idx) => {
            const isSelected = activeCredencial === seg.label;
            const isHighlighted = hoveredIdx === idx || isSelected;
            const hasDim =
              (hoveredIdx !== null && hoveredIdx !== idx) ||
              (activeCredencial && !isSelected && hoveredIdx === null);
            return (
              <circle
                key={seg.label}
                cx="75"
                cy="75"
                r="56"
                fill="transparent"
                stroke={seg.color}
                strokeWidth={isHighlighted ? 22 : 18}
                strokeDasharray={`${seg.dash} ${seg.circumference}`}
                strokeDashoffset={seg.offset}
                opacity={hasDim ? 0.35 : 1}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelectCredencial?.(seg.label)}
                className="transition-all cursor-pointer"
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
          <span className="text-lg font-bold text-zinc-950 dark:text-zinc-50 leading-none">
            {focusSeg ? focusSeg.value : total}
          </span>
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1 truncate max-w-[82px]">
            {focusSeg ? `${focusSeg.pct}% ${focusSeg.label}` : "Total"}
          </span>
        </div>
      </div>

      <div className="flex-1 min-w-0 space-y-1.5">
        {segments.map((seg, idx) => {
          const isSelected = activeCredencial === seg.label;
          return (
            <Tooltip
              key={seg.label}
              content={
                isSelected
                  ? `Remover filtro de credencial ${seg.label}`
                  : `Filtrar por credencial ${seg.label}`
              }
              className="w-full"
            >
              <button
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelectCredencial?.(seg.label)}
                className={cn(
                  "w-full text-left space-y-1 rounded-md px-1.5 py-1 border transition-colors cursor-pointer",
                  isSelected
                    ? "border-blue-500/40 bg-blue-500/10"
                    : hoveredIdx === idx
                    ? "border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900/70"
                    : "border-transparent hover:bg-zinc-100/60 dark:hover:bg-zinc-900/50"
                )}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate font-medium text-zinc-700 dark:text-zinc-300">
                      {seg.label}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                    <strong className="text-zinc-950 dark:text-zinc-100">
                      {seg.value}
                    </strong>
                    <span>({seg.pct}%)</span>
                    {isSelected && (
                      <X className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                    )}
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(seg.pct, 2)}%`,
                      backgroundColor: seg.color,
                    }}
                  />
                </div>
              </button>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
}

export function AcessosDashboard({
  data,
  loading = false,
  selectedPreset = "30",
  hasCustomDateRange = false,
  activeFilters = {},
  onSelectPreset,
  onToggleFilter,
  onSelectDateRange,
  onClearAllFilters,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [chartView, setChartView] = useState("status");
  const [rankingTab, setRankingTab] = useState("empresas");

  const kpis = data?.kpis || {
    total: 0,
    aprovados: 0,
    naoAprovados: 0,
    taxaAprovacao: 0,
    comErro: 0,
    taxaErro: 0,
    emAndamentoNoPeriodo: 0,
    emAndamentoAgora: 0,
    finalizados: 0,
    tempoMedioMinutos: null,
    tecnicosUnicos: 0,
    sitesUnicos: 0,
  };

  const periodo = data?.periodo || null;
  const evolucao = data?.evolucao || [];
  const porCredencial = data?.porCredencial || [];
  const porPeriodoDia = data?.porPeriodoDia || [];
  const topSites = data?.topSites || [];
  const topServicos = data?.topServicos || [];
  const topEmpresas = data?.topEmpresas || [];
  const topTecnicos = data?.topTecnicos || [];

  const maxSiteTotal = Math.max(1, ...topSites.map((s) => s.total || 0));
  const maxServicoTotal = Math.max(1, ...topServicos.map((s) => s.total || 0));
  const maxEmpresaTotal = Math.max(1, ...topEmpresas.map((e) => e.total || 0));
  const maxTecnicoTotal = Math.max(1, ...topTecnicos.map((t) => t.total || 0));
  const maxTurnoTotal = Math.max(1, ...porPeriodoDia.map((t) => t.total || 0));

  const filterChips = useMemo(() => {
    const chips = [];
    if (hasCustomDateRange && activeFilters.dataInicio && activeFilters.dataFim) {
      chips.push({
        key: "periodo",
        label: "Período",
        value:
          activeFilters.dataInicio === activeFilters.dataFim
            ? formatYmdBr(activeFilters.dataInicio)
            : `${formatYmdBr(activeFilters.dataInicio)} → ${formatYmdBr(
                activeFilters.dataFim
              )}`,
        onRemove: () => onSelectDateRange?.({ toggleOff: true }),
      });
    }
    if (activeFilters.siteId) {
      chips.push({
        key: "siteId",
        label: "Site",
        value: activeFilters.siteLabel || activeFilters.siteId,
        onRemove: () => onToggleFilter?.({ siteId: "" }),
      });
    }
    if (activeFilters.tecnicoId) {
      chips.push({
        key: "tecnicoId",
        label: "Técnico",
        value: activeFilters.tecnicoLabel || activeFilters.tecnicoId,
        onRemove: () => onToggleFilter?.({ tecnicoId: "" }),
      });
    }
    if (activeFilters.msan) {
      chips.push({
        key: "msan",
        label: "MSAN",
        value: activeFilters.msan,
        onRemove: () => onToggleFilter?.({ msan: "" }),
      });
    }
    if (activeFilters.tipoCredencial) {
      chips.push({
        key: "tipoCredencial",
        label: "Credencial",
        value: activeFilters.tipoCredencial,
        onRemove: () => onToggleFilter?.({ tipoCredencial: "" }),
      });
    }
    if (activeFilters.credencial) {
      chips.push({
        key: "credencial",
        label: "Busca cred.",
        value: activeFilters.credencial,
        onRemove: () => onToggleFilter?.({ credencial: "" }),
      });
    }
    if (activeFilters.tipoServico) {
      chips.push({
        key: "tipoServico",
        label: "Serviço",
        value: activeFilters.tipoServico,
        onRemove: () => onToggleFilter?.({ tipoServico: "" }),
      });
    }
    if (activeFilters.empresa) {
      chips.push({
        key: "empresa",
        label: "Empresa",
        value: activeFilters.empresa,
        onRemove: () => onToggleFilter?.({ empresa: "" }),
      });
    }
    if (activeFilters.turno) {
      chips.push({
        key: "turno",
        label: "Turno",
        value: activeFilters.turno,
        onRemove: () => onToggleFilter?.({ turno: "" }),
      });
    }
    if (activeFilters.aprovado === "true") {
      chips.push({
        key: "aprovado",
        label: "Status",
        value: "Aprovados",
        onRemove: () => onToggleFilter?.({ aprovado: "" }),
      });
    } else if (activeFilters.aprovado === "false") {
      chips.push({
        key: "aprovado",
        label: "Status",
        value: "Não aprovados",
        onRemove: () => onToggleFilter?.({ aprovado: "" }),
      });
    }
    if (activeFilters.erro === "true") {
      chips.push({
        key: "erro",
        label: "Abertura",
        value: "Com erro",
        onRemove: () => onToggleFilter?.({ erro: "" }),
      });
    } else if (activeFilters.erro === "false") {
      chips.push({
        key: "erro",
        label: "Abertura",
        value: "Sem erro",
        onRemove: () => onToggleFilter?.({ erro: "" }),
      });
    }
    if (activeFilters.emAndamento === "true") {
      chips.push({
        key: "emAndamento",
        label: "Situação",
        value: "Em andamento",
        onRemove: () => onToggleFilter?.({ emAndamento: "" }),
      });
    } else if (activeFilters.emAndamento === "false") {
      chips.push({
        key: "emAndamento",
        label: "Situação",
        value: "Finalizados",
        onRemove: () => onToggleFilter?.({ emAndamento: "" }),
      });
    }
    return chips;
  }, [activeFilters, hasCustomDateRange, onSelectDateRange, onToggleFilter]);

  const hasStatusFilter = Boolean(
    activeFilters.aprovado ||
      activeFilters.erro ||
      activeFilters.emAndamento
  );

  const handleBucketClick = (bucket) => {
    if (!bucket?.startYmd || !bucket?.endYmd) return;
    if (
      hasCustomDateRange &&
      activeFilters.dataInicio === bucket.startYmd &&
      activeFilters.dataFim === bucket.endYmd
    ) {
      onSelectDateRange?.({
        dataInicio: bucket.startYmd,
        dataFim: bucket.endYmd,
        toggleOff: true,
      });
      return;
    }
    onSelectDateRange?.({
      dataInicio: bucket.startYmd,
      dataFim: bucket.endYmd,
      extraPatch: chartView === "erros" ? { erro: "true" } : undefined,
    });
  };

  return (
    <section className="space-y-4">
      {/* Barra superior da dashboard */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <BarChart3 className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Dashboard de Acessos
            </h2>
          </div>

          {(selectedPreset === "all" || periodo?.todos) ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-0.5 text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
              <Calendar className="h-3 w-3 text-blue-600 dark:text-blue-400" />
              {periodo?.dataInicio && periodo?.dataFim
                ? `Todo o histórico (${formatYmdBr(
                    periodo.dataInicio
                  )} → ${formatYmdBr(periodo.dataFim)})`
                : "Todo o histórico"}
            </span>
          ) : (
            periodo?.dataInicio &&
            periodo?.dataFim && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-0.5 text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                <Calendar className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                {formatYmdBr(periodo.dataInicio)} →{" "}
                {formatYmdBr(periodo.dataFim)}
              </span>
            )
          )}

          {periodo?.truncated && (
            <Tooltip
              content="A consulta atingiu o limite de leitura econômica para este período."
              className="inline-flex"
            >
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-3 w-3" />
                Amostra limitada a{" "}
                {(periodo.limite || 5000).toLocaleString("pt-BR")} registros
              </span>
            </Tooltip>
          )}

          {!collapsed && (
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500">
              <MousePointerClick className="h-3 w-3" />
              Clique nos indicadores ou gráficos para filtrar
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/80 p-0.5">
            {PERIODO_PRESETS.map((opt) => {
              const active = selectedPreset === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={loading}
                  onClick={() => onSelectPreset?.(opt.value)}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-60",
                    active
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
            {hasCustomDateRange && (
              <span className="px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600 text-white shadow-2xs">
                Período
              </span>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCollapsed((v) => !v)}
            className="h-8 text-xs"
          >
            {collapsed ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Expandir
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Ocultar
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Chips de filtros interativos ativos */}
      {filterChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-500/20 bg-blue-500/[0.04] px-3 py-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-400 mr-1">
            <Filter className="h-3 w-3" />
            Filtros ativos:
          </span>

          {filterChips.map((chip) => (
            <Tooltip
              key={chip.key}
              content={`Remover filtro ${chip.label}`}
              className="inline-flex"
            >
              <button
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-white dark:bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-700 dark:text-zinc-200 hover:border-red-400/60 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
              >
                <span className="text-zinc-400 dark:text-zinc-500">
                  {chip.label}:
                </span>
                <strong className="font-semibold max-w-[180px] truncate">
                  {chip.value}
                </strong>
                <X className="h-3 w-3 shrink-0" />
              </button>
            </Tooltip>
          ))}

          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onClearAllFilters}
            className="h-6 px-2 text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 ml-auto"
          >
            Limpar todos
          </Button>
        </div>
      )}

      {!collapsed &&
        (loading && !data ? (
          <DashboardSkeleton />
        ) : (
          <div
            className={cn(
              "space-y-4 transition-opacity duration-200",
              loading && "opacity-60 pointer-events-none"
            )}
          >
            {/* Linha de KPIs interativos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Total de Acessos */}
              <Tooltip
                content={
                  hasStatusFilter
                    ? "Clique para limpar os filtros de status"
                    : "Total de acessos no recorte atual"
                }
                className="h-full"
              >
                <button
                  type="button"
                  onClick={() =>
                    hasStatusFilter &&
                    onToggleFilter?.({
                      aprovado: "",
                      erro: "",
                      emAndamento: "",
                    })
                  }
                  className={cn(
                    "w-full h-full text-left rounded-xl border bg-white dark:bg-zinc-950 p-4 flex items-center justify-between gap-3 transition-all",
                    hasStatusFilter
                      ? "border-blue-500/30 hover:border-blue-500/60 hover:bg-blue-500/[0.02] cursor-pointer"
                      : "border-zinc-200/80 dark:border-zinc-800/80 cursor-default"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Total de Acessos
                      </p>
                      {hasStatusFilter && (
                        <span className="text-[10px] font-medium text-blue-600 dark:text-blue-400">
                          (limpar status)
                        </span>
                      )}
                    </div>
                    <p className="text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-1">
                      {kpis.total.toLocaleString("pt-BR")}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {kpis.tecnicosUnicos} técnico(s) &bull; {kpis.sitesUnicos}{" "}
                      site(s)
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <KeyRound className="h-5 w-5" />
                  </div>
                </button>
              </Tooltip>

              {/* Taxa de Aprovação (div role="button" para suportar botão interno "não aprovados" sem aninhar buttons) */}
              <Tooltip
                content="Clique para filtrar apenas acessos aprovados"
                className="h-full"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    onToggleFilter?.({
                      aprovado: activeFilters.aprovado === "true" ? "" : "true",
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onToggleFilter?.({
                        aprovado:
                          activeFilters.aprovado === "true" ? "" : "true",
                      });
                    }
                  }}
                  className={cn(
                    "w-full h-full text-left rounded-xl border bg-white dark:bg-zinc-950 p-4 space-y-2 transition-all cursor-pointer",
                    activeFilters.aprovado === "true"
                      ? "border-emerald-500/60 ring-2 ring-emerald-500/40 bg-emerald-500/[0.03]"
                      : activeFilters.aprovado === "false"
                      ? "border-amber-500/50 ring-2 ring-amber-500/30 bg-amber-500/[0.03]"
                      : "border-zinc-200/80 dark:border-zinc-800/80 hover:border-emerald-500/40"
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Taxa de Aprovação
                      </p>
                      <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                        {kpis.taxaAprovacao}%
                      </p>
                    </div>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${kpis.taxaAprovacao}%` }}
                        transition={{ duration: 0.45 }}
                        className="h-full rounded-full bg-emerald-500"
                      />
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-1">
                      <span
                        className={cn(
                          activeFilters.aprovado === "true" &&
                            "font-semibold text-emerald-600 dark:text-emerald-400"
                        )}
                      >
                        {kpis.aprovados} aprovados
                      </span>
                      <span>&bull;</span>
                      <Tooltip
                        content="Clique para filtrar apenas acessos não aprovados"
                        className="inline-flex"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFilter?.({
                              aprovado:
                                activeFilters.aprovado === "false"
                                  ? ""
                                  : "false",
                            });
                          }}
                          className={cn(
                            "hover:underline cursor-pointer rounded px-0.5 transition-colors",
                            activeFilters.aprovado === "false"
                              ? "font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10"
                              : "hover:text-amber-600 dark:hover:text-amber-400"
                          )}
                        >
                          {kpis.naoAprovados} não aprovados
                        </button>
                      </Tooltip>
                    </div>
                  </div>
                </div>
              </Tooltip>

              {/* Erros na Abertura */}
              <Tooltip
                content="Clique para filtrar acessos com erro na abertura"
                className="h-full"
              >
                <button
                  type="button"
                  onClick={() =>
                    onToggleFilter?.({
                      erro: activeFilters.erro === "true" ? "" : "true",
                    })
                  }
                  className={cn(
                    "w-full h-full text-left rounded-xl border bg-white dark:bg-zinc-950 p-4 flex items-center justify-between gap-3 transition-all cursor-pointer",
                    activeFilters.erro === "true"
                      ? "border-red-500/70 ring-2 ring-red-500/40 bg-red-500/[0.04]"
                      : kpis.comErro > 0
                      ? "border-red-500/30 hover:border-red-500/60"
                      : "border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700"
                  )}
                >
                  <div className="min-w-0">
                    <p
                      className={cn(
                        "text-xs font-medium",
                        kpis.comErro > 0 || activeFilters.erro === "true"
                          ? "text-red-600 dark:text-red-400"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    >
                      Erros na Abertura
                    </p>
                    <p
                      className={cn(
                        "text-2xl font-bold mt-1",
                        kpis.comErro > 0 || activeFilters.erro === "true"
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {kpis.comErro.toLocaleString("pt-BR")}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {kpis.taxaErro}% dos acessos no período
                    </p>
                  </div>
                  <div
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                      kpis.comErro > 0 || activeFilters.erro === "true"
                        ? "bg-red-500/10 text-red-600 dark:text-red-400"
                        : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                </button>
              </Tooltip>

              {/* Tempo Médio em Site / Em andamento */}
              <Tooltip
                content="Clique para filtrar acessos em andamento (sem saída registrada)"
                className="h-full"
              >
                <button
                  type="button"
                  onClick={() =>
                    onToggleFilter?.({
                      emAndamento:
                        activeFilters.emAndamento === "true" ? "" : "true",
                    })
                  }
                  className={cn(
                    "w-full h-full text-left rounded-xl border bg-white dark:bg-zinc-950 p-4 flex items-center justify-between gap-3 transition-all cursor-pointer",
                    activeFilters.emAndamento === "true"
                      ? "border-blue-500/60 ring-2 ring-blue-500/40 bg-blue-500/[0.04]"
                      : "border-zinc-200/80 dark:border-zinc-800/80 hover:border-blue-500/40"
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Tempo Médio em Site
                    </p>
                    <p className="text-2xl font-bold font-mono text-zinc-950 dark:text-zinc-50 mt-1">
                      {formatDuracao(kpis.tempoMedioMinutos)}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5 truncate">
                      <span
                        className={cn(
                          "inline-block h-2 w-2 rounded-full shrink-0",
                          kpis.emAndamentoAgora > 0
                            ? "bg-blue-500 animate-pulse"
                            : "bg-zinc-400"
                        )}
                      />
                      <span className="truncate">
                        {kpis.emAndamentoNoPeriodo} no período
                        {kpis.emAndamentoAgora !== kpis.emAndamentoNoPeriodo
                          ? ` • ${kpis.emAndamentoAgora} agora`
                          : " em andamento"}
                      </span>
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Clock className="h-5 w-5" />
                  </div>
                </button>
              </Tooltip>
            </div>

            {/* Linha principal de gráficos */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Evolução Temporal */}
              <Card className="lg:col-span-8 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
                <CardHeader className="pb-2">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        Evolução de Acessos
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {getGranularidadeLabel(periodo?.granularidade)} &bull;{" "}
                        {kpis.finalizados} finalizado(s) &bull; Clique em uma
                        barra para filtrar
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {chartView === "status" ? (
                        <div className="flex items-center gap-3 text-[11px] text-zinc-600 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2.5 w-2.5 rounded-xs bg-blue-500" />
                            Aprovados
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
                            Não aprovados
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-red-500" />
                            Erro
                          </span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                          <span className="h-2.5 w-2.5 rounded-xs bg-red-500" />
                          Erros na abertura
                        </span>
                      )}

                      <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/80 p-0.5">
                        <button
                          type="button"
                          onClick={() => setChartView("status")}
                          className={cn(
                            "px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                            chartView === "status"
                              ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs"
                              : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                          )}
                        >
                          Status
                        </button>
                        <button
                          type="button"
                          onClick={() => setChartView("erros")}
                          className={cn(
                            "px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                            chartView === "erros"
                              ? "bg-white dark:bg-zinc-800 text-red-600 dark:text-red-400 shadow-2xs"
                              : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                          )}
                        >
                          Erros
                        </button>
                      </div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-2">
                  <EvolucaoChart
                    evolucao={evolucao}
                    chartView={chartView}
                    total={kpis.total}
                    activeRange={{
                      dataInicio: activeFilters.dataInicio,
                      dataFim: activeFilters.dataFim,
                    }}
                    hasCustomDateRange={hasCustomDateRange}
                    onSelectBucket={handleBucketClick}
                  />
                </CardContent>
              </Card>

              {/* Credenciais & Turnos */}
              <Card className="lg:col-span-4 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
                <CardHeader className="pb-2">
                  <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Credenciais &amp; Turnos
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Clique em um tipo ou turno para filtrar
                  </p>
                </CardHeader>

                <CardContent className="space-y-4 pt-2">
                  <CredenciaisDonut
                    porCredencial={porCredencial}
                    activeCredencial={activeFilters.tipoCredencial || ""}
                    onSelectCredencial={(label) =>
                      onToggleFilter?.({
                        tipoCredencial:
                          activeFilters.tipoCredencial === label ? "" : label,
                      })
                    }
                  />

                  <div className="pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Acessos por Turno
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {porPeriodoDia.map((turno) => {
                        const meta = TURNO_META[turno.label] || {
                          icon: Clock,
                          color: "text-blue-500",
                          bar: "bg-blue-500",
                        };
                        const Icon = meta.icon;
                        const fillPct =
                          turno.total > 0
                            ? Math.max(
                                10,
                                Math.round((turno.total / maxTurnoTotal) * 100)
                              )
                            : 0;
                        const isSelected = activeFilters.turno === turno.label;
                        return (
                          <Tooltip
                            key={turno.label}
                            content={
                              isSelected
                                ? `Remover filtro de turno ${turno.label}`
                                : `Filtrar por turno ${turno.label} (${turno.faixa}): ${turno.total} acesso(s)`
                            }
                            className="h-full"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onToggleFilter?.({
                                  turno: isSelected ? "" : turno.label,
                                })
                              }
                              className={cn(
                                "w-full h-full flex flex-col items-center rounded-lg border px-1.5 py-2 text-center transition-all cursor-pointer",
                                isSelected
                                  ? "border-blue-500 bg-blue-500/10 ring-1 ring-blue-500/40"
                                  : "border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-zinc-900/40 hover:border-blue-500/40 hover:bg-blue-500/[0.04]"
                              )}
                            >
                              <Icon className={cn("h-3.5 w-3.5", meta.color)} />
                              <span className="text-xs font-bold text-zinc-950 dark:text-zinc-50 mt-1">
                                {turno.total}
                              </span>
                              <span className="text-[10px] font-medium text-zinc-600 dark:text-zinc-400 leading-tight">
                                {turno.label}
                              </span>
                              <span className="text-[9px] text-zinc-400 font-mono">
                                {turno.faixa}
                              </span>
                              <div className="mt-1.5 h-1 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                                <div
                                  className={cn(
                                    "h-full rounded-full transition-all duration-300",
                                    meta.bar
                                  )}
                                  style={{ width: `${fillPct}%` }}
                                />
                              </div>
                            </button>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Linha de Rankings interativos */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Top 5 Sites */}
              <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      Top 5 Sites
                    </h3>
                    {topSites.length > 0 && (
                      <span className="text-[10px] text-zinc-400">
                        Clique para filtrar
                      </span>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5 pt-1">
                  {topSites.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                      Nenhum site registrado no período.
                    </p>
                  ) : (
                    topSites.map((site, idx) => {
                      const pct = Math.max(
                        4,
                        Math.round(((site.total || 0) / maxSiteTotal) * 100)
                      );
                      const clickable = Boolean(site.siteId);
                      const isSelected = Boolean(
                        site.siteId && activeFilters.siteId === site.siteId
                      );
                      return (
                        <Tooltip
                          key={`${site.siteId || site.nome}-${idx}`}
                          content={
                            isSelected
                              ? `Remover filtro de ${site.nome}`
                              : clickable
                              ? `Filtrar por ${site.nome}`
                              : undefined
                          }
                          className="w-full"
                        >
                          <button
                            type="button"
                            disabled={!clickable}
                            onClick={() =>
                              clickable &&
                              onToggleFilter?.(
                                { siteId: isSelected ? "" : site.siteId },
                                { site }
                              )
                            }
                            className={cn(
                              "w-full text-left space-y-1 rounded-lg p-1.5 -mx-1.5 border transition-colors",
                              isSelected
                                ? "bg-blue-500/10 border-blue-500/30 cursor-pointer"
                                : clickable
                                ? "border-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70 cursor-pointer"
                                : "border-transparent cursor-default"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-zinc-100 dark:bg-zinc-900 text-[10px] font-bold text-zinc-500">
                                  {idx + 1}
                                </span>
                                <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                                  {site.nome || "Não informado"}
                                </span>
                                {site.msan && (
                                  <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400 shrink-0">
                                    {site.msan}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {site.comErro > 0 && (
                                  <span className="inline-flex items-center rounded-full bg-red-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                                    {site.comErro} err
                                  </span>
                                )}
                                <span className="font-mono text-xs font-bold text-zinc-950 dark:text-zinc-50">
                                  {site.total}
                                </span>
                                {isSelected && (
                                  <X className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                                )}
                              </div>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-blue-500 transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        </Tooltip>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* Top 5 Tipos de Serviço */}
              <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      Tipos de Serviço
                    </h3>
                    {topServicos.length > 0 && (
                      <span className="text-[10px] text-zinc-400">
                        Clique para filtrar
                      </span>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5 pt-1">
                  {topServicos.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                      Nenhum serviço registrado no período.
                    </p>
                  ) : (
                    topServicos.map((srv, idx) => {
                      const pct = Math.max(
                        4,
                        Math.round(((srv.total || 0) / maxServicoTotal) * 100)
                      );
                      const isSelected =
                        activeFilters.tipoServico === srv.label;
                      return (
                        <Tooltip
                          key={`${srv.label}-${idx}`}
                          content={
                            isSelected
                              ? `Remover filtro de serviço ${srv.label}`
                              : `Filtrar por serviço ${srv.label}`
                          }
                          className="w-full"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onToggleFilter?.({
                                tipoServico: isSelected ? "" : srv.label,
                              })
                            }
                            className={cn(
                              "w-full text-left space-y-1 rounded-lg p-1.5 -mx-1.5 border transition-colors cursor-pointer",
                              isSelected
                                ? "bg-emerald-500/10 border-emerald-500/30"
                                : "border-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-zinc-100 dark:bg-zinc-900 text-[10px] font-bold text-zinc-500">
                                  {idx + 1}
                                </span>
                                <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                                  {srv.label}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 shrink-0 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                <strong className="text-zinc-950 dark:text-zinc-50">
                                  {srv.total}
                                </strong>
                                <span>({srv.pct}%)</span>
                                {isSelected && (
                                  <X className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                )}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        </Tooltip>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* Top 5 Empresas / Técnicos */}
              <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                      {rankingTab === "empresas" ? (
                        <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      ) : (
                        <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      )}
                      {rankingTab === "empresas"
                        ? "Top 5 Empresas"
                        : "Top 5 Técnicos"}
                    </h3>

                    <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/80 p-0.5">
                      <button
                        type="button"
                        onClick={() => setRankingTab("empresas")}
                        className={cn(
                          "px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                          rankingTab === "empresas"
                            ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs"
                            : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                        )}
                      >
                        Empresas
                      </button>
                      <button
                        type="button"
                        onClick={() => setRankingTab("tecnicos")}
                        className={cn(
                          "px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                          rankingTab === "tecnicos"
                            ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs"
                            : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                        )}
                      >
                        Técnicos
                      </button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-1.5 pt-1">
                  {rankingTab === "empresas" ? (
                    topEmpresas.length === 0 ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                        Nenhuma empresa registrada no período.
                      </p>
                    ) : (
                      topEmpresas.map((emp, idx) => {
                        const pct = Math.max(
                          4,
                          Math.round(((emp.total || 0) / maxEmpresaTotal) * 100)
                        );
                        const isSelected = activeFilters.empresa === emp.label;
                        return (
                          <Tooltip
                            key={`${emp.label}-${idx}`}
                            content={
                              isSelected
                                ? `Remover filtro de empresa ${emp.label}`
                                : `Filtrar por empresa ${emp.label}`
                            }
                            className="w-full"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onToggleFilter?.({
                                  empresa: isSelected ? "" : emp.label,
                                })
                              }
                              className={cn(
                                "w-full text-left space-y-1 rounded-lg p-1.5 -mx-1.5 border transition-colors cursor-pointer",
                                isSelected
                                  ? "bg-violet-500/10 border-violet-500/30"
                                  : "border-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70"
                              )}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-zinc-100 dark:bg-zinc-900 text-[10px] font-bold text-zinc-500">
                                    {idx + 1}
                                  </span>
                                  <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                                    {emp.label}
                                  </span>
                                </div>
                                <span className="inline-flex items-center gap-1 shrink-0 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                  <strong className="text-zinc-950 dark:text-zinc-50">
                                    {emp.total}
                                  </strong>
                                  <span>({emp.pct}%)</span>
                                  {isSelected && (
                                    <X className="h-3 w-3 text-violet-600 dark:text-violet-400" />
                                  )}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-violet-500 transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </button>
                          </Tooltip>
                        );
                      })
                    )
                  ) : topTecnicos.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                      Nenhum técnico registrado no período.
                    </p>
                  ) : (
                    topTecnicos.map((tec, idx) => {
                      const pct = Math.max(
                        4,
                        Math.round(((tec.total || 0) / maxTecnicoTotal) * 100)
                      );
                      const clickable = Boolean(tec.tecnicoId);
                      const isSelected = Boolean(
                        tec.tecnicoId &&
                          activeFilters.tecnicoId === tec.tecnicoId
                      );
                      return (
                        <Tooltip
                          key={`${tec.tecnicoId || tec.nome}-${idx}`}
                          content={
                            isSelected
                              ? `Remover filtro de ${tec.nome}`
                              : clickable
                              ? `Filtrar por ${tec.nome}`
                              : undefined
                          }
                          className="w-full"
                        >
                          <button
                            type="button"
                            disabled={!clickable}
                            onClick={() =>
                              clickable &&
                              onToggleFilter?.(
                                { tecnicoId: isSelected ? "" : tec.tecnicoId },
                                { tecnico: tec }
                              )
                            }
                            className={cn(
                              "w-full text-left space-y-1 rounded-lg p-1.5 -mx-1.5 border transition-colors",
                              isSelected
                                ? "bg-violet-500/10 border-violet-500/30 cursor-pointer"
                                : clickable
                                ? "border-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70 cursor-pointer"
                                : "border-transparent cursor-default"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-zinc-100 dark:bg-zinc-900 text-[10px] font-bold text-zinc-500">
                                  {idx + 1}
                                </span>
                                <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                                  {tec.nome || "Não informado"}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {tec.comErro > 0 && (
                                  <span className="inline-flex items-center rounded-full bg-red-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                                    {tec.comErro} err
                                  </span>
                                )}
                                <span className="font-mono text-xs font-bold text-zinc-950 dark:text-zinc-50">
                                  {tec.total}
                                </span>
                                {isSelected && (
                                  <X className="h-3 w-3 text-violet-600 dark:text-violet-400" />
                                )}
                              </div>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-violet-500 transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        </Tooltip>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        ))}
    </section>
  );
}
