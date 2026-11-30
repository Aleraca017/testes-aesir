"use client";

import React, { useMemo } from "react";
import { PieChart } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ChartTotalBadge, DonutSourcesChart } from "./chart-primitives";

export function PrincipaisFontesCard({
  items = [],
  moduloConfig,
  onDrilldown,
}) {
  const isRedesSociais = moduloConfig?.tipo === "redesSociais";
  const isMarketplace = moduloConfig?.tipo === "marketplace";

  const top5Fontes = useMemo(() => {
    const counts = new Map();
    for (const item of items) {
      const fonte = item.fonte || "Não informada";
      counts.set(fonte, (counts.get(fonte) || 0) + 1);
    }

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([label, value]) => ({ label, value }));
  }, [items]);

  const totalTop5 = useMemo(
    () => top5Fontes.reduce((acc, s) => acc + (s.value || 0), 0),
    [top5Fontes]
  );

  const handleSelectSource = (seg) => {
    if (!onDrilldown) return;
    const matched = items.filter(
      (it) => (it.fonte || "Não informada") === seg.label
    );
    onDrilldown({
      title: `Fonte: ${seg.label}`,
      subtitle: "Principais Fontes (Top 5)",
      items: matched,
      quickFilter: {
        field: "fonte",
        value: seg.label,
        label: `Filtrar todas as dashboards pela fonte "${seg.label}"`,
      },
    });
  };

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
      <CardHeader className="p-4 md:p-5 pb-2">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {isMarketplace
                  ? "Anúncios por Plataforma"
                  : "Principais Fontes (Top 5)"}
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              {isMarketplace
                ? "Distribuição dos anúncios coletados por plataforma de marketplace."
                : isRedesSociais
                ? "Plataformas e origens com maior volume de menções no período."
                : "Portais e veículos de imprensa mais retornados no período."}
            </CardDescription>
          </div>

          <ChartTotalBadge
            total={totalTop5}
            suffix={isMarketplace ? "anúncios" : "publicações"}
          />
        </div>
      </CardHeader>
      <CardContent className="p-4 md:p-5 pt-2">
        <DonutSourcesChart
          data={top5Fontes}
          onSelectSource={handleSelectSource}
          emptyMessage="Nenhuma fonte registrada para os filtros atuais."
        />
      </CardContent>
    </Card>
  );
}
