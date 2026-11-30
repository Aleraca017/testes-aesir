"use client";

import React, { useMemo, useState } from "react";
import {
  ExternalLink,
  Search,
  Globe,
  MapPin,
  Clock,
  Layers,
  Filter,
  TrendingDown,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SENTIMENTO_BADGE = {
  POSITIVO:
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  NEUTRO:
    "bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700",
  NEGATIVO:
    "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
};

const SENTIMENTO_LABEL = {
  POSITIVO: "Positivo",
  NEUTRO: "Neutro",
  NEGATIVO: "Negativo",
};

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function DrilldownSheet({
  drilldown,
  onClose,
  onApplyQuickFilter,
}) {
  const [search, setSearch] = useState("");
  const open = Boolean(drilldown);

  const items = useMemo(() => {
    const raw = Array.isArray(drilldown?.items) ? drilldown.items : [];
    const sorted = [...raw].sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const q = search.trim().toLocaleLowerCase("pt-BR");
    if (!q) return sorted;

    return sorted.filter(
      (it) =>
        (it.titulo || "").toLocaleLowerCase("pt-BR").includes(q) ||
        (it.fonte || "").toLocaleLowerCase("pt-BR").includes(q) ||
        (it.cidadeUf || "").toLocaleLowerCase("pt-BR").includes(q) ||
        (it.classificacao || "").toLocaleLowerCase("pt-BR").includes(q)
    );
  }, [drilldown, search]);

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setSearch("");
          onClose?.();
        }
      }}
    >
      <SheetContent
        onClose={() => {
          setSearch("");
          onClose?.();
        }}
        className="w-full sm:max-w-xl lg:w-[600px] p-5 sm:p-6 flex flex-col justify-start gap-4"
      >
        <SheetHeader className="pb-4">
          <div className="flex items-center gap-2 flex-wrap">
            <SheetTitle className="text-base sm:text-lg">
              {drilldown?.title || "Publicações selecionadas"}
            </SheetTitle>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
              {drilldown?.items?.length || 0}
            </span>
          </div>
          {drilldown?.subtitle && (
            <SheetDescription className="text-xs">
              {drilldown.subtitle}
            </SheetDescription>
          )}

          {drilldown?.quickFilter && onApplyQuickFilter && (
            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onApplyQuickFilter(drilldown.quickFilter);
                  setSearch("");
                  onClose?.();
                }}
                className="h-8 text-xs border-zinc-200 dark:border-zinc-800"
              >
                <Filter className="h-3.5 w-3.5 mr-1.5" />
                {drilldown.quickFilter.label}
              </Button>
            </div>
          )}
        </SheetHeader>

        {(drilldown?.items?.length || 0) > 4 && (
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, fonte, cidade ou assunto..."
              className="h-9 pl-8 text-xs bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {items.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Nenhuma publicação encontrada para esta busca.
            </div>
          ) : (
            items.map((item) => {
              const dateFormatted = item.ts
                ? new Date(item.ts).toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "";

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 p-3.5 space-y-2 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                      {item.titulo}
                    </h4>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {typeof item.price === "number" &&
                        Number.isFinite(item.price) && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30">
                            {brlFormatter.format(item.price)}
                          </span>
                        )}
                      {item.priceDropped &&
                        typeof item.previousPrice === "number" &&
                        Number.isFinite(item.previousPrice) && (
                          <span
                            title={`Antes: ${brlFormatter.format(item.previousPrice)}`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          >
                            <TrendingDown className="h-2.5 w-2.5" />
                          </span>
                        )}
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-semibold border",
                          SENTIMENTO_BADGE[item.sentimento] ||
                            SENTIMENTO_BADGE.NEUTRO
                        )}
                      >
                        {SENTIMENTO_LABEL[item.sentimento] || "Neutro"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {item.fonte && (
                      <span className="inline-flex items-center gap-1">
                        <Globe className="h-3 w-3" />
                        {item.fonte}
                      </span>
                    )}
                    {dateFormatted && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {dateFormatted}
                      </span>
                    )}
                    {item.cidadeUf && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {item.cidadeUf}
                      </span>
                    )}
                    {item.classificacao && (
                      <span className="inline-flex items-center gap-1">
                        <Layers className="h-3 w-3" />
                        {item.classificacao}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-1 min-w-0">
                      {(item.marcas || []).slice(0, 3).map((m) => (
                        <span
                          key={`m-${m}`}
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300"
                        >
                          {m}
                        </span>
                      ))}
                      {(item.palavrasChave || []).slice(0, 4).map((kw) => (
                        <span
                          key={`kw-${kw}`}
                          className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>

                    {item.urlNoticia && (
                      <a
                        href={item.urlNoticia}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white shrink-0 underline-offset-2 hover:underline"
                      >
                        Abrir fonte
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
