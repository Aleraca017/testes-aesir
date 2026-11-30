"use client";

import React, { useMemo } from "react";
import { MapPin, AtSign } from "lucide-react";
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
import { doesItemMatchTerm } from "./dashboard-helpers";

const SENTIMENTO_NOME = {
  POSITIVO: "Positivo",
  NEUTRO: "Neutro",
  NEGATIVO: "Negativo",
};

function matchesCidadeAlvo(item, cidadeAlvo) {
  const normalizedAlvo = cidadeAlvo.trim().toLocaleLowerCase("pt-BR");
  const [nomeCidadeAlvo] = normalizedAlvo.split(" - ").map((s) => s.trim());
  const itemCidadeUf = (item.cidadeUf || "").toLocaleLowerCase("pt-BR");
  const itemCidade = (item.cidade || "").toLocaleLowerCase("pt-BR");

  return (
    (itemCidadeUf && itemCidadeUf === normalizedAlvo) ||
    (!item.uf && itemCidade && itemCidade === nomeCidadeAlvo)
  );
}

export function CidadesInteresseCard({
  items = [],
  moduloConfig,
  onDrilldown,
}) {
  const isRedesSociais = moduloConfig?.tipo === "redesSociais";
  const isMarketplace = moduloConfig?.tipo === "marketplace";

  const { rows, mode } = useMemo(() => {
    if (isRedesSociais) {
      const configuredPerfis = Array.isArray(moduloConfig?.perfis)
        ? moduloConfig.perfis
        : [];

      const perfisList =
        configuredPerfis.length > 0
          ? configuredPerfis.slice(0, 6)
          : Array.from(
              items.reduce((acc, it) => {
                for (const p of it.perfis || []) {
                  acc.set(p, (acc.get(p) || 0) + 1);
                }
                return acc;
              }, new Map())
            )
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([p]) => p);

      const perfilRows = perfisList.map((perfil) => {
        const cleanPerfil = perfil.replace(/^@+/, "");
        let positivo = 0;
        let neutro = 0;
        let negativo = 0;

        for (const item of items) {
          if (!doesItemMatchTerm(item, cleanPerfil)) continue;
          if (item.sentimento === "POSITIVO") positivo += 1;
          else if (item.sentimento === "NEGATIVO") negativo += 1;
          else neutro += 1;
        }

        return {
          label: `@${cleanPerfil}`,
          positivo,
          neutro,
          negativo,
        };
      });

      return { rows: perfilRows, mode: "perfis" };
    }

    const configuredCidades = Array.isArray(moduloConfig?.cidadesInteresse)
      ? moduloConfig.cidadesInteresse
      : [];

    let targetCidades = configuredCidades.slice(0, 7);

    if (targetCidades.length === 0) {
      const cityCounts = new Map();
      for (const item of items) {
        if (!item.cidadeUf) continue;
        cityCounts.set(item.cidadeUf, (cityCounts.get(item.cidadeUf) || 0) + 1);
      }
      targetCidades = Array.from(cityCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([c]) => c);
    }

    const cidadeRows = targetCidades.map((cidadeAlvo) => {
      let positivo = 0;
      let neutro = 0;
      let negativo = 0;

      for (const item of items) {
        if (!matchesCidadeAlvo(item, cidadeAlvo)) continue;
        if (item.sentimento === "POSITIVO") positivo += 1;
        else if (item.sentimento === "NEGATIVO") negativo += 1;
        else neutro += 1;
      }

      return {
        label: cidadeAlvo,
        positivo,
        neutro,
        negativo,
      };
    });

    return { rows: cidadeRows, mode: "cidades" };
  }, [isRedesSociais, moduloConfig, items]);

  const totalExibido = useMemo(
    () =>
      rows.reduce(
        (acc, r) => acc + (r.positivo || 0) + (r.neutro || 0) + (r.negativo || 0),
        0
      ),
    [rows]
  );

  const handleSelectBar = (row, sentimentKey) => {
    if (!onDrilldown) return;
    if (mode === "perfis") {
      const clean = row.label.replace(/^@+/, "");
      const matched = items.filter(
        (it) =>
          doesItemMatchTerm(it, clean) &&
          (!sentimentKey || it.sentimento === sentimentKey)
      );
      onDrilldown({
        title: sentimentKey
          ? `${row.label} — ${SENTIMENTO_NOME[sentimentKey]}`
          : `Publicações de ${row.label}`,
        subtitle: "Perfis Monitorados",
        items: matched,
      });
      return;
    }

    const matched = items.filter(
      (it) =>
        matchesCidadeAlvo(it, row.label) &&
        (!sentimentKey || it.sentimento === sentimentKey)
    );
    const ufPart = row.label.split(" - ")[1]?.trim()?.toUpperCase() || "";

    onDrilldown({
      title: sentimentKey
        ? `${row.label} — ${SENTIMENTO_NOME[sentimentKey]}`
        : `Publicações em ${row.label}`,
      subtitle: "Cidades de Interesse",
      items: matched,
      quickFilter: ufPart
        ? {
            field: "uf",
            value: ufPart,
            label: `Filtrar todas as dashboards pelo estado ${ufPart}`,
          }
        : undefined,
    });
  };

  const Icon = mode === "perfis" ? AtSign : MapPin;

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
      <CardHeader className="p-4 md:p-5 pb-2">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Icon className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {mode === "perfis"
                  ? "Perfis Monitorados"
                  : isMarketplace
                  ? "Anúncios por Cidade Monitorada"
                  : "Cidades de Interesse"}
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400">
              {mode === "perfis"
                ? "Comparativo de sentimento das publicações ligadas aos perfis cadastrados."
                : isMarketplace
                ? "Comparativo dos anúncios vinculados às cidades cadastradas nas buscas."
                : "Comparativo de sentimento das notícias pertencentes às cidades cadastradas."}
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
          data={rows}
          onSelectBar={handleSelectBar}
          emptyMessage={
            mode === "perfis"
              ? "Nenhuma menção encontrada para os perfis monitorados no período."
              : isMarketplace
              ? "Nenhum anúncio vinculado às cidades monitoradas no período selecionado."
              : "Nenhuma notícia vinculada às cidades de interesse no período selecionado."
          }
        />
      </CardContent>
    </Card>
  );
}
