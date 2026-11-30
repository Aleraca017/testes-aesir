"use client";

import React from "react";
import {
  Calendar,
  Smile,
  Globe,
  MapPin,
  Tag,
  Layers,
  RotateCcw,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";

const PERIOD_PRESETS = [
  { id: "1d", label: "Últimas 24h", days: 1 },
  { id: "7d", label: "Últimos 7 dias", days: 7 },
  { id: "15d", label: "Últimos 15 dias", days: 15 },
  { id: "30d", label: "Últimos 30 dias", days: 30 },
  { id: "custom", label: "Personalizado", days: null },
];

export function computeDateRangeForDays(days) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const endStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const start = new Date(now);
  start.setDate(start.getDate() - Math.max(days - 1, 0));
  const startStr = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;

  return { de: startStr, ate: endStr };
}

const SENTIMENTO_OPTIONS = [
  { value: "POSITIVO", label: "Positivo", color: "#10b981" },
  { value: "NEUTRO", label: "Neutro", color: "#94a3b8" },
  { value: "NEGATIVO", label: "Negativo", color: "#ef4444" },
];

export function DashboardsFilters({
  moduloTipo = "sentimento",
  presetId,
  onSelectPreset,
  draftDe,
  draftAte,
  appliedDe,
  appliedAte,
  onDraftDeChange,
  onDraftAteChange,
  onApplyCustomDates,
  loading,
  filters,
  onFilterChange,
  onClearFilters,
  options,
}) {
  const isRedesSociais = moduloTipo === "redesSociais";
  const isMarketplace = moduloTipo === "marketplace";
  const hasPendingDateChange =
    Boolean(draftDe && draftAte) &&
    (draftDe !== appliedDe || draftAte !== appliedAte);

  const hasActiveLocalFilter = Boolean(
    filters.sentimento ||
      filters.fonte ||
      filters.uf ||
      filters.marca ||
      filters.classificacao
  );

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
      <CardContent className="p-4 md:p-5 space-y-4">
        {/* Linha 1: Radio de Período + Calendário De-Para */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800/80">
          <div className="space-y-2">
            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-zinc-500" />
              Intervalo de publicação
            </Label>
            <div
              role="radiogroup"
              aria-label="Intervalo de publicação"
              className="flex flex-wrap items-center gap-1.5"
            >
              {PERIOD_PRESETS.map((preset) => {
                const isSelected = presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={loading}
                    onClick={() => onSelectPreset(preset)}
                    className={cn(
                      "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer disabled:opacity-50",
                      isSelected
                        ? "bg-zinc-900 text-zinc-50 border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 shadow-2xs"
                        : "bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    )}
                  >
                    <span
                      className={cn(
                        "h-3 w-3 rounded-full border flex items-center justify-center",
                        isSelected
                          ? "border-zinc-50 dark:border-zinc-950"
                          : "border-zinc-400 dark:border-zinc-600"
                      )}
                    >
                      {isSelected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-zinc-50 dark:bg-zinc-950" />
                      )}
                    </span>
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Calendário De - Até */}
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="space-y-1">
              <Label
                htmlFor="filter-date-de"
                className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                De
              </Label>
              <Input
                id="filter-date-de"
                type="date"
                value={draftDe}
                max={draftAte || undefined}
                disabled={loading}
                onChange={(e) => onDraftDeChange(e.target.value)}
                className="h-9 w-40 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              />
            </div>

            <div className="space-y-1">
              <Label
                htmlFor="filter-date-ate"
                className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                Até
              </Label>
              <Input
                id="filter-date-ate"
                type="date"
                value={draftAte}
                min={draftDe || undefined}
                disabled={loading}
                onChange={(e) => onDraftAteChange(e.target.value)}
                className="h-9 w-40 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              />
            </div>

            <Button
              type="button"
              size="sm"
              disabled={loading || !draftDe || !draftAte || !hasPendingDateChange}
              onClick={onApplyCustomDates}
              className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950"
            >
              <Check className="h-3.5 w-3.5 mr-1" />
              Aplicar período
            </Button>
          </div>
        </div>

        {/* Linha 2: Filtros Globais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Sentimento
            </Label>
            <SearchableSelect
              value={filters.sentimento}
              onValueChange={(val) => onFilterChange("sentimento", val)}
              options={SENTIMENTO_OPTIONS}
              placeholder="Todos os sentimentos"
              searchPlaceholder="Buscar sentimento..."
              clearOptionLabel="Todos os sentimentos"
              allowClear
              icon={Smile}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {isMarketplace ? "Plataforma" : "Fonte"}
            </Label>
            <SearchableSelect
              value={filters.fonte}
              onValueChange={(val) => onFilterChange("fonte", val)}
              options={options.fontes}
              placeholder={
                isMarketplace ? "Todas as plataformas" : "Todas as fontes"
              }
              searchPlaceholder={
                isMarketplace ? "Buscar plataforma..." : "Buscar fonte..."
              }
              emptyMessage={
                isMarketplace
                  ? "Nenhuma plataforma no período."
                  : "Nenhuma fonte no período."
              }
              clearOptionLabel={
                isMarketplace ? "Todas as plataformas" : "Todas as fontes"
              }
              allowClear
              icon={Globe}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Estado (UF)
            </Label>
            <SearchableSelect
              value={filters.uf}
              onValueChange={(val) => onFilterChange("uf", val)}
              options={options.ufs}
              placeholder="Todos os estados"
              searchPlaceholder="Buscar UF..."
              emptyMessage="Nenhuma UF no período."
              clearOptionLabel="Todos os estados"
              allowClear
              icon={MapPin}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {isMarketplace
                ? "Cidade"
                : isRedesSociais
                ? "Marca / Perfil"
                : "Marca mencionada"}
            </Label>
            <SearchableSelect
              value={filters.marca}
              onValueChange={(val) => onFilterChange("marca", val)}
              options={options.marcas}
              placeholder={
                isMarketplace
                  ? "Todas as cidades"
                  : isRedesSociais
                  ? "Todos os perfis/marcas"
                  : "Todas as marcas"
              }
              searchPlaceholder={
                isMarketplace
                  ? "Buscar cidade..."
                  : "Buscar marca ou perfil..."
              }
              emptyMessage={
                isMarketplace
                  ? "Nenhuma cidade encontrada."
                  : "Nenhuma menção encontrada."
              }
              clearOptionLabel={
                isMarketplace
                  ? "Todas as cidades"
                  : isRedesSociais
                  ? "Todos os perfis/marcas"
                  : "Todas as marcas"
              }
              allowClear
              icon={isMarketplace ? MapPin : Tag}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {isMarketplace ? "Produto / Busca" : "Assunto (Classificação)"}
            </Label>
            <SearchableSelect
              value={filters.classificacao}
              onValueChange={(val) => onFilterChange("classificacao", val)}
              options={options.classificacoes}
              placeholder={
                isMarketplace ? "Todas as buscas" : "Todos os assuntos"
              }
              searchPlaceholder={
                isMarketplace ? "Buscar produto..." : "Buscar assunto..."
              }
              emptyMessage={
                isMarketplace
                  ? "Nenhuma busca encontrada."
                  : "Nenhum assunto encontrado."
              }
              clearOptionLabel={
                isMarketplace ? "Todas as buscas" : "Todos os assuntos"
              }
              allowClear
              icon={Layers}
            />
          </div>
        </div>

        {hasActiveLocalFilter && (
          <div className="flex items-center justify-end pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
              className="h-7 px-2.5 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Limpar filtros ativos
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
