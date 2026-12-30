"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  MousePointerClick,
  Navigation,
  Plus,
  Route,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip } from "@/components/ui/tooltip";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  CADASTROS_META,
  CADASTRO_ORDER,
  formatDistanceKm,
  formatDurationSeconds,
  formatTelefone,
  getGoogleMapsDirectionsUrl,
  getItemDisplaySubtitle,
  getItemDisplayTitle,
  getStopLetter,
  getStopRole,
  haversineKm,
} from "@/lib/sgr-cadastros";
import { cn } from "@/lib/utils";

const MAX_ROUTE_STOPS = 15;

function StopPicker({
  index,
  totalCount,
  point,
  loadedCadastros,
  onSelectPoint,
  onClearPoint,
  onRemoveSlot,
  onMoveSlot,
}) {
  const { apiFetch } = useApiAuth();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [remoteResults, setRemoteResults] = useState([]);
  const [showResults, setShowResults] = useState(false);

  const letter = getStopLetter(index);
  const role = getStopRole(index, totalCount);
  const title =
    role === "origin"
      ? `Origem (Ponto ${letter})`
      : role === "destination"
      ? `Destino Final (Ponto ${letter})`
      : `Parada ${index} (Ponto ${letter})`;

  const badgeBg =
    role === "origin"
      ? "bg-emerald-600"
      : role === "destination"
      ? "bg-rose-600"
      : "bg-amber-600";

  // Sugestões instantâneas a partir dos cadastros atualmente carregados no mapa
  const localMatches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term.length < 2) return [];

    const matches = [];
    for (const cadastroId of CADASTRO_ORDER) {
      const items = loadedCadastros[cadastroId] || [];
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        const haystack = [
          it.nome,
          it.codigo,
          it.armario,
          it.msan,
          it.cidade,
          it.uf,
          it.endereco,
          it.nomeGrupo,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (haystack.includes(term)) {
          matches.push({
            id: `local-${it.id}`,
            label: getItemDisplayTitle(it),
            subtitle: getItemDisplaySubtitle(it) || it.endereco,
            latitude: it.latitude,
            longitude: it.longitude,
            source: it.fonte,
            cadastroMeta: CADASTROS_META[it.fonte],
          });
          if (matches.length >= 8) return matches;
        }
      }
    }
    return matches;
  }, [query, loadedCadastros]);

  const handleSearchRemote = async (e) => {
    e?.preventDefault?.();
    const term = query.trim();
    if (term.length < 3) {
      toast.info("Digite ao menos 3 caracteres", {
        description: "Informe endereço, cidade, CEP ou coordenadas (lat, lng).",
      });
      return;
    }

    setSearching(true);
    setShowResults(true);
    try {
      const params = new URLSearchParams({ q: term });
      const res = await apiFetch(
        `/api/ferramentas/sgr/geocodificar?${params.toString()}`,
        { method: "GET", cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Erro na busca", {
          description: data?.error || "Não foi possível localizar este endereço.",
        });
        setRemoteResults([]);
        return;
      }
      const list = Array.isArray(data?.resultados) ? data.resultados : [];
      setRemoteResults(list);
      if (list.length === 0 && localMatches.length === 0) {
        toast.info("Nenhum local encontrado", {
          description: "Tente um CEP, cidade ou coordenadas (lat, lng).",
        });
      }
    } catch {
      toast.error("Falha ao buscar localização");
    } finally {
      setSearching(false);
    }
  };

  const handleChooseOption = (opt) => {
    onSelectPoint(index, {
      label: opt.label,
      subtitle: opt.subtitle,
      latitude: opt.latitude,
      longitude: opt.longitude,
      source: opt.source,
    });
    setQuery("");
    setRemoteResults([]);
    setShowResults(false);
  };

  const hasDropdown =
    showResults && (localMatches.length > 0 || remoteResults.length > 0);

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2.5">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white shrink-0",
              badgeBg
            )}
          >
            {letter}
          </span>
          <Tooltip
            content={title}
            onlyWhenTruncated
            hideFromScreenReader
            className="min-w-0"
          >
            <Label className="block truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {title}
            </Label>
          </Tooltip>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {index > 0 && (
            <Tooltip content={`Mover ponto ${letter} para cima`} className="inline-flex">
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Mover ponto ${letter} para cima`}
                onClick={() => onMoveSlot(index, index - 1)}
                className="h-6 w-6 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <ArrowUp className="h-3 w-3" />
              </Button>
            </Tooltip>
          )}

          {index < totalCount - 1 && (
            <Tooltip content={`Mover ponto ${letter} para baixo`} className="inline-flex">
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Mover ponto ${letter} para baixo`}
                onClick={() => onMoveSlot(index, index + 1)}
                className="h-6 w-6 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <ArrowDown className="h-3 w-3" />
              </Button>
            </Tooltip>
          )}

          {point && (
            <Tooltip content={`Limpar ponto ${letter}`} className="inline-flex">
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Limpar ponto ${letter}`}
                onClick={() => onClearPoint(index)}
                className="h-6 w-6 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <X className="h-3 w-3" />
              </Button>
            </Tooltip>
          )}

          {totalCount > 2 && (
            <Tooltip content={`Remover parada ${letter}`} className="inline-flex">
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Remover parada ${letter}`}
                onClick={() => onRemoveSlot(index)}
                className="h-6 w-6 text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </Tooltip>
          )}
        </div>
      </div>

      {point && (
        <div className="rounded-lg border border-zinc-200/90 bg-white px-2.5 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950">
          <Tooltip
            content={point.label}
            onlyWhenTruncated
            hideFromScreenReader
            className="min-w-0"
          >
            <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {point.label}
            </p>
          </Tooltip>
          {point.subtitle && (
            <Tooltip
              content={point.subtitle}
              onlyWhenTruncated
              hideFromScreenReader
              className="min-w-0"
            >
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {point.subtitle}
              </p>
            </Tooltip>
          )}
          <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
            {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}
          </p>
        </div>
      )}

      <form onSubmit={handleSearchRemote} className="relative">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
            <Input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowResults(e.target.value.trim().length >= 2);
              }}
              onFocus={() => {
                if (query.trim().length >= 2) setShowResults(true);
              }}
              placeholder="CEP, endereço, lat/lng ou item carregado..."
              className="h-8 pl-8 pr-2 text-xs bg-white dark:bg-zinc-950"
            />
          </div>
          <Tooltip
            content="Buscar endereço, cidade, CEP ou coordenadas"
            className="inline-flex shrink-0"
          >
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={searching}
              className="h-8 px-2.5 text-xs shrink-0"
            >
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                "Buscar"
              )}
            </Button>
          </Tooltip>
        </div>

        {hasDropdown && (
          <div className="mt-1.5 max-h-52 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-950 space-y-0.5">
            {localMatches.length > 0 && (
              <>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Carregados no mapa
                </div>
                {localMatches.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChooseOption(opt)}
                    className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                  >
                    <span
                      className="mt-1 h-2 w-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: opt.cadastroMeta?.color || "#71717a",
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <Tooltip
                        content={opt.label}
                        onlyWhenTruncated
                        hideFromScreenReader
                        className="min-w-0"
                      >
                        <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {opt.label}
                        </p>
                      </Tooltip>
                      {opt.subtitle && (
                        <Tooltip
                          content={opt.subtitle}
                          onlyWhenTruncated
                          hideFromScreenReader
                          className="min-w-0"
                        >
                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                            {opt.subtitle}
                          </p>
                        </Tooltip>
                      )}
                    </div>
                  </button>
                ))}
              </>
            )}

            {remoteResults.length > 0 && (
              <>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Endereços / CEP
                </div>
                {remoteResults.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChooseOption(opt)}
                    className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                    <div className="min-w-0 flex-1">
                      <Tooltip
                        content={opt.label}
                        onlyWhenTruncated
                        hideFromScreenReader
                        className="min-w-0"
                      >
                        <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {opt.label}
                        </p>
                      </Tooltip>
                      {opt.subtitle && (
                        <Tooltip
                          content={opt.subtitle}
                          onlyWhenTruncated
                          hideFromScreenReader
                          className="min-w-0"
                        >
                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                            {opt.subtitle}
                          </p>
                        </Tooltip>
                      )}
                    </div>
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

export function SgrRoutePanel({
  stops,
  routeResult,
  calculating,
  loadedCadastros,
  activeCadastros,
  onSetStop,
  onClearStop,
  onAddStopSlot,
  onRemoveStopSlot,
  onMoveStopSlot,
  onReverseStops,
  onClearRoute,
  onCalculateRoute,
}) {
  const [showSteps, setShowSteps] = useState(false);

  const filledStopsWithIndex = useMemo(() => {
    const out = [];
    stops.forEach((s, idx) => {
      if (
        s &&
        typeof s.latitude === "number" &&
        typeof s.longitude === "number"
      ) {
        out.push({ stop: s, index: idx, letter: getStopLetter(idx) });
      }
    });
    return out;
  }, [stops]);

  const filledCount = filledStopsWithIndex.length;
  const directionsUrl = getGoogleMapsDirectionsUrl(stops);

  // Último ponto de destino preenchido (índice >= 1) para sugerir agentes próximos
  const finalTargetEntry = useMemo(() => {
    for (let i = filledStopsWithIndex.length - 1; i >= 0; i -= 1) {
      if (filledStopsWithIndex[i].index >= 1) {
        return filledStopsWithIndex[i];
      }
    }
    return null;
  }, [filledStopsWithIndex]);

  const nearestAgents = useMemo(() => {
    if (!finalTargetEntry) return [];
    const target = finalTargetEntry.stop;
    const candidates = [];

    if (activeCadastros.agentes_aesir) {
      for (const ag of loadedCadastros.agentes_aesir || []) {
        if (ag.ativo === false) continue;
        candidates.push({
          ...ag,
          distKm: haversineKm(
            target.latitude,
            target.longitude,
            ag.latitude,
            ag.longitude
          ),
        });
      }
    }

    if (activeCadastros.agentes_sci2) {
      for (const ag of loadedCadastros.agentes_sci2 || []) {
        if (!ag.ativo) continue;
        candidates.push({
          ...ag,
          distKm: haversineKm(
            target.latitude,
            target.longitude,
            ag.latitude,
            ag.longitude
          ),
        });
      }
    }

    candidates.sort((a, b) => a.distKm - b.distKm);
    return candidates.slice(0, 5);
  }, [finalTargetEntry, activeCadastros, loadedCadastros]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-100/70 px-2.5 py-2 text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
        <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-blue-500" />
        <span>
          Clique com o <strong>botão direito</strong> no mapa para marcar um
          ponto ou solicitar apoio.
        </span>
      </div>

      <div className="space-y-2.5">
        {stops.map((point, index) => (
          <StopPicker
            key={`stop-${index}`}
            index={index}
            totalCount={stops.length}
            point={point}
            loadedCadastros={loadedCadastros}
            onSelectPoint={onSetStop}
            onClearPoint={onClearStop}
            onRemoveSlot={onRemoveStopSlot}
            onMoveSlot={onMoveStopSlot}
          />
        ))}
      </div>

      {/* Controles para adicionar paradas / inverter ordem */}
      <div className="flex items-center gap-2">
        <Tooltip
          content={`Adicionar nova parada na rota (máximo ${MAX_ROUTE_STOPS} pontos)`}
          className="flex-1 min-w-0"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={stops.length >= MAX_ROUTE_STOPS}
            onClick={onAddStopSlot}
            className="w-full h-8 text-xs border-dashed"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar parada ({stops.length}/{MAX_ROUTE_STOPS})
          </Button>
        </Tooltip>

        <Tooltip
          content="Inverter toda a sequência dos pontos da rota"
          className="inline-flex shrink-0"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={filledCount < 2}
            onClick={onReverseStops}
            className="h-8 px-2.5 text-xs shrink-0"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Inverter
          </Button>
        </Tooltip>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          disabled={filledCount < 2 || calculating}
          onClick={onCalculateRoute}
          className="flex-1 h-9 text-xs"
        >
          {calculating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Calculando rota...
            </>
          ) : (
            <>
              <Route className="h-4 w-4" />
              Calcular Rota ({filledCount} ponto{filledCount === 1 ? "" : "s"})
            </>
          )}
        </Button>

        {(filledCount > 0 || stops.length > 2 || routeResult) && (
          <Tooltip
            content="Limpar todas as paradas e remover a rota"
            className="inline-flex shrink-0"
          >
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Limpar rota e paradas"
              onClick={onClearRoute}
              className="h-9 w-9 shrink-0"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </Tooltip>
        )}
      </div>

      {routeResult && (
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Navigation className="h-3.5 w-3.5 text-blue-500" />
              Resultado da Rota
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                routeResult.fallback
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                  : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30"
              )}
            >
              {routeResult.fallback ? "Linha reta" : "Via rodoviária"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
              <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Car className="h-3 w-3" />
                Distância total
              </span>
              <p className="mt-0.5 text-base font-bold text-zinc-950 dark:text-zinc-50">
                {formatDistanceKm(routeResult.distanceKm)}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
              <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Clock className="h-3 w-3" />
                Tempo estimado
              </span>
              <p className="mt-0.5 text-base font-bold text-zinc-950 dark:text-zinc-50">
                {formatDurationSeconds(routeResult.durationSeconds)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 px-0.5">
            <span>Soma em linha reta:</span>
            <strong className="font-mono text-zinc-700 dark:text-zinc-300">
              {formatDistanceKm(routeResult.straightDistanceKm)}
            </strong>
          </div>

          {/* Detalhamento por trecho quando houver 3+ pontos (paradas) */}
          {Array.isArray(routeResult.legs) && routeResult.legs.length > 1 && (
            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Trechos por parada
              </p>
              {routeResult.legs.map((leg, i) => {
                const fromEntry = filledStopsWithIndex[leg.fromIndex];
                const toEntry = filledStopsWithIndex[leg.toIndex];
                const fromLbl = fromEntry?.letter || getStopLetter(leg.fromIndex);
                const toLbl = toEntry?.letter || getStopLetter(leg.toIndex);
                const segmentDesc = `${fromLbl} (${fromEntry?.stop?.label || "Origem"}) → ${toLbl} (${toEntry?.stop?.label || "Parada"})`;

                return (
                  <div
                    key={`leg-${i}`}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <Tooltip
                      content={segmentDesc}
                      onlyWhenTruncated
                      hideFromScreenReader
                      className="min-w-0 flex-1"
                    >
                      <span className="block truncate font-medium text-zinc-800 dark:text-zinc-200">
                        {fromLbl} → {toLbl}
                        {toEntry?.stop?.label ? ` • ${toEntry.stop.label}` : ""}
                      </span>
                    </Tooltip>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      {formatDistanceKm(leg.distanceKm)}
                      {leg.durationSeconds !== null
                        ? ` • ${formatDurationSeconds(leg.durationSeconds)}`
                        : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {routeResult.notice && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{routeResult.notice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {directionsUrl && (
              <Tooltip
                content="Abrir trajeto completo com todas as paradas no Google Maps"
                className="flex-1 min-w-0"
              >
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir no Google Maps
                </a>
              </Tooltip>
            )}

            {Array.isArray(routeResult.steps) && routeResult.steps.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowSteps((v) => !v)}
                className="h-8 text-xs"
              >
                Itinerário ({routeResult.steps.length})
                {showSteps ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </Button>
            )}
          </div>

          {showSteps &&
            Array.isArray(routeResult.steps) &&
            routeResult.steps.length > 0 && (
              <div className="max-h-48 overflow-y-auto border-t border-zinc-200 pt-2 dark:border-zinc-800 space-y-1.5">
                {routeResult.steps.map((st, idx) => (
                  <div
                    key={`${idx}-${st.instruction}`}
                    className="flex items-start justify-between gap-2 text-[11px] rounded-md px-2 py-1 hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-zinc-800 dark:text-zinc-200">
                        {idx + 1}. {st.instruction}
                      </p>
                      {st.street && (
                        <Tooltip
                          content={st.street}
                          onlyWhenTruncated
                          hideFromScreenReader
                          className="min-w-0"
                        >
                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                            {st.street}
                          </p>
                        </Tooltip>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                      {formatDistanceKm((st.distanceMeters || 0) / 1000)}
                    </span>
                  </div>
                ))}
              </div>
            )}
        </div>
      )}

      {finalTargetEntry && nearestAgents.length > 0 && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            <UserCheck className="h-3.5 w-3.5 shrink-0" />
            <Tooltip
              content={`Agentes mais próximos do Ponto ${finalTargetEntry.letter} (${finalTargetEntry.stop.label})`}
              onlyWhenTruncated
              hideFromScreenReader
              className="min-w-0 flex-1"
            >
              <span className="block truncate">
                Agentes próximos de {finalTargetEntry.letter}
              </span>
            </Tooltip>
          </div>
          <div className="space-y-1.5">
            {nearestAgents.map((ag) => {
              const subLine = `~${formatDistanceKm(ag.distKm)} (linha reta)${
                ag.telefone ? ` • ${formatTelefone(ag.telefone)}` : ""
              }`;
              return (
                <div
                  key={ag.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="min-w-0 flex-1">
                    <Tooltip
                      content={ag.nome}
                      onlyWhenTruncated
                      hideFromScreenReader
                      className="min-w-0"
                    >
                      <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {ag.nome}
                      </p>
                    </Tooltip>
                    <Tooltip
                      content={subLine}
                      onlyWhenTruncated
                      hideFromScreenReader
                      className="min-w-0"
                    >
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                        {subLine}
                      </p>
                    </Tooltip>
                  </div>
                  <Tooltip
                    content="Definir este agente como Origem (A)"
                    className="inline-flex shrink-0"
                  >
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onSetStop(0, {
                          label: ag.nome,
                          subtitle: getItemDisplaySubtitle(ag),
                          latitude: ag.latitude,
                          longitude: ag.longitude,
                          source: ag.fonte,
                        })
                      }
                      className="h-7 px-2 text-[10px] shrink-0"
                    >
                      Usar A
                    </Button>
                  </Tooltip>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
