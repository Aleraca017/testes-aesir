"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Camera,
  ClipboardPaste,
  Columns3,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Flame,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  MapPinned,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Route,
  Save,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip } from "@/components/ui/tooltip";
import { useTheme } from "@/components/theme-provider";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
import {
  COLOR_PRESETS,
  HEATMAP_GRADIENTS,
  MAP_STYLE_LIST,
  MAP_TILE_STYLES,
  PIN_SHAPES,
  SAMPLE_TRACKER_CSV,
  createClientUid,
  formatDistanceKm,
  formatDurationSeconds,
} from "@/lib/monta-mapas-utils";
import {
  buildPointsFromMappedSheet,
  parsePastedSpreadsheetText,
  parseSpreadsheetFile,
} from "@/lib/monta-mapas-spreadsheet";
import { exportMontaMapasToPng } from "@/lib/monta-mapas-png";
import { SpreadsheetMapperSheet } from "./spreadsheet-mapper-sheet";
import { MontaMapasRouteTab } from "./monta-mapas-route-tab";
import { cn } from "@/lib/utils";

const MontaMapasCanvas = dynamic(
  () => import("./monta-mapas-canvas").then((mod) => mod.MontaMapasCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-zinc-100 text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
        <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
        <span className="text-xs font-medium">
          Inicializando mapa Leaflet...
        </span>
      </div>
    ),
  }
);

const INITIAL_MANUAL_LAYER = {
  id: "manual",
  name: "Pins Manuais",
  color: "#2563eb",
  shape: "pin",
  visible: true,
  showPins: true,
  includeInHeatmap: true,
  connectTrajectory: false,
  points: [],
};

const INITIAL_ROUTE = {
  id: "route-1",
  name: "Rota Principal",
  color: "#2563eb",
  mode: "driving",
  dashed: false,
  visible: true,
  showStops: true,
  weight: 4.5,
  stops: [null, null],
  result: null,
};

const TABS = [
  { id: "planilha", label: "Planilha", icon: FileSpreadsheet },
  { id: "pins", label: "Pins", icon: MapPin },
  { id: "rotas", label: "Rotas", icon: Route },
  { id: "calor", label: "Calor", icon: Flame },
  { id: "png", label: "PNG", icon: Camera },
];

const CURSOR_MODES = [
  { id: "navigate", label: "Navegar", icon: MousePointer2 },
  { id: "add_pin", label: "+ Pin", icon: MapPin },
  { id: "draw_route", label: "+ Rota", icon: Route },
  { id: "add_heat", label: "+ Calor", icon: Flame },
];

