"use client";

import React, { useMemo, useState } from "react";
import { Tag, TrendingUp, BarChart2, Radar } from "lucide-react";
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
  KeywordRadarChart,
  MultiSeriesTimeChart,
  SERIES_PALETTE,
} from "./chart-primitives";
import {
  buildDailyBuckets,
  doesItemMatchTerm,
  extractTopKeywordsFromItems,
  toDateKeyLocal,
} from "./dashboard-helpers";

const MODE_OPTIONS = [
  { value: "line", label: "Linhas", icon: TrendingUp },
  { value: "bar", label: "Barras", icon: BarChart2 },
  { value: "radar", label: "Radar", icon: Radar },
];

export function EvolucaoAssuntoCard({
  items = [],
  moduloConfig,
  startMs,
  endMs,
  onDrilldown,
}) {
  const [mode, setMode] = useState("bar");
  const isRedesSociais = moduloConfig?.tipo === "redesSociais";
  const isMarketplace = moduloConfig?.tipo === "marketplace";

  const targetKeywords = useMemo(() => {
    const configured = isRedesSociais
      ? [...(moduloConfig?.keywords || []), ...(moduloConfig?.hashtags || [])]
      : isMarketplace
      ? moduloConfig?.buscas || []
      : moduloConfig?.keywords || [];

    return extractTopKeywordsFromItems(items, configured, 6);
  }, [items, isRedesSociais, isMarketplace, moduloConfig]);

  const series = useMemo(
    () =>
      targetKeywords.map((kw, idx) => ({
        key: kw,
        label: kw,
        color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
      })),
    [targetKeywords]
  );

  const buckets = useMemo(() => {
    const base = buildDailyBuckets(startMs, endMs);
    const byDay = new Map(base.map((b) => [b.key, { ...b, values: {} }]));

    for (const item of items) {
      if (!item.ts) continue;
      const dayKey = toDateKeyLocal(item.ts);
      const bucket = byDay.get(dayKey);
      if (!bucket) continue;

      for (const kw of targetKeywords) {
        if (doesItemMatchTerm(item, kw)) {
          bucket.values[kw] = (bucket.values[kw] || 0) + 1;
        }
      }
    }

    return Array.from(byDay.values());
  }, [startMs, endMs, items, targetKeywords]);

  const radarItems = useMemo(() => {
    return targetKeywords.map((kw) => {
      let total = 0;
      for (const item of items) {
        if (doesItemMatchTerm(item, kw)) total += 1;
      }
      return { label: kw, value: total };
    });
  }, [targetKeywords, items]);

  const totalOcorrencias = useMemo(
    () => radarItems.reduce((acc, r) => acc + (r.value || 0), 0),
    [radarItems]
  );

  const handleSelectBucket = (bucket, kwKey) => {
    if (!onDrilldown) return;
    const matched = items.filter((it) => {
      if (!it.ts || toDateKeyLocal(it.ts) !== bucket.key) return false;
      if (kwKey) return doesItemMatchTerm(it, kwKey);
      return targetKeywords.some((kw) => doesItemMatchTerm(it, kw));
    });

    onDrilldown({
      title: kwKey
        ? `"${kwKey}" em ${bucket.fullLabel}`
        : `Keywords em ${bucket.fullLabel}`,
      subtitle: "Evolução Diária de Assunto",
      items: matched,
    });
  };

  const handleSelectRadarItem = (radarItem) => {
    if (!onDrilldown) return;
    const matched = items.filter((it) =>
      doesItemMatchTerm(it, radarItem.label)
    );
    onDrilldown({
      title: `Assunto: "${radarItem.label}"`,
      subtitle: "Evolução Diária de Assunto (Radar)",
      items: matched,
    });
  };

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
      <CardHeader className="p-4 md:p-5 pb-2">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {isMarketplace
                  ? "Evolução Diária por Produto / Busca"
                  : "Evolução Diária de Assunto"}
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              {isMarketplace
                ? "Volume diário de anúncios para cada termo de busca configurado."
                : isRedesSociais
                ? "Retorno diário das keywords e hashtags monitoradas."
                : "Retorno diário das keywords monitoradas no período."}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ChartTotalBadge total={totalOcorrencias} suffix="ocorrências" />
            <ChartModeToggle
              value={mode}
              onChange={setMode}
              options={MODE_OPTIONS}
            />
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 md:p-5 pt-2">
        {mode === "radar" ? (
          <KeywordRadarChart
            items={radarItems}
            onSelectItem={handleSelectRadarItem}
            emptyMessage="Nenhuma keyword retornada para exibir no radar."
          />
        ) : (
          <MultiSeriesTimeChart
            buckets={buckets}
            series={series}
            mode={mode}
            onSelectBucket={handleSelectBucket}
            emptyMessage="Nenhuma keyword retornada no período selecionado."
          />
        )}
      </CardContent>
    </Card>
  );
}
