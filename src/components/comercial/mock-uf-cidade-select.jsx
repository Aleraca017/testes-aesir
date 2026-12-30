"use client";

import React, { useMemo } from "react";
import { MapPin, Building2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import { cn } from "@/lib/utils";

const MOCK_CIDADES_POR_UF = {
  SP: ["São Paulo", "Campinas", "Santos", "Sorocaba", "Ribeirão Preto", "Jundiaí", "Guarulhos", "São José dos Campos"],
  RJ: ["Rio de Janeiro", "Niterói", "Duque de Caxias", "Nova Iguaçu", "Campos dos Goytacazes"],
  MG: ["Belo Horizonte", "Uberlândia", "Contagem", "Betim", "Juiz de Fora", "Montes Claros"],
  PR: ["Curitiba", "Londrina", "Maringá", "Ponta Grossa", "Cascavel", "Paranaguá"],
  SC: ["Florianópolis", "Joinville", "Itajaí", "Blumenau", "Chapecó"],
  RS: ["Porto Alegre", "Caxias do Sul", "Canoas", "Pelotas", "Rio Grande"],
  GO: ["Goiânia", "Anápolis", "Aparecida de Goiânia", "Rio Verde"],
  BA: ["Salvador", "Feira de Santana", "Vitória da Conquista", "Camaçari"],
  PE: ["Recife", "Jaboatão dos Guararapes", "Caruaru", "Suape"],
  CE: ["Fortaleza", "Caucaia", "Juazeiro do Norte", "Maracanaú"],
  DF: ["Brasília"],
  ES: ["Vitória", "Vila Velha", "Serra", "Cariacica"],
  MT: ["Cuiabá", "Rondonópolis", "Várzea Grande", "Sinop"],
  MS: ["Campo Grande", "Dourados", "Três Lagoas"],
  PA: ["Belém", "Ananindeua", "Marabá", "Barcarena"],
  AM: ["Manaus", "Itacoatiara", "Parintins"],
};

/**
 * Seletor UF + Cidade 100% local para demonstrações do módulo Comercial (sem chamadas de API).
 */
export function MockUfCidadeSelect({
  uf = "",
  cidade = "",
  onUfChange,
  onCidadeChange,
  disabled = false,
  required = false,
  ufLabel = "UF",
  cidadeLabel = "Cidade",
  className,
}) {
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
    if (!uf) return [];
    const base = MOCK_CIDADES_POR_UF[uf] || [`Capital (${uf})`, `Polo Logístico (${uf})`];
    const list = base.map((nome) => ({
      value: nome,
      label: nome,
    }));
    if (cidade && !list.some((opt) => opt.value === cidade)) {
      return [{ value: cidade, label: cidade }, ...list];
    }
    return list;
  }, [uf, cidade]);

  const handleSelectUf = (nextUf) => {
    const cleanUf = nextUf || "";
    if (cleanUf !== uf) {
      onUfChange?.(cleanUf);
      onCidadeChange?.("");
    }
  };

  return (
    <div className={cn("grid grid-cols-1 sm:grid-cols-12 gap-4", className)}>
      <div className="sm:col-span-4 space-y-2">
        <Label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
          <span>
            {ufLabel}
            {required ? " *" : ""}
          </span>
        </Label>
        <SearchableSelect
          value={uf}
          onValueChange={handleSelectUf}
          options={ufOptions}
          placeholder="Selecione a UF..."
          searchPlaceholder="Buscar UF ou estado..."
          emptyMessage="Nenhuma UF encontrada."
          disabled={disabled}
          icon={MapPin}
        />
      </div>

      <div className="sm:col-span-8 space-y-2">
        <Label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
          <span>
            {cidadeLabel}
            {required ? " *" : ""}
          </span>
        </Label>
        <SearchableSelect
          value={cidade}
          onValueChange={(val) => onCidadeChange?.(val || "")}
          options={cidadeOptions}
          placeholder={!uf ? "Selecione primeiro uma UF..." : "Selecione a cidade..."}
          searchPlaceholder="Buscar município..."
          emptyMessage="Nenhum município encontrado."
          disabled={disabled || !uf}
          icon={Building2}
        />
      </div>
    </div>
  );
}
