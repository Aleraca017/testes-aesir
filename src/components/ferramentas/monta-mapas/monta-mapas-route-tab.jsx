"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Car,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  MousePointerClick,
  Navigation,
  Plus,
  Route,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip } from "@/components/ui/tooltip";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  COLOR_PRESETS,
  formatDistanceKm,
  formatDurationSeconds,
  getStopLetter,
} from "@/lib/monta-mapas-utils";
import { cn } from "@/lib/utils";

function RouteStopRow({
  index,
  totalCount,
  stop,
  availablePins,
  onSelectStop,
  onClearStop,
  onMoveStop,
  onRemoveSlot,
}) {
  const { apiFetch } = useApiAuth();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [remoteResults, setRemoteResults] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);

  const letter = getStopLetter(index);
  const roleLabel =
    index === 0
      ? `Origem (${letter})`
      : index === totalCount - 1 && totalCount >= 2
      ? `Destino (${letter})`
      : `Parada (${letter})`;

  const localPinMatches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term.length < 2) return [];
    const matches = [];
    for (const p of availablePins) {
      const hay = `${p.title || ""} ${p.description || ""}`.toLowerCase();
      if (hay.includes(term)) {
        matches.push(p);
        if (matches.length >= 6) break;
      }
    }
    return matches;
  }, [query, availablePins]);

  const handleSearch = async (e) => {
    e?.preventDefault?.();
    const term = query.trim();
    if (term.length < 3) {
      toast.info("Digite pelo menos 3 caracteres", {
        description: "Informe um endereço, CEP ou coordenadas (lat, lng).",
      });
      return;
    }

    setSearching(true);
    setShowDropdown(true);
    try {
      const params = new URLSearchParams({ q: term });
      const res = await apiFetch(
        `/api/ferramentas/monta-mapas/geocodificar?${params.toString()}`,
        { method: "GET", cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Erro na busca", {
          description: data?.error || "Não foi possível localizar.",
        });
        setRemoteResults([]);
        return;
      }
      setRemoteResults(Array.isArray(data?.resultados) ? data.resultados : []);
    } catch {
      toast.error("Falha ao buscar endereço");
    } finally {
      setSearching(false);
    }
  };

  const choose = (opt) => {
    onSelectStop(index, {
      label: opt.label || opt.title || `Ponto ${letter}`,
      subtitle: opt.subtitle || opt.description || "",
      latitude: opt.latitude,
      longitude: opt.longitude,
    });
    setQuery("");
    setRemoteResults([]);
    setShowDropdown(false);
  };

  const hasDropdown =
    showDropdown && (localPinMatches.length > 0 || remoteResults.length > 0);

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
              index === 0
                ? "bg-emerald-600"
                : index === totalCount - 1
                ? "bg-rose-600"
                : "bg-amber-600"
            )}
          >
            {letter}
          </span>
          <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            {roleLabel}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {index > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Subir ponto"
              onClick={() => onMoveStop(index, index - 1)}
              className="h-6 w-6 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ArrowUp className="h-3 w-3" />
            </Button>
          )}
          {index < totalCount - 1 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Descer ponto"
              onClick={() => onMoveStop(index, index + 1)}
              className="h-6 w-6 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ArrowDown className="h-3 w-3" />
            </Button>
          )}
          {stop && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Limpar ponto"
              onClick={() => onClearStop(index)}
              className="h-6 w-6 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <X className="h-3 w-3" />
            </Button>
          )}
          {totalCount > 2 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Remover parada"
              onClick={() => onRemoveSlot(index)}
              className="h-6 w-6 text-zinc-400 hover:text-red-600"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>

      {stop && (
        <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
          <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
            {stop.label}
          </p>
          <p className="font-mono text-[10px] text-zinc-400">
            {stop.latitude.toFixed(6)}, {stop.longitude.toFixed(6)}
          </p>
        </div>
      )}

      <form onSubmit={handleSearch} className="relative">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
            <Input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowDropdown(e.target.value.trim().length >= 2);
              }}
              placeholder="Endereço, CEP, lat/lng ou pin..."
              className="h-8 pl-8 pr-2 text-xs bg-white dark:bg-zinc-950"
            />
          </div>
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
        </div>

        {hasDropdown && (
          <div className="mt-1.5 max-h-44 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-950 space-y-0.5">
            {localPinMatches.length > 0 && (
              <>
                <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Pins no mapa
                </div>
                {localPinMatches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => choose(p)}
                    className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.title}</p>
                      {p.description && (
                        <p className="truncate text-[10px] text-zinc-500">
                          {p.description}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </>
            )}

            {remoteResults.length > 0 && (
              <>
                <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Endereços / CEP
                </div>
                {remoteResults.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => choose(r)}
                    className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.label}</p>
                      {r.subtitle && (
                        <p className="truncate text-[10px] text-zinc-500">
                          {r.subtitle}
                        </p>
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

export function MontaMapasRouteTab({
  routes = [],
  activeRouteId,
  availablePins = [],
  isDrawingRoute,
  calculatingRoute,
  onToggleDrawMode,
  onSelectRoute,
  onCreateRoute,
  onDeleteRoute,
  onUpdateRouteMeta,
  onSetStop,
  onClearStop,
  onAddStopSlot,
  onRemoveStopSlot,
  onMoveStopSlot,
  onReverseStops,
  onClearRoute,
  onRecalculateRoute,
}) {
  const activeRoute =
    routes.find((r) => r.id === activeRouteId) || routes[0] || null;

  const filledStops = useMemo(
    () =>
      (activeRoute?.stops || []).filter(
        (s) =>
          s &&
          typeof s.latitude === "number" &&
          typeof s.longitude === "number"
      ),
    [activeRoute]
  );

  const googleMapsUrl = useMemo(() => {
    if (filledStops.length < 2) return null;
    const first = filledStops[0];
    const last = filledStops[filledStops.length - 1];
    const middle = filledStops.slice(1, -1);
    const params = new URLSearchParams({
      api: "1",
      origin: `${first.latitude},${first.longitude}`,
      destination: `${last.latitude},${last.longitude}`,
    });
    if (middle.length > 0) {
      params.set(
        "waypoints",
        middle.map((s) => `${s.latitude},${s.longitude}`).join("|")
      );
    }
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }, [filledStops]);

  if (!activeRoute) return null;

  const validCount = filledStops.length;

  return (
    <div className="space-y-4">
      {/* Seletor de múltiplas rotas */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Rotas no Mapa ({routes.length})
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCreateRoute}
            className="h-7 px-2 text-[11px]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Rota
          </Button>
        </div>

        <div className="space-y-1.5">
          {routes.map((r) => {
            const isActive = r.id === activeRoute.id;
            const count = r.stops.filter(Boolean).length;
            return (
              <div
                key={r.id}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors",
                  isActive
                    ? "border-blue-500/50 bg-blue-500/5 dark:border-blue-500/40"
                    : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectRoute(r.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-white shadow-xs"
                    style={{ backgroundColor: r.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {r.name}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      {count} ponto(s)
                      {r.result?.distanceKm
                        ? ` • ${formatDistanceKm(r.result.distanceKm)}`
                        : ""}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <Tooltip
                    content={r.visible ? "Ocultar rota" : "Exibir rota"}
                    className="inline-flex"
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={r.visible ? "Ocultar rota" : "Exibir rota"}
                      onClick={() =>
                        onUpdateRouteMeta(r.id, { visible: !r.visible })
                      }
                      className="h-7 w-7 text-zinc-500"
                    >
                      {r.visible ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 opacity-50" />
                      )}
                    </Button>
                  </Tooltip>
                  {routes.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remover rota"
                      onClick={() => onDeleteRoute(r.id)}
                      className="h-7 w-7 text-zinc-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Configurações da Rota Ativa */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 space-y-3">
        <div className="space-y-1.5">
          <Label className="text-[11px] font-semibold">Nome da Rota</Label>
          <Input
            type="text"
            value={activeRoute.name}
            onChange={(e) =>
              onUpdateRouteMeta(activeRoute.id, { name: e.target.value })
            }
            className="h-8 text-xs"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateRouteMeta(activeRoute.id, { mode: "driving" }, true)
            }
            className={cn(
              "rounded-lg border py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
              activeRoute.mode === "driving"
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300"
            )}
          >
            Via Rodoviária
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateRouteMeta(activeRoute.id, { mode: "straight_line" }, true)
            }
            className={cn(
              "rounded-lg border py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
              activeRoute.mode === "straight_line"
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300"
            )}
          >
            Linha Reta
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {COLOR_PRESETS.slice(0, 7).map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.name}
                onClick={() =>
                  onUpdateRouteMeta(activeRoute.id, { color: c.hex })
                }
                className={cn(
                  "h-5 w-5 rounded-full border-2 cursor-pointer",
                  activeRoute.color === c.hex
                    ? "border-zinc-950 scale-110 dark:border-white"
                    : "border-transparent"
                )}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={activeRoute.dashed}
              onChange={(e) =>
                onUpdateRouteMeta(activeRoute.id, { dashed: e.target.checked })
              }
              className="accent-blue-600"
            />
            Tracejada
          </label>
        </div>

        <label className="flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={activeRoute.showStops !== false}
            onChange={(e) =>
              onUpdateRouteMeta(activeRoute.id, {
                showStops: e.target.checked,
              })
            }
            className="accent-blue-600"
          />
          Exibir marcadores A, B, C... na rota
        </label>
      </div>

      {/* Botão Traçar Clicando no Mapa */}
      <button
        type="button"
        onClick={onToggleDrawMode}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer",
          isDrawingRoute
            ? "border-blue-600 bg-blue-600 text-white shadow-md"
            : "border-dashed border-blue-500/40 bg-blue-500/5 text-blue-700 hover:bg-blue-500/10 dark:text-blue-300"
        )}
      >
        <MousePointerClick className="h-4 w-4" />
        {isDrawingRoute
          ? "Modo desenho ATIVO — Clique no mapa para adicionar paradas (clique para sair)"
          : "Desenhar rota clicando direto no mapa"}
      </button>

      {/* Paradas */}
      <div className="space-y-2">
        {activeRoute.stops.map((stop, idx) => (
          <RouteStopRow
            key={`${activeRoute.id}-stop-${idx}`}
            index={idx}
            totalCount={activeRoute.stops.length}
            stop={stop}
            availablePins={availablePins}
            onSelectStop={(i, pt) => onSetStop(activeRoute.id, i, pt)}
            onClearStop={(i) => onClearStop(activeRoute.id, i)}
            onMoveStop={(from, to) => onMoveStopSlot(activeRoute.id, from, to)}
            onRemoveSlot={(i) => onRemoveStopSlot(activeRoute.id, i)}
          />
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={activeRoute.stops.length >= 25}
          onClick={() => onAddStopSlot(activeRoute.id)}
          className="flex-1 h-8 text-xs border-dashed"
        >
          <Plus className="h-3.5 w-3.5" />
          Parada ({activeRoute.stops.length}/25)
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={validCount < 2}
          onClick={() => onReverseStops(activeRoute.id)}
          className="h-8 px-2.5 text-xs"
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          Inverter
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          disabled={validCount < 2 || calculatingRoute}
          onClick={() => onRecalculateRoute(activeRoute.id)}
          className="flex-1 h-9 text-xs"
        >
          {calculatingRoute ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Calculando...
            </>
          ) : (
            <>
              <Route className="h-4 w-4" />
              Calcular Rota ({validCount} ponto{validCount === 1 ? "" : "s"})
            </>
          )}
        </Button>

        {(validCount > 0 || activeRoute.result) && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Limpar paradas da rota"
            onClick={() => onClearRoute(activeRoute.id)}
            className="h-9 w-9 shrink-0"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Resultado */}
      {activeRoute.result && (
        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <Navigation className="h-3.5 w-3.5 text-blue-500" />
              Resumo da Rota
            </span>
            <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
              {activeRoute.result.mode === "straight_line" ||
              activeRoute.result.fallback
                ? "Linha reta"
                : "Rodoviária"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2 dark:border-zinc-800 dark:bg-zinc-900/50">
              <span className="flex items-center gap-1 text-[10px] uppercase text-zinc-500">
                <Car className="h-3 w-3" />
                Distância
              </span>
              <p className="text-sm font-bold">
                {formatDistanceKm(activeRoute.result.distanceKm)}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2 dark:border-zinc-800 dark:bg-zinc-900/50">
              <span className="flex items-center gap-1 text-[10px] uppercase text-zinc-500">
                <Clock className="h-3 w-3" />
                Tempo est.
              </span>
              <p className="text-sm font-bold">
                {formatDurationSeconds(activeRoute.result.durationSeconds)}
              </p>
            </div>
          </div>

          {activeRoute.result.notice && (
            <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{activeRoute.result.notice}</span>
            </div>
          )}

          {googleMapsUrl && (
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir no Google Maps
            </a>
          )}
        </div>
      )}
    </div>
  );
}