export function MontaMapasView() {
  const { theme } = useTheme();
  const { apiFetch } = useApiAuth();

  const mapApiRef = useRef(null);
  const fileInputRef = useRef(null);
  const projectInputRef = useRef(null);
  const routeReqIdsRef = useRef({});

  // Layout & navegação
  const [panelOpen, setPanelOpen] = useState(true);
  const [activeTab, setActiveTab] = useState("planilha");
  const [mapStyle, setMapStyle] = useState("auto");
  const [cursorMode, setCursorMode] = useState("navigate");
  const [clusteringEnabled, setClusteringEnabled] = useState(false);
  const [showPinLabels, setShowPinLabels] = useState(false);
  const [canvasNotice, setCanvasNotice] = useState(false);

  // Camadas de dados
  const [manualLayer, setManualLayer] = useState(INITIAL_MANUAL_LAYER);
  const [sheetLayers, setSheetLayers] = useState([]);
  const [manualHeatPoints, setManualHeatPoints] = useState([]);
  const [pinSearch, setPinSearch] = useState("");

  // Rotas
  const [routes, setRoutes] = useState([INITIAL_ROUTE]);
  const [activeRouteId, setActiveRouteId] = useState("route-1");
  const [calculatingRouteId, setCalculatingRouteId] = useState(null);

  // Mapa de calor
  const [heatmapConfig, setHeatmapConfig] = useState({
    enabled: false,
    radius: 26,
    blur: 18,
    opacity: 0.78,
    gradient: "thermal",
    includeManualHeat: true,
  });

  // Exportação PNG
  const [exportOptions, setExportOptions] = useState({
    title: "Mapa Operacional AESIR",
    subtitle: "",
    includeHeader: true,
    includeLegend: true,
    showPinLabels: false,
    scale: 2,
  });
  const [exportingPng, setExportingPng] = useState(false);

  // Planilha / Mapeamento de Colunas
  const [draggingFile, setDraggingFile] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [mapperOpen, setMapperOpen] = useState(false);
  const [pendingWorkbook, setPendingWorkbook] = useState(null);
  const [editingSheetTarget, setEditingSheetTarget] = useState(null);
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pastedText, setPastedText] = useState("");

  // Menu de contexto & Modal de Pin
  const [contextMenu, setContextMenu] = useState(null);
  const [pinModal, setPinModal] = useState({
    open: false,
    mode: "create",
    layerId: "manual",
    pinId: null,
    title: "",
    description: "",
    latitude: "",
    longitude: "",
    color: "",
  });
  const [pinAddrQuery, setPinAddrQuery] = useState("");
  const [searchingPinAddr, setSearchingPinAddr] = useState(false);
  const [pinAddrResults, setPinAddrResults] = useState([]);

  const handleMapApiReady = useCallback((api) => {
    mapApiRef.current = api;
  }, []);

  useEscapeToClose(pinModal.open, () =>
    setPinModal((p) => ({ ...p, open: false }))
  );

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (contextMenu) setContextMenu(null);
      else if (cursorMode !== "navigate") setCursorMode("navigate");
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [contextMenu, cursorMode]);

  // Todas as camadas unificadas (planilhas + manual)
  const allPinLayers = useMemo(
    () => [...sheetLayers, manualLayer],
    [sheetLayers, manualLayer]
  );

  const allVisiblePins = useMemo(() => {
    const list = [];
    for (const layer of allPinLayers) {
      if (!layer.visible || layer.showPins === false) continue;
      for (const p of layer.points) {
        list.push({ ...p, layerId: layer.id, layerName: layer.name, layerColor: layer.color });
      }
    }
    return list;
  }, [allPinLayers]);

  const filteredPinList = useMemo(() => {
    const q = pinSearch.trim().toLowerCase();
    const list = [];
    for (const layer of allPinLayers) {
      if (!layer.visible) continue;
      for (const p of layer.points) {
        if (q) {
          const hay = `${p.title || ""} ${p.description || ""} ${layer.name}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({ ...p, layerId: layer.id, layerName: layer.name, layerColor: layer.color });
        if (list.length >= 250) return list;
      }
    }
    return list;
  }, [allPinLayers, pinSearch]);

  const heatmapPoints = useMemo(() => {
    if (!heatmapConfig.enabled) return [];
    const pts = [];
    for (const layer of allPinLayers) {
      if (!layer.visible || !layer.includeInHeatmap) continue;
      for (const p of layer.points) {
        pts.push({
          latitude: p.latitude,
          longitude: p.longitude,
          weight: p.weight || 1,
        });
      }
    }
    if (heatmapConfig.includeManualHeat) {
      for (const hp of manualHeatPoints) {
        pts.push(hp);
      }
    }
    return pts;
  }, [allPinLayers, manualHeatPoints, heatmapConfig]);

  const totalPinsCount = useMemo(
    () => allPinLayers.reduce((acc, l) => acc + (l.visible ? l.points.length : 0), 0),
    [allPinLayers]
  );

  // ---------- Handlers de Planilha ----------

  const openMapperForWorkbook = useCallback((workbook, existingLayer = null) => {
    setPendingWorkbook(workbook);
    setEditingSheetTarget(
      existingLayer
        ? {
            layerId: existingLayer.id,
            config: existingLayer.mappingConfig,
          }
        : null
    );
    setMapperOpen(true);
  }, []);

  const handleFileSelected = useCallback(
    async (file) => {
      if (!file) return;
      setParsingFile(true);
      try {
        const workbook = await parseSpreadsheetFile(file);
        openMapperForWorkbook(workbook, null);
      } catch (err) {
        toast.error("Não foi possível ler a planilha", {
          description: err?.message || "Verifique o formato do arquivo.",
        });
      } finally {
        setParsingFile(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    },
    [openMapperForWorkbook]
  );

  const handleImportPasted = () => {
    try {
      const workbook = parsePastedSpreadsheetText(pastedText, "Planilha Colada");
      setPasteBoxOpen(false);
      setPastedText("");
      openMapperForWorkbook(workbook, null);
    } catch (err) {
      toast.error("Dados inválidos", { description: err?.message });
    }
  };

  const handleLoadTrackerSample = () => {
    try {
      const workbook = parsePastedSpreadsheetText(
        SAMPLE_TRACKER_CSV,
        "Rastreador_Exemplo_ABC1D23.csv"
      );
      openMapperForWorkbook(workbook, null);
    } catch (err) {
      toast.error("Erro ao carregar exemplo", { description: err?.message });
    }
  };

  const handleConfirmSheetMapping = ({ config, headers, dataRows }) => {
    const isEditing = Boolean(editingSheetTarget?.layerId);
    const layerId = isEditing
      ? editingSheetTarget.layerId
      : createClientUid("sheet");

    const { points, stats } = buildPointsFromMappedSheet({
      headers,
      dataRows,
      mapping: config,
      ignoreZeroCoords: config.ignoreZeroCoords,
      layerId,
    });

    if (points.length === 0) {
      toast.warning("Nenhum ponto válido", {
        description: "Confira as colunas de Latitude e Longitude.",
      });
      return;
    }

    const newLayer = {
      id: layerId,
      name: config.layerName?.trim() || "Planilha Importada",
      fileName: pendingWorkbook?.fileName || "planilha",
      color: config.color || "#2563eb",
      shape: config.shape || "pin",
      visible: true,
      showPins: config.showPins !== false,
      includeInHeatmap: config.includeInHeatmap !== false,
      connectTrajectory: Boolean(config.connectTrajectory),
      points,
      stats,
      workbook: pendingWorkbook,
      mappingConfig: { ...config, layerId },
    };

    setSheetLayers((prev) =>
      isEditing
        ? prev.map((l) => (l.id === layerId ? newLayer : l))
        : [newLayer, ...prev]
    );

    // Se o usuário marcou apenas Calor e desmarcou Pins, ativa Mapa de Calor automaticamente
    if (!newLayer.showPins && newLayer.includeInHeatmap) {
      setHeatmapConfig((prev) => ({ ...prev, enabled: true }));
    }

    setMapperOpen(false);
    setPendingWorkbook(null);
    setEditingSheetTarget(null);

    toast.success(
      isEditing ? "Camada atualizada" : "Planilha plotada no mapa",
      {
        description: `${points.length.toLocaleString("pt-BR")} ponto(s) em "${newLayer.name}".`,
      }
    );

    setTimeout(() => {
      mapApiRef.current?.fitPoints(
        points.map((p) => [p.latitude, p.longitude])
      );
    }, 100);
  };

  const handleUpdateSheetLayer = (layerId, patch) => {
    setSheetLayers((prev) =>
      prev.map((l) => (l.id === layerId ? { ...l, ...patch } : l))
    );
  };

  const handleDeleteSheetLayer = (layerId) => {
    setSheetLayers((prev) => prev.filter((l) => l.id !== layerId));
    toast.info("Camada removida");
  };

  // ---------- Handlers de Rotas ----------

  const calculateRouteById = useCallback(
    async (routeId, stopsList, mode) => {
      const filled = (stopsList || []).filter(
        (s) =>
          s &&
          typeof s.latitude === "number" &&
          typeof s.longitude === "number"
      );

      if (filled.length < 2) {
        routeReqIdsRef.current[routeId] =
          (routeReqIdsRef.current[routeId] || 0) + 1;
        setRoutes((prev) =>
          prev.map((r) => (r.id === routeId ? { ...r, result: null } : r))
        );
        return;
      }

      const reqId = (routeReqIdsRef.current[routeId] || 0) + 1;
      routeReqIdsRef.current[routeId] = reqId;
      setCalculatingRouteId(routeId);

      try {
        const res = await apiFetch("/api/ferramentas/monta-mapas/rota", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: mode === "straight_line" ? "straight_line" : "driving",
            waypoints: filled.map((pt) => ({
              lat: pt.latitude,
              lng: pt.longitude,
            })),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (routeReqIdsRef.current[routeId] !== reqId) return;

        if (!res.ok) {
          toast.error("Erro ao calcular rota", {
            description: data?.error || "Não foi possível calcular.",
          });
          return;
        }

        setRoutes((prev) =>
          prev.map((r) => (r.id === routeId ? { ...r, result: data } : r))
        );
      } catch {
        if (routeReqIdsRef.current[routeId] === reqId) {
          toast.error("Falha de comunicação ao calcular rota");
        }
      } finally {
        if (routeReqIdsRef.current[routeId] === reqId) {
          setCalculatingRouteId((cur) => (cur === routeId ? null : cur));
        }
      }
    },
    [apiFetch]
  );

  const commitRouteStops = useCallback(
    (routeId, nextStops, overrideMode = null) => {
      let targetMode = overrideMode;
      setRoutes((prev) =>
        prev.map((r) => {
          if (r.id !== routeId) return r;
          if (!targetMode) targetMode = r.mode;
          return { ...r, stops: nextStops };
        })
      );
      calculateRouteById(routeId, nextStops, targetMode || "driving");
    },
    [calculateRouteById]
  );

  const handleCreateRoute = () => {
    const newId = createClientUid("route");
    const colorPick = COLOR_PRESETS[routes.length % COLOR_PRESETS.length].hex;
    const newRoute = {
      id: newId,
      name: `Rota ${routes.length + 1}`,
      color: colorPick,
      mode: "driving",
      dashed: false,
      visible: true,
      showStops: true,
      weight: 4.5,
      stops: [null, null],
      result: null,
    };
    setRoutes((prev) => [...prev, newRoute]);
    setActiveRouteId(newId);
    setActiveTab("rotas");
  };

  const handleDeleteRoute = (routeId) => {
    if (routes.length <= 1) return;
    const next = routes.filter((r) => r.id !== routeId);
    setRoutes(next);
    if (activeRouteId === routeId && next[0]) {
      setActiveRouteId(next[0].id);
    }
  };

  const handleUpdateRouteMeta = (routeId, patch, recalculate = false) => {
    const current = routes.find((r) => r.id === routeId);
    setRoutes((prev) =>
      prev.map((r) => (r.id === routeId ? { ...r, ...patch } : r))
    );
    if (recalculate && current) {
      const stops = patch.stops || current.stops;
      const mode = patch.mode || current.mode;
      if (stops) calculateRouteById(routeId, stops, mode);
    }
  };

  const handleConvertSheetToRoute = (layer) => {
    if (!layer?.points || layer.points.length < 2) {
      toast.info("São necessários ao menos 2 pontos para montar uma rota.");
      return;
    }

    // Amostra até 25 pontos preservando início, fim e sequência
    const pts = layer.points;
    let selected = pts;
    if (pts.length > 25) {
      selected = [];
      for (let i = 0; i < 25; i += 1) {
        const idx = Math.round((i * (pts.length - 1)) / 24);
        selected.push(pts[idx]);
      }
    }

    const stops = selected.map((p) => ({
      label: p.title,
      subtitle: p.description || "",
      latitude: p.latitude,
      longitude: p.longitude,
    }));

    const newId = createClientUid("route");
    const newRoute = {
      id: newId,
      name: `Rota - ${layer.name}`.slice(0, 42),
      color: layer.color || "#2563eb",
      mode: "driving",
      dashed: false,
      visible: true,
      showStops: true,
      weight: 4.5,
      stops,
      result: null,
    };

    setRoutes((prev) => [...prev, newRoute]);
    setActiveRouteId(newId);
    setActiveTab("rotas");
    calculateRouteById(newId, stops, "driving");
    toast.success("Rota criada a partir da planilha", {
      description: `${stops.length} parada(s) adicionada(s).`,
    });
  };

  const handleAddPointToActiveRoute = useCallback(
    (point) => {
      const target =
        routes.find((r) => r.id === activeRouteId) || routes[0];
      if (!target) return;

      const nextStops = [...target.stops];
      const emptyIdx = nextStops.findIndex((s) => !s);
      if (emptyIdx !== -1) {
        nextStops[emptyIdx] = point;
      } else if (nextStops.length < 25) {
        nextStops.push(point);
      } else {
        toast.warning("Limite de 25 pontos por rota atingido");
        return;
      }
      commitRouteStops(target.id, nextStops, target.mode);
    },
    [routes, activeRouteId, commitRouteStops]
  );

  // ---------- Handlers de Pins Manuais / Edição ----------

  const openCreatePinModal = useCallback((lat = "", lng = "") => {
    setPinAddrQuery("");
    setPinAddrResults([]);
    setPinModal({
      open: true,
      mode: "create",
      layerId: "manual",
      pinId: null,
      title: "",
      description: "",
      latitude: lat !== "" ? String(Number(lat).toFixed(6)) : "",
      longitude: lng !== "" ? String(Number(lng).toFixed(6)) : "",
      color: "",
    });
  }, []);

  const openEditPinModal = useCallback((layerId, pin) => {
    setPinAddrQuery("");
    setPinAddrResults([]);
    setPinModal({
      open: true,
      mode: "edit",
      layerId,
      pinId: pin.id,
      title: pin.title || "",
      description: pin.description || "",
      latitude: String(pin.latitude),
      longitude: String(pin.longitude),
      color: pin.color || "",
    });
  }, []);

  const handleSearchPinAddress = async (e) => {
    e?.preventDefault?.();
    const q = pinAddrQuery.trim();
    if (q.length < 3) return;
    setSearchingPinAddr(true);
    try {
      const params = new URLSearchParams({ q });
      const res = await apiFetch(
        `/api/ferramentas/monta-mapas/geocodificar?${params.toString()}`,
        { method: "GET", cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      setPinAddrResults(Array.isArray(data?.resultados) ? data.resultados : []);
    } catch {
      toast.error("Erro ao buscar endereço");
    } finally {
      setSearchingPinAddr(false);
    }
  };

  const handleSavePinModal = (e) => {
    e.preventDefault();
    const lat = Number(String(pinModal.latitude).replace(",", "."));
    const lng = Number(String(pinModal.longitude).replace(",", "."));
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      toast.error("Coordenadas inválidas", {
        description: "Informe Latitude (-90 a 90) e Longitude (-180 a 180).",
      });
      return;
    }

    const title = pinModal.title.trim() || "Pin sem título";
    const description = pinModal.description.trim();
    const color = pinModal.color || undefined;

    if (pinModal.mode === "create") {
      const newPin = {
        id: createClientUid("pin"),
        title,
        description,
        latitude: lat,
        longitude: lng,
        weight: 1,
        color,
      };
      setManualLayer((prev) => ({
        ...prev,
        visible: true,
        showPins: true,
        points: [...prev.points, newPin],
      }));
      toast.success("Pin adicionado ao mapa");
      mapApiRef.current?.flyToPoint(lat, lng, 14);
    } else if (pinModal.layerId === "manual") {
      setManualLayer((prev) => ({
        ...prev,
        points: prev.points.map((p) =>
          p.id === pinModal.pinId
            ? { ...p, title, description, latitude: lat, longitude: lng, color }
            : p
        ),
      }));
      toast.success("Pin atualizado");
    } else {
      setSheetLayers((prev) =>
        prev.map((l) =>
          l.id === pinModal.layerId
            ? {
                ...l,
                points: l.points.map((p) =>
                  p.id === pinModal.pinId
                    ? { ...p, title, description, latitude: lat, longitude: lng, color }
                    : p
                ),
              }
            : l
        )
      );
      toast.success("Pin atualizado");
    }

    setPinModal((prev) => ({ ...prev, open: false }));
  };

  const handleDeletePin = useCallback((layerId, pinId) => {
    if (layerId === "manual") {
      setManualLayer((prev) => ({
        ...prev,
        points: prev.points.filter((p) => p.id !== pinId),
      }));
    } else {
      setSheetLayers((prev) =>
        prev.map((l) =>
          l.id === layerId
            ? { ...l, points: l.points.filter((p) => p.id !== pinId) }
            : l
        )
      );
    }
    toast.info("Pin removido");
  }, []);

  // ---------- Handlers de Clique e Context Menu no Mapa ----------

  const handleMapClickAction = useCallback(
    ({ latitude, longitude }) => {
      if (cursorMode === "add_pin") {
        openCreatePinModal(latitude, longitude);
        return;
      }
      if (cursorMode === "draw_route") {
        const target =
          routes.find((r) => r.id === activeRouteId) || routes[0];
        if (!target) return;
        const nextStops = [...target.stops];
        const emptyIdx = nextStops.findIndex((s) => !s);
        const label = `Ponto ${
          emptyIdx !== -1 ? emptyIdx + 1 : nextStops.length + 1
        }`;
        const stopObj = {
          label,
          subtitle: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
          latitude,
          longitude,
        };
        if (emptyIdx !== -1) nextStops[emptyIdx] = stopObj;
        else if (nextStops.length < 25) nextStops.push(stopObj);
        else {
          toast.warning("Limite de 25 paradas por rota");
          return;
        }
        commitRouteStops(target.id, nextStops, target.mode);
        return;
      }
      if (cursorMode === "add_heat") {
        setHeatmapConfig((prev) => ({ ...prev, enabled: true }));
        setManualHeatPoints((prev) => [
          ...prev,
          { id: createClientUid("heat"), latitude, longitude, weight: 1 },
        ]);
      }
    },
    [cursorMode, openCreatePinModal, routes, activeRouteId, commitRouteStops]
  );

  // ---------- Enquadramento Geral & Cópia & PNG ----------

  const handleFitAll = () => {
    const coords = [];
    for (const p of allVisiblePins) {
      coords.push([p.latitude, p.longitude]);
    }
    for (const hp of heatmapPoints) {
      coords.push([hp.latitude, hp.longitude]);
    }
    for (const r of routes) {
      if (!r.visible) continue;
      if (r.result?.coordinates?.length) {
        coords.push(...r.result.coordinates);
      } else {
        for (const s of r.stops) {
          if (s && typeof s.latitude === "number") {
            coords.push([s.latitude, s.longitude]);
          }
        }
      }
    }
    if (coords.length === 0) {
      toast.info("Nada para enquadrar no mapa ainda.");
      return;
    }
    mapApiRef.current?.fitPoints(coords);
  };

  const handleCopyText = useCallback(async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} copiado`, { description: String(value) });
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }, []);

  const handleExportPng = async ({ copyToClipboard = false } = {}) => {
    const map = mapApiRef.current?.getMap?.();
    if (!map) {
      toast.error("O mapa ainda está sendo inicializado.");
      return;
    }

    setExportingPng(true);
    try {
      const heatmapCanvas = mapApiRef.current?.getHeatmapCanvas?.() || null;
      const res = await exportMontaMapasToPng({
        map,
        heatmapCanvas,
        mapStyle,
        theme,
        pinLayers: allPinLayers,
        routes,
        heatmapConfig,
        exportOptions: {
          ...exportOptions,
          showPinLabels: exportOptions.showPinLabels || showPinLabels,
        },
      });

      if (copyToClipboard) {
        if (
          typeof ClipboardItem === "undefined" ||
          !navigator.clipboard?.write
        ) {
          throw new Error(
            "Seu navegador não permite copiar imagens diretamente. Use Baixar PNG."
          );
        }
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": res.blob }),
        ]);
        toast.success("Imagem PNG copiada para a área de transferência!", {
          description: `${res.width}×${res.height} px`,
        });
      } else {
        const url = URL.createObjectURL(res.blob);
        const a = document.createElement("a");
        const stamp = new Date()
          .toISOString()
          .slice(0, 16)
          .replace("T", "_")
          .replace(":", "-");
        a.href = url;
        a.download = `monta-mapas-${stamp}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success("Exemplo exportado em PNG", {
          description: `${res.width}×${res.height} px (${res.tilesLoaded}/${res.tilesTotal} blocos do mapa).`,
        });
      }
    } catch (err) {
      toast.error("Erro ao gerar PNG", {
        description: err?.message || "Não foi possível exportar a imagem.",
      });
    } finally {
      setExportingPng(false);
    }
  };

  // ---------- Salvar / Carregar Projeto JSON ----------

  const handleSaveProjectJson = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      mapStyle,
      clusteringEnabled,
      showPinLabels,
      manualLayer,
      sheetLayers: sheetLayers.map((l) => ({
        ...l,
        workbook: undefined,
      })),
      manualHeatPoints,
      heatmapConfig,
      routes,
      exportOptions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `projeto-monta-mapas-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Projeto salvo em JSON");
  };

  const handleLoadProjectJson = async (file) => {
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== "object") throw new Error("Arquivo inválido");

      if (data.mapStyle) {
        setMapStyle(MAP_TILE_STYLES[data.mapStyle] ? data.mapStyle : "auto");
      }
      if (typeof data.clusteringEnabled === "boolean") {
        setClusteringEnabled(data.clusteringEnabled);
      }
      if (typeof data.showPinLabels === "boolean") {
        setShowPinLabels(data.showPinLabels);
      }
      if (data.manualLayer) setManualLayer(data.manualLayer);
      if (Array.isArray(data.sheetLayers)) setSheetLayers(data.sheetLayers);
      if (Array.isArray(data.manualHeatPoints)) {
        setManualHeatPoints(data.manualHeatPoints);
      }
      if (data.heatmapConfig) setHeatmapConfig(data.heatmapConfig);
      if (Array.isArray(data.routes) && data.routes.length > 0) {
        setRoutes(data.routes);
        setActiveRouteId(data.routes[0].id);
      }
      if (data.exportOptions) setExportOptions(data.exportOptions);

      toast.success("Projeto carregado com sucesso");
    } catch {
      toast.error("Não foi possível importar o arquivo de projeto JSON");
    } finally {
      if (projectInputRef.current) projectInputRef.current.value = "";
    }
  };

  const activeRoutesCount = routes.filter(
    (r) => r.visible && r.stops.some(Boolean)
  ).length;

  return (
    <div className="relative flex h-[calc(100dvh-var(--app-topbar,0px))] w-full overflow-hidden bg-zinc-50 dark:bg-black">
      {/* Painel Lateral Estúdio Monta Mapas */}
      <AnimatePresence initial={false}>
        {panelOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 396, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="relative z-20 flex h-full max-w-[92vw] shrink-0 flex-col border-r border-zinc-200 bg-white/95 backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-950/95 overflow-hidden"
          >
            {/* Cabeçalho */}
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3.5 dark:border-zinc-800">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <MapPinned className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                    <span>Ferramentas</span>
                    <span>&bull;</span>
                    <span>Mapa Livre</span>
                  </div>
                  <h1 className="truncate text-sm font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                    Monta Mapas
                  </h1>
                </div>
              </div>

              <Tooltip content="Recolher painel lateral" className="inline-flex shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Recolher painel lateral"
                  onClick={() => setPanelOpen(false)}
                  className="h-8 w-8 shrink-0"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </Button>
              </Tooltip>
            </div>

            {/* Navegação de Abas */}
            <div
              data-tour="monta-mapas-abas"
              className="grid grid-cols-5 gap-1 border-b border-zinc-200 bg-zinc-100/70 p-1.5 dark:border-zinc-800 dark:bg-zinc-900/70"
            >
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold transition-colors cursor-pointer",
                      active
                        ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Conteúdo Rolável */}
            <div
              data-tour="monta-mapas-painel"
              className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
            >
              {/* ABA 1: PLANILHA / RASTREADOR */}
              {activeTab === "planilha" && (
                <div className="space-y-4">
                  {/* Área de Upload / Drag & Drop */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDraggingFile(true);
                    }}
                    onDragLeave={() => setDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDraggingFile(false);
                      const file = e.dataTransfer?.files?.[0];
                      if (file) handleFileSelected(file);
                    }}
                    className={cn(
                      "rounded-2xl border-2 border-dashed p-4 text-center transition-colors",
                      draggingFile
                        ? "border-blue-500 bg-blue-500/10"
                        : "border-zinc-200 bg-zinc-50/70 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/40"
                    )}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.csv,.tsv,.txt,.xls,.json,.geojson"
                      className="hidden"
                      onChange={(e) =>
                        handleFileSelected(e.target.files?.[0] || null)
                      }
                    />
                    <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                      {parsingFile ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Upload className="h-5 w-5" />
                      )}
                    </div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Importar planilha de rastreador ou pontos
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      Arraste ou clique para enviar <strong>.xlsx, .csv, .tsv, .txt</strong> ou{" "}
                      <strong>GeoJSON</strong>. Você escolherá as colunas de Lat, Long, Título e Descrição.
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={parsingFile}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 text-xs"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        Selecionar Planilha
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPasteBoxOpen((v) => !v)}
                        className="h-8 text-xs"
                      >
                        <ClipboardPaste className="h-3.5 w-3.5" />
                        Colar dados
                      </Button>
                    </div>

                    <button
                      type="button"
                      onClick={handleLoadTrackerSample}
                      className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      Testar com planilha exemplo de rastreador
                    </button>
                  </div>

                  {/* Caixa de Colar Tabela */}
                  {pasteBoxOpen && (
                    <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold">
                          Cole linhas copiadas do Excel / CSV
                        </Label>
                        <button
                          type="button"
                          onClick={() => setPasteBoxOpen(false)}
                          className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={5}
                        value={pastedText}
                        onChange={(e) => setPastedText(e.target.value)}
                        placeholder={"Placa\tLatitude\tLongitude\tDescricao\nABC1D23\t-23.5505\t-46.6333\tPonto 1"}
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-800 dark:bg-zinc-900"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleImportPasted}
                        className="w-full h-8 text-xs"
                      >
                        Reconhecer Colunas
                      </Button>
                    </div>
                  )}

                  {/* Camadas Importadas */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Planilhas no Mapa ({sheetLayers.length})
                      </span>
                    </div>

                    {sheetLayers.length === 0 ? (
                      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 text-center text-[11px] text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/30 dark:text-zinc-400">
                        Nenhuma planilha importada ainda. Envie um arquivo acima para reconhecer as colunas de Latitude, Longitude e Título.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {sheetLayers.map((layer) => (
                          <div
                            key={layer.id}
                            className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="h-3 w-3 shrink-0 rounded-full border border-white shadow-xs"
                                  style={{ backgroundColor: layer.color }}
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                                    {layer.name}
                                  </p>
                                  <p className="text-[10px] text-zinc-500">
                                    {layer.points.length.toLocaleString("pt-BR")} ponto(s) válidos
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <Tooltip content={layer.visible ? "Ocultar camada" : "Exibir camada"} className="inline-flex">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Alternar visibilidade"
                                    onClick={() =>
                                      handleUpdateSheetLayer(layer.id, {
                                        visible: !layer.visible,
                                      })
                                    }
                                    className="h-7 w-7"
                                  >
                                    {layer.visible ? (
                                      <Eye className="h-3.5 w-3.5" />
                                    ) : (
                                      <EyeOff className="h-3.5 w-3.5 opacity-50" />
                                    )}
                                  </Button>
                                </Tooltip>

                                <Tooltip content="Enquadrar pontos desta planilha" className="inline-flex">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Enquadrar camada"
                                    onClick={() =>
                                      mapApiRef.current?.fitPoints(
                                        layer.points.map((p) => [
                                          p.latitude,
                                          p.longitude,
                                        ])
                                      )
                                    }
                                    className="h-7 w-7"
                                  >
                                    <LocateFixed className="h-3.5 w-3.5" />
                                  </Button>
                                </Tooltip>

                                <Tooltip content="Excluir camada" className="inline-flex">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Excluir camada"
                                    onClick={() => handleDeleteSheetLayer(layer.id)}
                                    className="h-7 w-7 text-zinc-400 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </Tooltip>
                              </div>
                            </div>

                            {/* Modos de exibição da camada */}
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSheetLayer(layer.id, {
                                    showPins: layer.showPins === false,
                                  })
                                }
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer",
                                  layer.showPins !== false
                                    ? "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                    : "border-zinc-200 text-zinc-500 dark:border-zinc-800"
                                )}
                              >
                                <MapPin className="h-3 w-3" />
                                Pins
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  const nextHeat = !layer.includeInHeatmap;
                                  handleUpdateSheetLayer(layer.id, {
                                    includeInHeatmap: nextHeat,
                                  });
                                  if (nextHeat && !heatmapConfig.enabled) {
                                    setHeatmapConfig((prev) => ({
                                      ...prev,
                                      enabled: true,
                                    }));
                                  }
                                }}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer",
                                  layer.includeInHeatmap
                                    ? "border-orange-500/40 bg-orange-500/10 text-orange-600 dark:text-orange-400"
                                    : "border-zinc-200 text-zinc-500 dark:border-zinc-800"
                                )}
                              >
                                <Flame className="h-3 w-3" />
                                Calor
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSheetLayer(layer.id, {
                                    connectTrajectory: !layer.connectTrajectory,
                                  })
                                }
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer",
                                  layer.connectTrajectory
                                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                    : "border-zinc-200 text-zinc-500 dark:border-zinc-800"
                                )}
                              >
                                <Route className="h-3 w-3" />
                                Trajeto
                              </button>
                            </div>

                            {/* Ações extras */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800/70">
                              {layer.workbook && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    openMapperForWorkbook(layer.workbook, layer)
                                  }
                                  className="h-7 flex-1 px-2 text-[10px]"
                                >
                                  <Columns3 className="h-3 w-3" />
                                  Trocar Colunas
                                </Button>
                              )}

                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleConvertSheetToRoute(layer)}
                                className="h-7 flex-1 px-2 text-[10px]"
                              >
                                <Route className="h-3 w-3" />
                                Gerar Rota
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ABA 2: PINS & MARCADORES */}
              {activeTab === "pins" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={cursorMode === "add_pin" ? "default" : "outline"}
                      size="sm"
                      onClick={() =>
                        setCursorMode((m) =>
                          m === "add_pin" ? "navigate" : "add_pin"
                        )
                      }
                      className="h-9 text-xs"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {cursorMode === "add_pin"
                        ? "Clicando no mapa..."
                        : "Marcar no Mapa"}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openCreatePinModal()}
                      className="h-9 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Por Coordenada/CEP
                    </Button>
                  </div>

                  {/* Aparência Global / Pins Manuais */}
                  <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Visualização de Pins
                    </p>

                    <div className="space-y-1.5">
                      <Label className="text-[11px]">
                        Cor dos Pins Manuais ({manualLayer.points.length})
                      </Label>
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_PRESETS.map((c) => (
                          <button
                            key={c.hex}
                            type="button"
                            onClick={() =>
                              setManualLayer((prev) => ({
                                ...prev,
                                color: c.hex,
                              }))
                            }
                            className={cn(
                              "h-5 w-5 rounded-full border-2 cursor-pointer",
                              manualLayer.color === c.hex
                                ? "border-zinc-950 scale-110 dark:border-white"
                                : "border-transparent"
                            )}
                            style={{ backgroundColor: c.hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[11px]">
                        Formato dos Pins Manuais
                      </Label>
                      <div className="flex flex-wrap gap-1">
                        {PIN_SHAPES.map((sh) => (
                          <button
                            key={sh.id}
                            type="button"
                            onClick={() =>
                              setManualLayer((prev) => ({
                                ...prev,
                                shape: sh.id,
                              }))
                            }
                            className={cn(
                              "rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer",
                              manualLayer.shape === sh.id
                                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                                : "border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
                            )}
                          >
                            {sh.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                      <label className="flex items-center justify-between text-xs cursor-pointer">
                        <span className="flex items-center gap-1.5">
                          <Tag className="h-3.5 w-3.5 text-blue-500" />
                          Exibir títulos visíveis nos pins
                        </span>
                        <input
                          type="checkbox"
                          checked={showPinLabels}
                          onChange={(e) => setShowPinLabels(e.target.checked)}
                          className="accent-blue-600"
                        />
                      </label>

                      <label className="flex items-center justify-between text-xs cursor-pointer">
                        <span className="flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-zinc-500" />
                          Agrupar pins próximos (Cluster)
                        </span>
                        <input
                          type="checkbox"
                          checked={clusteringEnabled}
                          onChange={(e) =>
                            setClusteringEnabled(e.target.checked)
                          }
                          className="accent-blue-600"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Lista e Busca de Pins */}
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                      <Input
                        type="search"
                        value={pinSearch}
                        onChange={(e) => setPinSearch(e.target.value)}
                        placeholder="Filtrar pins por título ou descrição..."
                        className="h-8 pl-8 text-xs"
                      />
                    </div>

                    {filteredPinList.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-zinc-500">
                        Nenhum pin cadastrado ou visível.
                      </p>
                    ) : (
                      <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
                        {filteredPinList.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                mapApiRef.current?.flyToPoint(
                                  p.latitude,
                                  p.longitude,
                                  15
                                )
                              }
                              className="flex min-w-0 flex-1 items-start gap-2 text-left cursor-pointer"
                            >
                              <span
                                className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: p.color || p.layerColor,
                                }}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                                  {p.title}
                                </p>
                                {p.description && (
                                  <p className="truncate text-[10px] text-zinc-500">
                                    {p.description}
                                  </p>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Editar pin"
                                onClick={() => openEditPinModal(p.layerId, p)}
                                className="h-6 w-6 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                              >
                                <Pencil className="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Remover pin"
                                onClick={() => handleDeletePin(p.layerId, p.id)}
                                className="h-6 w-6 text-zinc-400 hover:text-red-600"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ABA 3: ROTAS */}
              {activeTab === "rotas" && (
                <MontaMapasRouteTab
                  routes={routes}
                  activeRouteId={activeRouteId}
                  availablePins={allVisiblePins}
                  isDrawingRoute={cursorMode === "draw_route"}
                  calculatingRoute={Boolean(calculatingRouteId)}
                  onToggleDrawMode={() =>
                    setCursorMode((m) =>
                      m === "draw_route" ? "navigate" : "draw_route"
                    )
                  }
                  onSelectRoute={setActiveRouteId}
                  onCreateRoute={handleCreateRoute}
                  onDeleteRoute={handleDeleteRoute}
                  onUpdateRouteMeta={handleUpdateRouteMeta}
                  onSetStop={(rId, idx, pt) => {
                    const target = routes.find((r) => r.id === rId);
                    if (!target) return;
                    const next = [...target.stops];
                    next[idx] = pt;
                    commitRouteStops(rId, next, target.mode);
                  }}
                  onClearStop={(rId, idx) => {
                    const target = routes.find((r) => r.id === rId);
                    if (!target) return;
                    const next = [...target.stops];
                    next[idx] = null;
                    commitRouteStops(rId, next, target.mode);
                  }}
                  onAddStopSlot={(rId) => {
                    setRoutes((prev) =>
                      prev.map((r) =>
                        r.id === rId && r.stops.length < 25
                          ? { ...r, stops: [...r.stops, null] }
                          : r
                      )
                    );
                  }}
                  onRemoveStopSlot={(rId, idx) => {
                    const target = routes.find((r) => r.id === rId);
                    if (!target || target.stops.length <= 2) return;
                    const next = target.stops.filter((_, i) => i !== idx);
                    commitRouteStops(rId, next, target.mode);
                  }}
                  onMoveStopSlot={(rId, fromIdx, toIdx) => {
                    const target = routes.find((r) => r.id === rId);
                    if (!target) return;
                    const next = [...target.stops];
                    const [moved] = next.splice(fromIdx, 1);
                    next.splice(toIdx, 0, moved);
                    commitRouteStops(rId, next, target.mode);
                  }}
                  onReverseStops={(rId) => {
                    const target = routes.find((r) => r.id === rId);
                    if (!target) return;
                    commitRouteStops(rId, [...target.stops].reverse(), target.mode);
                  }}
                  onClearRoute={(rId) => {
                    routeReqIdsRef.current[rId] =
                      (routeReqIdsRef.current[rId] || 0) + 1;
                    setRoutes((prev) =>
                      prev.map((r) =>
                        r.id === rId
                          ? { ...r, stops: [null, null], result: null }
                          : r
                      )
                    );
                  }}
                  onRecalculateRoute={(rId) => {
                    const target = routes.find((r) => r.id === rId);
                    if (target)
                      calculateRouteById(rId, target.stops, target.mode);
                  }}
                />
              )}

              {/* ABA 4: MAPA DE CALOR */}
              {activeTab === "calor" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400">
                        <Flame className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold">Mapa de Calor</p>
                        <p className="text-[10px] text-zinc-500">
                          {heatmapPoints.length.toLocaleString("pt-BR")} ponto(s) ativos
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={heatmapConfig.enabled}
                      onClick={() =>
                        setHeatmapConfig((prev) => ({
                          ...prev,
                          enabled: !prev.enabled,
                        }))
                      }
                      className={cn(
                        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer",
                        heatmapConfig.enabled
                          ? "bg-orange-600"
                          : "bg-zinc-300 dark:bg-zinc-700"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform",
                          heatmapConfig.enabled
                            ? "translate-x-4.5"
                            : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>

                  {/* Fontes do Calor */}
                  <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Fontes de Calor
                    </p>

                    {sheetLayers.map((layer) => (
                      <label
                        key={`heat-src-${layer.id}`}
                        className="flex items-center justify-between text-xs cursor-pointer"
                      >
                        <span className="truncate pr-2">
                          {layer.name} ({layer.points.length})
                        </span>
                        <input
                          type="checkbox"
                          checked={layer.includeInHeatmap}
                          onChange={(e) =>
                            handleUpdateSheetLayer(layer.id, {
                              includeInHeatmap: e.target.checked,
                            })
                          }
                          className="accent-orange-600"
                        />
                      </label>
                    ))}

                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span>Pins Manuais ({manualLayer.points.length})</span>
                      <input
                        type="checkbox"
                        checked={manualLayer.includeInHeatmap}
                        onChange={(e) =>
                          setManualLayer((prev) => ({
                            ...prev,
                            includeInHeatmap: e.target.checked,
                          }))
                        }
                        className="accent-orange-600"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span>
                        Pontos de calor manuais ({manualHeatPoints.length})
                      </span>
                      <input
                        type="checkbox"
                        checked={heatmapConfig.includeManualHeat}
                        onChange={(e) =>
                          setHeatmapConfig((prev) => ({
                            ...prev,
                            includeManualHeat: e.target.checked,
                          }))
                        }
                        className="accent-orange-600"
                      />
                    </label>

                    <div className="flex items-center gap-2 pt-2">
                      <Button
                        type="button"
                        variant={
                          cursorMode === "add_heat" ? "default" : "outline"
                        }
                        size="sm"
                        onClick={() =>
                          setCursorMode((m) =>
                            m === "add_heat" ? "navigate" : "add_heat"
                          )
                        }
                        className="flex-1 h-8 text-xs"
                      >
                        <Flame className="h-3.5 w-3.5" />
                        {cursorMode === "add_heat"
                          ? "Pintando calor..."
                          : "Clicar p/ marcar calor"}
                      </Button>

                      {manualHeatPoints.length > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setManualHeatPoints([])}
                          className="h-8 px-2.5 text-xs text-red-600"
                        >
                          Limpar
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Controles de Raio / Blur / Opacidade / Paleta */}
                  <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold">Raio de Influência</span>
                        <span className="font-mono text-zinc-500">
                          {heatmapConfig.radius} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={60}
                        value={heatmapConfig.radius}
                        onChange={(e) =>
                          setHeatmapConfig((prev) => ({
                            ...prev,
                            radius: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-orange-600 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold">Suavização (Blur)</span>
                        <span className="font-mono text-zinc-500">
                          {heatmapConfig.blur} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={45}
                        value={heatmapConfig.blur}
                        onChange={(e) =>
                          setHeatmapConfig((prev) => ({
                            ...prev,
                            blur: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-orange-600 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold">
                          Intensidade / Opacidade
                        </span>
                        <span className="font-mono text-zinc-500">
                          {Math.round(heatmapConfig.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.05}
                        value={heatmapConfig.opacity}
                        onChange={(e) =>
                          setHeatmapConfig((prev) => ({
                            ...prev,
                            opacity: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-orange-600 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <Label className="text-[11px] font-semibold">
                        Paleta de Cores
                      </Label>
                      <div className="space-y-1.5">
                        {Object.values(HEATMAP_GRADIENTS).map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() =>
                              setHeatmapConfig((prev) => ({
                                ...prev,
                                gradient: g.id,
                              }))
                            }
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer",
                              heatmapConfig.gradient === g.id
                                ? "border-orange-500 bg-orange-500/10 font-semibold"
                                : "border-zinc-200 dark:border-zinc-800"
                            )}
                          >
                            <span>{g.label}</span>
                            <span
                              className="h-2.5 w-20 rounded-full"
                              style={{ background: g.css }}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ABA 5: EXPORTAR PNG & PROJETO */}
              {activeTab === "png" && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <ImageIcon className="h-4 w-4 text-blue-500" />
                      Configurar Exemplo em PNG
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[11px]">Título no Mapa</Label>
                      <Input
                        type="text"
                        value={exportOptions.title}
                        onChange={(e) =>
                          setExportOptions((prev) => ({
                            ...prev,
                            title: e.target.value,
                          }))
                        }
                        placeholder="Ex.: Análise de Trajeto - Operação SP"
                        className="h-8 text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[11px]">
                        Subtítulo / Descrição (opcional)
                      </Label>
                      <Input
                        type="text"
                        value={exportOptions.subtitle}
                        onChange={(e) =>
                          setExportOptions((prev) => ({
                            ...prev,
                            subtitle: e.target.value,
                          }))
                        }
                        placeholder="Ex.: Período 25/12/2026 • Rastreador"
                        className="h-8 text-xs"
                      />
                    </div>

                    <div className="space-y-2 pt-1 text-xs">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Incluir cartão de título no PNG</span>
                        <input
                          type="checkbox"
                          checked={exportOptions.includeHeader}
                          onChange={(e) =>
                            setExportOptions((prev) => ({
                              ...prev,
                              includeHeader: e.target.checked,
                            }))
                          }
                          className="accent-blue-600"
                        />
                      </label>

                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Incluir legenda automática</span>
                        <input
                          type="checkbox"
                          checked={exportOptions.includeLegend}
                          onChange={(e) =>
                            setExportOptions((prev) => ({
                              ...prev,
                              includeLegend: e.target.checked,
                            }))
                          }
                          className="accent-blue-600"
                        />
                      </label>

                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Exibir títulos sobre os pins no PNG</span>
                        <input
                          type="checkbox"
                          checked={exportOptions.showPinLabels}
                          onChange={(e) =>
                            setExportOptions((prev) => ({
                              ...prev,
                              showPinLabels: e.target.checked,
                            }))
                          }
                          className="accent-blue-600"
                        />
                      </label>

                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Alta resolução (2× Retina)</span>
                        <input
                          type="checkbox"
                          checked={exportOptions.scale === 2}
                          onChange={(e) =>
                            setExportOptions((prev) => ({
                              ...prev,
                              scale: e.target.checked ? 2 : 1,
                            }))
                          }
                          className="accent-blue-600"
                        />
                      </label>
                    </div>

                    <div className="space-y-2 pt-2">
                      <Button
                        type="button"
                        disabled={exportingPng}
                        onClick={() => handleExportPng({ copyToClipboard: false })}
                        className="w-full h-9 text-xs"
                      >
                        {exportingPng ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Gerando imagem PNG...
                          </>
                        ) : (
                          <>
                            <Download className="h-4 w-4" />
                            Baixar Exemplo em PNG
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        disabled={exportingPng}
                        onClick={() => handleExportPng({ copyToClipboard: true })}
                        className="w-full h-9 text-xs"
                      >
                        <Copy className="h-4 w-4" />
                        Copiar Imagem PNG
                      </Button>
                    </div>
                  </div>

                  {/* Salvar / Carregar Projeto */}
                  <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950 space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Projeto Monta Mapas (.json)
                    </p>
                    <input
                      ref={projectInputRef}
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) =>
                        handleLoadProjectJson(e.target.files?.[0] || null)
                      }
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleSaveProjectJson}
                        className="h-8 text-xs"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Salvar JSON
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => projectInputRef.current?.click()}
                        className="h-8 text-xs"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Abrir JSON
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Rodapé do Painel */}
            <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {totalPinsCount.toLocaleString("pt-BR")}
                </strong>{" "}
                pin(s) •{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {activeRoutesCount}
                </strong>{" "}
                rota(s)
              </span>
              {heatmapConfig.enabled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/10 px-2 py-0.5 text-[10px] font-semibold text-orange-600 dark:text-orange-400">
                  <Flame className="h-3 w-3" />
                  Calor ativo
                </span>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Área Principal do Mapa */}
      <div className="relative flex-1 min-w-0 h-full">
        <MontaMapasCanvas
          pinLayers={allPinLayers}
          routes={routes}
          heatmapPoints={heatmapPoints}
          heatmapConfig={heatmapConfig}
          clusteringEnabled={clusteringEnabled}
          showPinLabels={showPinLabels}
          mapStyle={mapStyle}
          cursorMode={cursorMode}
          onMapApiReady={handleMapApiReady}
          onMapClickAction={handleMapClickAction}
          onMapContextMenu={setContextMenu}
          onCloseContextMenu={() => setContextMenu(null)}
          onMoveRouteStop={(rId, idx, coords) => {
            const target = routes.find((r) => r.id === rId);
            if (!target) return;
            const next = [...target.stops];
            const existing = next[idx];
            next[idx] = {
              label: existing?.label || `Ponto ${idx + 1}`,
              subtitle: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
              latitude: coords.latitude,
              longitude: coords.longitude,
            };
            commitRouteStops(rId, next, target.mode);
          }}
          onUsePinInRoute={(pin) => {
            handleAddPointToActiveRoute({
              label: pin.title,
              subtitle: pin.description || "",
              latitude: pin.latitude,
              longitude: pin.longitude,
            });
            setActiveTab("rotas");
            setPanelOpen(true);
            toast.success("Pin adicionado à rota ativa");
          }}
          onEditPin={openEditPinModal}
          onDeletePin={handleDeletePin}
          onCopyText={handleCopyText}
          onCanvasModeNotice={setCanvasNotice}
        />

        {/* Barra Flutuante Superior */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {!panelOpen && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-tour="monta-mapas-abrir-painel"
                onClick={() => setPanelOpen(true)}
                className="h-9 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md shadow-md"
              >
                <PanelLeftOpen className="h-4 w-4" />
                Painel
              </Button>
            )}

            {/* Modos rápidos de interação no mapa */}
            <div
              data-tour="monta-mapas-modos"
              className="inline-flex items-center rounded-xl border border-zinc-200 bg-white/95 p-1 shadow-md backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95"
            >
              {CURSOR_MODES.map((m) => {
                const Icon = m.icon;
                const active = cursorMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCursorMode(m.id)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                      active
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleFitAll}
              className="h-9 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md shadow-md text-xs"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Enquadrar</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exportingPng}
              data-tour="monta-mapas-exportar"
              onClick={() => handleExportPng({ copyToClipboard: false })}
              className="h-9 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md shadow-md text-xs"
            >
              {exportingPng ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">Salvar PNG</span>
            </Button>
          </div>

          {/* Seletor de Estilo do Mapa */}
          <div
            data-tour="monta-mapas-estilos"
            className="pointer-events-auto inline-flex items-center rounded-xl border border-zinc-200 bg-white/95 p-1 shadow-md backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95"
          >
            <MapIcon className="mx-1.5 h-3.5 w-3.5 text-zinc-400" />
            {MAP_STYLE_LIST.map((opt) => (
              <Tooltip
                key={opt.id}
                content={opt.hint}
                side="bottom"
                className="inline-flex"
              >
                <button
                  type="button"
                  onClick={() => setMapStyle(opt.id)}
                  className={cn(
                    "rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                    mapStyle === opt.id
                      ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                >
                  {opt.label}
                </button>
              </Tooltip>
            ))}
          </div>
        </div>

        {/* Banner de modo ativo */}
        {cursorMode !== "navigate" && (
          <div className="pointer-events-auto absolute top-14 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 rounded-full border border-blue-500/40 bg-white/95 px-3.5 py-1.5 text-xs font-medium shadow-lg backdrop-blur-md dark:bg-zinc-950/95">
            <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
            <span>
              {cursorMode === "add_pin" &&
                "Clique em qualquer ponto do mapa para criar um Pin"}
              {cursorMode === "draw_route" &&
                "Clique no mapa para adicionar paradas sequenciais à rota ativa"}
              {cursorMode === "add_heat" &&
                "Clique no mapa para marcar pontos de intensidade no Mapa de Calor"}
            </span>
            <button
              type="button"
              onClick={() => setCursorMode("navigate")}
              className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 cursor-pointer"
            >
              Sair (ESC)
            </button>
          </div>
        )}

        {canvasNotice && (
          <div className="pointer-events-none absolute top-16 right-3 z-10 rounded-lg border border-amber-500/30 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-amber-700 shadow-md backdrop-blur-md dark:bg-zinc-950/95 dark:text-amber-300">
            Modo Canvas ativo (&gt; 450 pins visíveis). Aproxime o zoom para
            ícones detalhados.
          </div>
        )}

        {/* Menu de Contexto (Botão Direito no Mapa) */}
        <AnimatePresence>
          {contextMenu && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.12 }}
              onContextMenu={(e) => e.preventDefault()}
              style={{
                left: Math.max(
                  8,
                  Math.min(contextMenu.x, (contextMenu.width || 600) - 245)
                ),
                top: Math.max(
                  8,
                  Math.min(contextMenu.y, (contextMenu.height || 500) - 220)
                ),
              }}
              className="pointer-events-auto absolute z-30 w-60 rounded-xl border border-zinc-200 bg-white/98 p-1.5 text-xs shadow-2xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/98"
            >
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-2.5 py-1.5 dark:border-zinc-800">
                <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 truncate">
                  {contextMenu.latitude.toFixed(5)},{" "}
                  {contextMenu.longitude.toFixed(5)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    handleCopyText(
                      "Coordenadas",
                      `${contextMenu.latitude}, ${contextMenu.longitude}`
                    );
                    setContextMenu(null);
                  }}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="py-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const { latitude, longitude } = contextMenu;
                    setContextMenu(null);
                    openCreatePinModal(latitude, longitude);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5 text-blue-500" />
                  Adicionar Pin aqui
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleAddPointToActiveRoute({
                      label:
                        contextMenu.pin?.title ||
                        `Ponto (${contextMenu.latitude.toFixed(4)}, ${contextMenu.longitude.toFixed(4)})`,
                      subtitle: contextMenu.pin?.description || "",
                      latitude: contextMenu.latitude,
                      longitude: contextMenu.longitude,
                    });
                    setContextMenu(null);
                    setActiveTab("rotas");
                    setPanelOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <Route className="h-3.5 w-3.5 text-emerald-500" />
                  Adicionar à rota ativa
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setHeatmapConfig((prev) => ({ ...prev, enabled: true }));
                    setManualHeatPoints((prev) => [
                      ...prev,
                      {
                        id: createClientUid("heat"),
                        latitude: contextMenu.latitude,
                        longitude: contextMenu.longitude,
                        weight: 1,
                      },
                    ]);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <Flame className="h-3.5 w-3.5 text-orange-500" />
                  Adicionar ponto de calor
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Legenda Dinâmica */}
        {(totalPinsCount > 0 || activeRoutesCount > 0 || heatmapConfig.enabled) && (
          <div className="pointer-events-auto absolute bottom-3 left-3 right-14 z-10 flex w-fit max-w-[calc(100%-4.5rem)] flex-wrap items-center gap-3 rounded-xl border border-zinc-200/90 bg-white/92 px-3 py-2 text-[11px] shadow-lg backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/92">
            {allPinLayers
              .filter((l) => l.visible && l.points.length > 0)
              .map((l) => (
                <div key={`leg-${l.id}`} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white shadow-xs"
                    style={{ backgroundColor: l.color }}
                  />
                  <span className="font-medium">{l.name}</span>
                  <span className="text-[10px] text-zinc-500">
                    ({l.points.length})
                  </span>
                </div>
              ))}

            {routes
              .filter((r) => r.visible && r.stops.some(Boolean))
              .map((r) => (
                <div key={`legr-${r.id}`} className="flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-3.5 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  <span className="font-medium">{r.name}</span>
                  {r.result?.distanceKm !== undefined && (
                    <span className="text-[10px] text-zinc-500">
                      ({formatDistanceKm(r.result.distanceKm)}
                      {r.result.durationSeconds
                        ? ` • ${formatDurationSeconds(r.result.durationSeconds)}`
                        : ""}
                      )
                    </span>
                  )}
                </div>
              ))}

            {heatmapConfig.enabled && (
              <div className="flex items-center gap-1.5 border-l border-zinc-200 pl-2.5 dark:border-zinc-800">
                <Flame className="h-3.5 w-3.5 text-orange-500" />
                <span className="text-[10px] text-zinc-500">Calor</span>
                <span
                  className="h-2 w-12 rounded-full"
                  style={{
                    background:
                      HEATMAP_GRADIENTS[heatmapConfig.gradient]?.css ||
                      HEATMAP_GRADIENTS.thermal.css,
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Rápido de Criar / Editar Pin */}
      <AnimatePresence>
        {pinModal.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPinModal((p) => ({ ...p, open: false }))}
              className="fixed inset-0 bg-black/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-blue-500" />
                  {pinModal.mode === "create" ? "Novo Pin no Mapa" : "Editar Pin"}
                </h2>
                <button
                  type="button"
                  onClick={() => setPinModal((p) => ({ ...p, open: false }))}
                  className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 space-y-3">
                {/* Busca rápida de endereço/CEP para preencher lat/long */}
                <form onSubmit={handleSearchPinAddress} className="space-y-1.5">
                  <Label className="text-[11px] text-zinc-500">
                    Buscar por CEP ou endereço (opcional)
                  </Label>
                  <div className="flex gap-1.5">
                    <Input
                      type="text"
                      value={pinAddrQuery}
                      onChange={(e) => setPinAddrQuery(e.target.value)}
                      placeholder="Ex.: 01310-100 ou Av Paulista, 1000"
                      className="h-8 text-xs"
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={searchingPinAddr}
                      className="h-8 text-xs shrink-0"
                    >
                      {searchingPinAddr ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        "Buscar"
                      )}
                    </Button>
                  </div>
                  {pinAddrResults.length > 0 && (
                    <div className="max-h-32 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-zinc-900 space-y-0.5">
                      {pinAddrResults.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setPinModal((prev) => ({
                              ...prev,
                              title: prev.title || r.label,
                              description: prev.description || r.subtitle,
                              latitude: r.latitude.toFixed(6),
                              longitude: r.longitude.toFixed(6),
                            }));
                            setPinAddrResults([]);
                          }}
                          className="block w-full rounded px-2 py-1 text-left text-[11px] hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <p className="font-medium truncate">{r.label}</p>
                          <p className="text-[10px] text-zinc-500 truncate">
                            {r.subtitle}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </form>

                <form onSubmit={handleSavePinModal} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Título *</Label>
                    <Input
                      type="text"
                      required
                      value={pinModal.title}
                      onChange={(e) =>
                        setPinModal((p) => ({ ...p, title: e.target.value }))
                      }
                      placeholder="Ex.: Base Operacional / Ponto de Apoio"
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Descrição (opcional)
                    </Label>
                    <Input
                      type="text"
                      value={pinModal.description}
                      onChange={(e) =>
                        setPinModal((p) => ({
                          ...p,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Detalhes exibidos ao clicar no pin"
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Latitude *</Label>
                      <Input
                        type="text"
                        required
                        value={pinModal.latitude}
                        onChange={(e) =>
                          setPinModal((p) => ({
                            ...p,
                            latitude: e.target.value,
                          }))
                        }
                        placeholder="-23.550520"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Longitude *
                      </Label>
                      <Input
                        type="text"
                        required
                        value={pinModal.longitude}
                        onChange={(e) =>
                          setPinModal((p) => ({
                            ...p,
                            longitude: e.target.value,
                          }))
                        }
                        placeholder="-46.633308"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Cor individual (opcional)
                    </Label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPinModal((p) => ({ ...p, color: "" }))
                        }
                        className={cn(
                          "rounded-md border px-2 py-1 text-[10px] font-medium cursor-pointer",
                          !pinModal.color
                            ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                            : "border-zinc-200 dark:border-zinc-800"
                        )}
                      >
                        Padrão da camada
                      </button>
                      {COLOR_PRESETS.slice(0, 7).map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() =>
                            setPinModal((p) => ({ ...p, color: c.hex }))
                          }
                          className={cn(
                            "h-5 w-5 rounded-full border-2 cursor-pointer",
                            pinModal.color === c.hex
                              ? "border-zinc-950 scale-110 dark:border-white"
                              : "border-transparent"
                          )}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPinModal((p) => ({ ...p, open: false }))
                      }
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" size="sm">
                      {pinModal.mode === "create"
                        ? "Adicionar Pin"
                        : "Salvar Alterações"}
                    </Button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Sheet de Mapeamento de Colunas da Planilha */}
      <SpreadsheetMapperSheet
        open={mapperOpen}
        workbook={pendingWorkbook}
        initialConfig={editingSheetTarget?.config || null}
        onOpenChange={(open) => {
          setMapperOpen(open);
          if (!open) {
            setPendingWorkbook(null);
            setEditingSheetTarget(null);
          }
        }}
        onConfirm={handleConfirmSheetMapping}
      />
    </div>
  );
}
