"use client";

import React, { useMemo, useState } from "react";
import { Clock, TrendingUp, BarChart2 } from "lucide-react";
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
  buildHourlyBuckets24h,
  doesItemMatchTerm,
  extractTopKeywordsFromItems,
} from "./dashboard-helpers";

const MODE_OPTIONS = [
  { value: "line", label: "Linhas", icon: TrendingUp },
  { value: "bar", label: "Barras", icon: BarChart2 },
];

export function EvolucaoHoraCard({
  allFilteredItems = [],
  moduloConfig,
  anchorEndMs,
  onDrilldown,
}) {
  const [mode, setMode] = useState("line");
  const isRedesSociais = moduloConfig?.tipo === "redesSociais";
  const isMarketplace = moduloConfig?.tipo === "marketplace";

  const hourlyBase = useMemo(
    () => buildHourlyBuckets24h(anchorEndMs),
    [anchorEndMs]
  );

  const windowItems = useMemo(() => {
    if (hourlyBase.length === 0) return [];
    const minMs = hourlyBase[0].startMs;
    const maxMs = hourlyBase[hourlyBase.length - 1].endMs;
    return allFilteredItems.filter(
      (it) => it.ts && it.ts >= minMs && it.ts <= maxMs
    );
  }, [allFilteredItems, hourlyBase]);

  const targetKeywords = useMemo(() => {
    const configured = isRedesSociais
      ? [...(moduloConfig?.keywords || []), ...(moduloConfig?.hashtags || [])]
      : isMarketplace
      ? moduloConfig?.buscas || []
      : [
          ...(moduloConfig?.topKeywords || []),
          ...(moduloConfig?.keywords || []),
        ];

    const fromWindow = extractTopKeywordsFromItems(windowItems, configured, 5);
    if (fromWindow.length > 0) return fromWindow;

    return configured.slice(0, 5);
  }, [windowItems, isRedesSociais, isMarketplace, moduloConfig]);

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
    return hourlyBase.map((slot) => {
      const values = {};
      for (const item of windowItems) {
        if (item.ts < slot.startMs || item.ts > slot.endMs) continue;
        for (const kw of targetKeywords) {
          if (doesItemMatchTerm(item, kw)) {
            values[kw] = (values[kw] || 0) + 1;
          }
        }
      }
      return {
        ...slot,
        values,
      };
    });
  }, [hourlyBase, windowItems, targetKeywords]);

  const totalExibido = useMemo(() => {
    let sum = 0;
    for (const b of buckets) {
      for (const kw of targetKeywords) {
        sum += b.values?.[kw] || 0;
      }
    }
    return sum;
  }, [buckets, targetKeywords]);

  const handleSelectBucket = (bucket, kwKey) => {
    if (!onDrilldown) return;
    const matched = windowItems.filter((it) => {
      if (it.ts < bucket.startMs || it.ts > bucket.endMs) return false;
      if (kwKey) return doesItemMatchTerm(it, kwKey);
      return targetKeywords.some((kw) => doesItemMatchTerm(it, kw));
    });

    onDrilldown({
      title: kwKey
        ? `"${kwKey}" — ${bucket.fullLabel}`
        : `Publicações — ${bucket.fullLabel}`,
      subtitle: "Evolução por Hora (Últimas 24h)",
      items: matched,
    });
  };

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
      <CardHeader className="p-4 md:p-5 pb-2">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Evolução por Hora (Últimas 24h)
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              {isMarketplace
                ? "Volume horário de retorno das buscas configuradas nas últimas 24h."
                : "Volume horário de retorno das keywords no último dia analisado."}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ChartTotalBadge total={totalExibido} suffix="ocorrências" />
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
          emptyMessage="Nenhuma ocorrência registrada nas últimas 24 horas para os filtros atuais."
        />
      </CardContent>
    </Card>
  );
}
