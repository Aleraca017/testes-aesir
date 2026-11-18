"use client";

import React, { useMemo } from "react";
import { MapPin, Building2, Loader2, RefreshCw } from "lucide-react";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import { useCidadesPorUf } from "@/hooks/use-cidades-por-uf";
import { cn } from "@/lib/utils";

/**
 * Componente reutilizável para seleção encadeada de UF e Cidade (municípios via BUSCA_CIDADES_URL).
 */
export function UfCidadeSelect({
  uf = "",
  cidade = "",
  onUfChange,
  onCidadeChange,
  disabled = false,
  ufDisabled = false,
  cidadeDisabled = false,
  required = false,
  ufLabel = "UF",
  cidadeLabel = "Cidade",
  className,
}) {
  const {
    cidades,
    loading: loadingCidades,
    error: errorCidades,
    reload: reloadCidades,
  } = useCidadesPorUf(uf, { enabled: Boolean(uf) });

  const ufOptions = useMemo(
    () =>
      BRASIL_UFS.map((item) => ({
        value: item.value,
        label: item.sigla,
        description: item.nome,
      })),
    []
  );

  const cidadeOptions = useMemo(() => {
    const list = cidades.map((item) => ({
      value: item.value,
      label: item.label,
      description: item.codigoIbge ? `IBGE: ${item.codigoIbge}` : undefined,
    }));

    if (
      cidade &&
      !list.some((opt) => opt.value === cidade)
    ) {
      return [{ value: cidade, label: cidade }, ...list];
    }

    return list;
  }, [cidades, cidade]);

  const handleSelectUf = (nextUf) => {
    const cleanUf = nextUf || "";
    if (cleanUf !== uf) {
      onUfChange?.(cleanUf);
      onCidadeChange?.("");
    }
  };

  return (
    <div className={cn("grid grid-cols-1 sm:grid-cols-12 gap-4", className)}>
      {/* Seleção de UF */}
      <div className="sm:col-span-4 space-y-2">
        <Label htmlFor="uf-select" className="flex items-center gap-1.5">
          <span>
            {ufLabel}
            {required ? " *" : ""}
          </span>
        </Label>
        <SearchableSelect
          id="uf-select"
          value={uf}
          onValueChange={handleSelectUf}
          options={ufOptions}
          placeholder="Selecione a UF..."
          searchPlaceholder="Buscar UF ou estado..."
          emptyMessage="Nenhuma UF encontrada."
          disabled={disabled || ufDisabled}
          icon={MapPin}
        />
      </div>

      {/* Seleção de Cidade */}
      <div className="sm:col-span-8 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="cidade-select" className="flex items-center gap-1.5">
            <span>
              {cidadeLabel}
              {required ? " *" : ""}
            </span>
          </Label>

          {loadingCidades && (
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-3 w-3 animate-spin" />
              Carregando cidades...
            </span>
          )}

          {!loadingCidades && errorCidades && uf && (
            <button
              type="button"
              onClick={reloadCidades}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline dark:text-red-400 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Tentar novamente
            </button>
          )}
        </div>

        <SearchableSelect
          id="cidade-select"
          value={cidade}
          onValueChange={(val) => onCidadeChange?.(val || "")}
          options={cidadeOptions}
          placeholder={
            !uf
              ? "Selecione primeiro uma UF..."
              : loadingCidades
              ? "Carregando municípios..."
              : "Selecione a cidade..."
          }
          searchPlaceholder="Buscar município..."
          emptyMessage={
            errorCidades
              ? errorCidades
              : "Nenhum município encontrado para esta UF."
          }
          disabled={disabled || cidadeDisabled || !uf || loadingCidades}
          icon={Building2}
        />

        {errorCidades && (
          <p className="text-[11px] text-red-600 dark:text-red-400">
            {errorCidades}
          </p>
        )}
      </div>
    </div>
  );
}
