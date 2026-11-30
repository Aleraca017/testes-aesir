"use client";

import React, { useMemo } from "react";
import { BarChart3 } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartTotalBadge,
  GroupedSentimentBarChart,
} from "./chart-primitives";
import {
  doesItemMatchTerm,
  extractTopKeywordsFromItems,
} from "./dashboard-helpers";

const SENTIMENTO_NOME = {
  POSITIVO: "Positivo",
  NEUTRO: "Neutro",
  NEGATIVO: "Negativo",
};

export function SentimentoKeywordsCard({
  items = [],
  moduloConfig,
  onDrilldown,
}) {
  const isRedesSociais = moduloConfig?.tipo === "redesSociais";
  const isMarketplace = moduloConfig?.tipo === "marketplace";

  const targetTerms = useMemo(() => {
    if (isRedesSociais) {
      const configured = [
        ...(moduloConfig?.hashtags || []),
        ...(moduloConfig?.keywords || []),
      ];
      if (configured.length > 0) return configured.slice(0, 6);
      return extractTopKeywordsFromItems(items, [], 5);
    }

    if (isMarketplace) {
      const configuredBuscas = Array.isArray(moduloConfig?.buscas)
        ? moduloConfig.buscas
        : [];
      if (configuredBuscas.length > 0) return configuredBuscas.slice(0, 6);
      return extractTopKeywordsFromItems(items, [], 5);
    }

    const topConfigured = Array.isArray(moduloConfig?.topKeywords)
      ? moduloConfig.topKeywords
      : [];
    if (topConfigured.length > 0) return topConfigured;

    return extractTopKeywordsFromItems(
      items,
      moduloConfig?.keywords || [],
      3
    );
  }, [isRedesSociais, isMarketplace, moduloConfig, items]);

  const chartData = useMemo(() => {
    return targetTerms.map((term) => {
      let positivo = 0;
      let neutro = 0;
      let negativo = 0;

      for (const item of items) {
        if (!doesItemMatchTerm(item, term)) continue;
        if (item.sentimento === "POSITIVO") positivo += 1;
        else if (item.sentimento === "NEGATIVO") negativo += 1;
        else neutro += 1;
      }

      return {
        label: term,
        positivo,
        neutro,
        negativo,
      };
    });
  }, [targetTerms, items]);

  const totalExibido = useMemo(
    () =>
      chartData.reduce(
        (acc, r) => acc + (r.positivo || 0) + (r.neutro || 0) + (r.negativo || 0),
        0
      ),
    [chartData]
  );

  const handleSelectBar = (row, sentimentKey) => {
    if (!onDrilldown) return;
    const matched = items.filter(
      (it) =>
        doesItemMatchTerm(it, row.label) &&
        (!sentimentKey || it.sentimento === sentimentKey)
    );
    onDrilldown({
      title: sentimentKey
        ? `${row.label} — ${SENTIMENTO_NOME[sentimentKey]}`
        : `Publicações sobre "${row.label}"`,
      subtitle: "Análise de Sentimento",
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
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {isMarketplace
                  ? "Polaridade e Volume por Busca"
                  : "Análise de Sentimento"}
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              {isMarketplace
                ? "Comparativo dos anúncios encontrados por produto/termo configurado."
                : isRedesSociais
                ? "Comparativo de polaridade por hashtags e keywords monitoradas."
                : "Comparativo de polaridade das Top Keywords registradas para o cliente."}
            </CardDescription>
          </div>

          <ChartTotalBadge
            total={totalExibido}
            suffix={isMarketplace ? "anúncios" : "menções"}
          />
        </div>
      </CardHeader>
      <CardContent className="p-4 md:p-5 pt-2">
        <GroupedSentimentBarChart
          data={chartData}
          onSelectBar={handleSelectBar}
          emptyMessage={
            isMarketplace
              ? "Nenhum anúncio retornado para as buscas configuradas no período."
              : isRedesSociais
              ? "Nenhuma menção encontrada para as hashtags ou keywords deste módulo."
              : "Nenhuma notícia encontrada para as Top Keywords no período selecionado."
          }
        />
      </CardContent>
    </Card>
  );
}
