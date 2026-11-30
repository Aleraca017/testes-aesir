"use client";

import React, { useMemo, useState } from "react";
import { Activity, TrendingUp, BarChart2, Layers } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  ChartModeToggle,
  ChartTotalBadge,
  MultiSeriesTimeChart,
  SENTIMENT_COLORS,
} from "./chart-primitives";
import { buildDailyBuckets, toDateKeyLocal } from "./dashboard-helpers";

const MODE_OPTIONS = [
  { value: "line", label: "Linhas", icon: TrendingUp },
  { value: "bar", label: "Barras", icon: BarChart2 },
];

const SENTIMENT_SERIES = [
  { key: "POSITIVO", label: "Positivo", color: SENTIMENT_COLORS.POSITIVO },
  { key: "NEUTRO", label: "Neutro", color: SENTIMENT_COLORS.NEUTRO },
  { key: "NEGATIVO", label: "Negativo", color: SENTIMENT_COLORS.NEGATIVO },
];

const SENTIMENTO_NOME = {
  POSITIVO: "Positivo",
  NEUTRO: "Neutro",
  NEGATIVO: "Negativo",
};

export function EvolucaoSentimentoCard({
  items = [],
  moduloConfig,
  startMs,
  endMs,
  onDrilldown,
}) {
  const [mode, setMode] = useState("line");
  const [selectedClassificacao, setSelectedClassificacao] = useState("");
  const isMarketplace = moduloConfig?.tipo === "marketplace";

  const classificacaoOptions = useMemo(() => {
    const map = new Map();

    for (const q of moduloConfig?.query || []) {
      const c = typeof q?.classificacao === "string" ? q.classificacao.trim() : "";
      if (c) map.set(c.toLocaleLowerCase("pt-BR"), c);
    }

    for (const item of items) {
      const c = item.classificacao?.trim();
      if (c) map.set(c.toLocaleLowerCase("pt-BR"), c);
    }

    return Array.from(map.values())
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((c) => ({ value: c, label: c }));
  }, [moduloConfig, items]);

  const activeClassificacao = useMemo(() => {
    if (
      selectedClassificacao &&
      classificacaoOptions.some((o) => o.value === selectedClassificacao)
    ) {
      return selectedClassificacao;
    }
    return "";
  }, [selectedClassificacao, classificacaoOptions]);

  const classifFilteredItems = useMemo(() => {
    if (!activeClassificacao) return items;
    return items.filter(
      (it) =>
        (it.classificacao || "").toLocaleLowerCase("pt-BR") ===
        activeClassificacao.toLocaleLowerCase("pt-BR")
    );
  }, [items, activeClassificacao]);

  const buckets = useMemo(() => {
    const base = buildDailyBuckets(startMs, endMs);
    const byDay = new Map(
      base.map((b) => [
        b.key,
        {
          ...b,
          values: { POSITIVO: 0, NEUTRO: 0, NEGATIVO: 0 },
        },
      ])
    );

    for (const item of classifFilteredItems) {
      if (!item.ts) continue;
      const dayKey = toDateKeyLocal(item.ts);
      const bucket = byDay.get(dayKey);
      if (!bucket) continue;

      const sent = item.sentimento || "NEUTRO";
      bucket.values[sent] = (bucket.values[sent] || 0) + 1;
    }

    return Array.from(byDay.values());
  }, [startMs, endMs, classifFilteredItems]);

  const handleSelectBucket = (bucket, sentimentKey) => {
    if (!onDrilldown) return;
    const matched = classifFilteredItems.filter(
      (it) =>
        it.ts &&
        toDateKeyLocal(it.ts) === bucket.key &&
        (!sentimentKey || it.sentimento === sentimentKey)
    );

    onDrilldown({
      title: sentimentKey
        ? `${SENTIMENTO_NOME[sentimentKey]} em ${bucket.fullLabel}`
        : `Publicações em ${bucket.fullLabel}`,
      subtitle: activeClassificacao
        ? `Evolução de Sentimento Diário • ${activeClassificacao}`
        : "Evolução de Sentimento Diário",
      items: matched,
      quickFilter: sentimentKey
        ? {
            field: "sentimento",
            value: sentimentKey,
            label: `Filtrar todas as dashboards por sentimento ${SENTIMENTO_NOME[sentimentKey]}`,
          }
        : undefined,
    });
  };

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
      <CardHeader className="p-4 md:p-5 pb-2">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Evolução de Sentimento Diário
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              {isMarketplace
                ? "Acompanhamento diário de anúncios positivos, neutros e negativos por produto buscado."
                : "Acompanhamento diário de notícias positivas, neutras e negativas por classificação."}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ChartTotalBadge
              total={classifFilteredItems.length}
              suffix={isMarketplace ? "anúncios" : "publicações"}
            />

            <div className="w-56">
              <SearchableSelect
                value={activeClassificacao}
                onValueChange={setSelectedClassificacao}
                options={classificacaoOptions}
                placeholder={
                  isMarketplace ? "Todas as buscas" : "Todas as classificações"
                }
                searchPlaceholder={
                  isMarketplace ? "Filtrar busca..." : "Filtrar classificação..."
                }
                emptyMessage={
                  isMarketplace ? "Nenhuma busca." : "Nenhuma classificação."
                }
                clearOptionLabel={
                  isMarketplace ? "Todas as buscas" : "Todas as classificações"
                }
                allowClear
                icon={Layers}
                className="h-8 text-xs"
              />
            </div>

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
          series={SENTIMENT_SERIES}
          mode={mode}
          onSelectBucket={handleSelectBucket}
          emptyMessage={
            activeClassificacao
              ? `Sem publicações para a classificação "${activeClassificacao}" neste período.`
              : "Sem publicações para o período selecionado."
          }
        />
      </CardContent>
    </Card>
  );
}
