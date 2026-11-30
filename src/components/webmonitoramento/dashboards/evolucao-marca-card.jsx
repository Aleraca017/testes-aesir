"use client";

import React, { useMemo, useState } from "react";
import { TrendingUp, BarChart2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartModeToggle,
  ChartTotalBadge,
  MultiSeriesTimeChart,
  SERIES_PALETTE,
} from "./chart-primitives";
import {
  buildDailyBuckets,
  doesItemMatchTerm,
  toDateKeyLocal,
} from "./dashboard-helpers";

const MODE_OPTIONS = [
  { value: "line", label: "Linhas", icon: TrendingUp },
  { value: "bar", label: "Barras", icon: BarChart2 },
];

function itemMatchesMarca(item, marca, isMarketplace = false) {
  if (isMarketplace) {
    return (
      (item.fonte || "").toLocaleLowerCase("pt-BR") ===
      marca.toLocaleLowerCase("pt-BR")
    );
  }
  const clean = marca.replace(/^@+/, "");
  const matchedExplicit =
    (item.marcas || []).some(
      (m) => m.toLocaleLowerCase("pt-BR") === clean.toLocaleLowerCase("pt-BR")
    ) ||
    (item.perfis || []).some(
      (p) => p.toLocaleLowerCase("pt-BR") === clean.toLocaleLowerCase("pt-BR")
    );
  return matchedExplicit || doesItemMatchTerm(item, clean);
}

export function EvolucaoMarcaCard({
  items = [],
  moduloConfig,
  startMs,
  endMs,
  onDrilldown,
}) {
  const [mode, setMode] = useState("line");
  const isRedesSociais = moduloConfig?.tipo === "redesSociais";
  const isMarketplace = moduloConfig?.tipo === "marketplace";

  const targetMarcas = useMemo(() => {
    if (isMarketplace) {
      const platCounts = new Map();
      for (const item of items) {
        const f = String(item.fonte || "").trim();
        if (!f) continue;
        platCounts.set(f, (platCounts.get(f) || 0) + 1);
      }
      for (const p of moduloConfig?.plataformas || []) {
        if (!platCounts.has(p)) platCounts.set(p, 0);
      }
      return Array.from(platCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name]) => name);
    }

    const counts = new Map();

    for (const item of items) {
      const explicitList = isRedesSociais
        ? [
            ...(item.perfis || []).map((p) => `@${p.replace(/^@+/, "")}`),
            ...(item.marcas || []),
          ]
        : item.marcas || [];

      for (const m of explicitList) {
        const clean = String(m || "").trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }

    const fallbackConfigured = isRedesSociais
      ? (moduloConfig?.perfis || []).map((p) => `@${p.replace(/^@+/, "")}`)
      : moduloConfig?.topKeywords || [];

    for (const cfg of fallbackConfigured) {
      if (counts.size >= 6) break;
      const existsCaseInsensitive = Array.from(counts.keys()).some(
        (k) => k.toLocaleLowerCase("pt-BR") === cfg.toLocaleLowerCase("pt-BR")
      );
      if (existsCaseInsensitive) continue;

      let c = 0;
      for (const item of items) {
        if (doesItemMatchTerm(item, cfg)) c += 1;
      }
      if (c > 0) counts.set(cfg, c);
    }

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name]) => name);
  }, [items, isRedesSociais, isMarketplace, moduloConfig]);

  const series = useMemo(
    () =>
      targetMarcas.map((marca, idx) => ({
        key: marca,
        label: marca,
        color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
      })),
    [targetMarcas]
  );

  const buckets = useMemo(() => {
    const base = buildDailyBuckets(startMs, endMs);
    const byDay = new Map(base.map((b) => [b.key, { ...b, values: {} }]));

    for (const item of items) {
      if (!item.ts) continue;
      const dayKey = toDateKeyLocal(item.ts);
      const bucket = byDay.get(dayKey);
      if (!bucket) continue;

      for (const marca of targetMarcas) {
        if (itemMatchesMarca(item, marca, isMarketplace)) {
          bucket.values[marca] = (bucket.values[marca] || 0) + 1;
        }
      }
    }

    return Array.from(byDay.values());
  }, [startMs, endMs, items, targetMarcas, isMarketplace]);

  const totalExibido = useMemo(() => {
    let sum = 0;
    for (const b of buckets) {
      for (const m of targetMarcas) {
        sum += b.values?.[m] || 0;
      }
    }
    return sum;
  }, [buckets, targetMarcas]);

  const handleSelectBucket = (bucket, seriesKey) => {
    if (!onDrilldown) return;
    const matched = items.filter((it) => {
      if (!it.ts || toDateKeyLocal(it.ts) !== bucket.key) return false;
      if (seriesKey) return itemMatchesMarca(it, seriesKey, isMarketplace);
      return targetMarcas.some((m) => itemMatchesMarca(it, m, isMarketplace));
    });

    onDrilldown({
      title: seriesKey
        ? `${seriesKey} em ${bucket.fullLabel}`
        : isMarketplace
        ? `Anúncios em ${bucket.fullLabel}`
        : `Menções de marcas em ${bucket.fullLabel}`,
      subtitle: isMarketplace
        ? "Evolução Diária por Plataforma"
        : isRedesSociais
        ? "Evolução Diária por Perfil / Marca"
        : "Evolução Diária por Marca",
      items: matched,
      quickFilter: seriesKey
        ? {
            field: isMarketplace ? "fonte" : "marca",
            value: seriesKey,
            label: `Filtrar todas as dashboards por "${seriesKey}"`,
          }
        : undefined,
    });
  };

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
      <CardHeader className="p-4 md:p-5 pb-2">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {isMarketplace
                  ? "Evolução Diária por Plataforma"
                  : isRedesSociais
                  ? "Evolução Diária por Perfil / Marca"
                  : "Evolução Diária por Marca"}
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              {isMarketplace
                ? "Volume diário de anúncios coletados em cada marketplace."
                : "Volume diário de menções às principais marcas identificadas."}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ChartTotalBadge
              total={totalExibido}
              suffix={isMarketplace ? "anúncios" : "menções"}
            />
            <ChartModeToggle
              value={mode}
              onChange={setMode}
              options={MODE_OPTIONS}
            />
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 md:p-5 pt-2">
        <MultiSeriesTimeChart
          buckets={buckets}
          series={series}
          mode={mode}
          onSelectBucket={handleSelectBucket}
          emptyMessage={
            isMarketplace
              ? "Nenhum anúncio coletado no intervalo selecionado."
              : "Nenhuma marca identificada no intervalo selecionado."
          }
        />
      </CardContent>
    </Card>
  );
}
