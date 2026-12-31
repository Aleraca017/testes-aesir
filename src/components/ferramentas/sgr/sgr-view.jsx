"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Copy,
  Database,
  Layers,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  PowerOff,
  Radar,
  RadioTower,
  RefreshCw,
  Route,
  Search,
  Siren,
  SlidersHorizontal,
  Truck,
  UserCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import {
  CADASTROS_META,
  CADASTRO_ORDER,
  getItemDisplaySubtitle,
  getItemDisplayTitle,
  getStopLetter,
  getStopRole,
} from "@/lib/sgr-cadastros";
import { SgrRoutePanel } from "./sgr-route-panel";
import { SgrApoioSheet } from "./sgr-apoio-sheet";
import { cn } from "@/lib/utils";

const SgrMapCanvas = dynamic(
  () => import("./sgr-map-canvas").then((mod) => mod.SgrMapCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-zinc-100 text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
        <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
        <span className="text-xs font-medium">Inicializando mapa Leaflet...</span>
      </div>
    ),
  }
);

const INITIAL_ACTIVE_CADASTROS = {
  agentes_aesir: false,
  agentes_sci2: false,
  isystems: false,
  ihs: false,
  sba: false,
};

const MAP_STYLE_OPTIONS = [
  {
    id: "auto",
    label: "Padrão",
    hint: "Alterna automaticamente conforme o tema claro/escuro",
  },
  { id: "osm", label: "Ruas", hint: "Mapa viário OpenStreetMap" },
  { id: "satellite", label: "Satélite", hint: "Imagens de satélite Esri" },
];

const AGENT_AESIR_STATUS_OPTIONS = [
  { id: "todos", label: "Todos" },
  { id: "ativos", label: "Ativos" },
  { id: "desabilitados", label: "Desabilitados" },
];

const AGENT_RATING_FILTER_OPTIONS = [
  { id: "todos", label: "Todas notas" },
  { id: "4plus", label: "4,0+" },
  { id: "3plus", label: "3,0+" },
  { id: "avaliados", label: "Avaliados" },
  { id: "sem_avaliacao", label: "Sem aval." },
];

const SCI2_FILTER_OPTIONS = [
  { id: "todos", label: "Todos" },
  { id: "ativos", label: "Ativos" },
  { id: "inativos", label: "Inativos" },
  { id: "guincho", label: "Guincho" },
  { id: "agentes", label: "Agentes" },
];

function LegendShape({ cadastroId }) {
  if (cadastroId === "agentes_aesir") {
    return (
      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 border border-white shadow-xs shrink-0" />
    );
  }
  if (cadastroId === "agentes_sci2") {
    return (
      <span className="inline-flex h-3.5 w-3.5 rotate-45 rounded-[3px] bg-violet-500 border border-white shadow-xs shrink-0" />
    );
  }
  if (cadastroId === "isystems") {
    return (
      <span className="inline-flex h-4 w-4 rounded-[4px] bg-cyan-500 border border-white shadow-xs shrink-0" />
    );
  }
  if (cadastroId === "ihs") {
    return (
      <svg width="16" height="16" viewBox="0 0 28 30" className="shrink-0">
        <path
          d="M14 28L2.5 8.5C1.5 6.8 2.7 4.5 4.7 4.5H23.3C25.3 4.5 26.5 6.8 25.5 8.5L14 28Z"
          fill="#6366f1"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 26 26" className="shrink-0">
      <polygon
        points="13,1.5 23,7.2 23,18.8 13,24.5 3,18.8 3,7.2"
        fill="#f97316"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SgrView() {
  const { apiFetch } = useApiAuth();

  // Estado inicial vazio: nenhum cadastro ligado até o usuário acionar o filtro
  const [activeCadastros, setActiveCadastros] = useState(
    INITIAL_ACTIVE_CADASTROS
  );
  const [loadedData, setLoadedData] = useState({});
  const [loadingMap, setLoadingMap] = useState({});
  const [metaStats, setMetaStats] = useState({});

  // Painel lateral e abas
  const [panelOpen, setPanelOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState("filtros");
  const [mapStyle, setMapStyle] = useState("auto");
  const [clusteringEnabled, setClusteringEnabled] = useState(true);
  const [canvasNotice, setCanvasNotice] = useState(false);

  // Filtros globais e específicos por categoria
  const [searchQuery, setSearchQuery] = useState("");
  const [ufFilter, setUfFilter] = useState("");
  const [agentStatusFilter, setAgentStatusFilter] = useState("todos");
  const [agentGrupoFilter, setAgentGrupoFilter] = useState("");
  const [agentRatingFilter, setAgentRatingFilter] = useState("todos");
  const [sci2SubFilter, setSci2SubFilter] = useState("todos");
  const [towerTipoFilter, setTowerTipoFilter] = useState("");
  const [towerDetentoraFilter, setTowerDetentoraFilter] = useState("");
  const [towerAncoraFilter, setTowerAncoraFilter] = useState("");
  const [towerStatusFilter, setTowerStatusFilter] = useState("");
  const [towerRegiaoFilter, setTowerRegiaoFilter] = useState("");

  // Enquadramento de câmera
  const [fitRequest, setFitRequest] = useState(0);

  // Cálculo de Rota multi-paradas (mínimo 2 slots: A e B, expansível)
  const [routeStops, setRouteStops] = useState([null, null]);
  const [routeResult, setRouteResult] = useState(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);

  // Menu de contexto (botão direito) e Solicitação de Apoio
  const [contextMenu, setContextMenu] = useState(null);
  const [apoioTarget, setApoioTarget] = useState(null);
  const [apoioSheetOpen, setApoioSheetOpen] = useState(false);

  const routeCalcIdRef = useRef(0);

  useEffect(() => {
    if (!contextMenu) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setContextMenu(null);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [contextMenu]);

  const fetchCadastroData = useCallback(
    async (cadastroId, { forceRefresh = false } = {}) => {
      if (!forceRefresh && loadedData[cadastroId]) {
        return;
      }

      setLoadingMap((prev) => ({ ...prev, [cadastroId]: true }));
      try {
        let url = "";
        if (cadastroId === "agentes_aesir") {
          url = "/api/ferramentas/sgr/agentes?fonte=aesir";
        } else if (cadastroId === "agentes_sci2") {
          url = "/api/ferramentas/sgr/agentes?fonte=sci2";
        } else {
          url = `/api/ferramentas/sgr/sites?fonte=${cadastroId}`;
        }

        const response = await apiFetch(url, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data?.error ||
              `Não foi possível carregar ${CADASTROS_META[cadastroId]?.label}.`
          );
        }

        const list =
          cadastroId === "agentes_aesir" || cadastroId === "agentes_sci2"
            ? Array.isArray(data.agentes)
              ? data.agentes
              : []
            : Array.isArray(data.sites)
            ? data.sites
            : [];

        setLoadedData((prev) => ({ ...prev, [cadastroId]: list }));
        setMetaStats((prev) => ({
          ...prev,
          [cadastroId]: {
            totalBase: data.totalBase ?? data.total ?? list.length,
            comCoordenadas:
              data.comCoordenadas ?? data.totalComCoordenadas ?? list.length,
            semCoordenadas:
              data.semCoordenadas ?? data.totalSemCoordenadas ?? 0,
            filtrosDisponiveis: data.filtrosDisponiveis || {},
          },
        }));

        toast.success(`${CADASTROS_META[cadastroId]?.label} carregado`, {
          description: `${list.length.toLocaleString("pt-BR")} pin(s) com coordenadas disponíveis.`,
        });
      } catch (err) {
        setActiveCadastros((prev) => ({ ...prev, [cadastroId]: false }));
        toast.error("Falha ao carregar cadastro", {
          description: err?.message || "Erro de comunicação com o servidor.",
        });
      } finally {
        setLoadingMap((prev) => ({ ...prev, [cadastroId]: false }));
      }
    },
    [apiFetch, loadedData]
  );

  const handleToggleCadastro = useCallback(
    (cadastroId) => {
      const nextValue = !activeCadastros[cadastroId];
      setActiveCadastros((prev) => ({ ...prev, [cadastroId]: nextValue }));

      if (nextValue) {
        fetchCadastroData(cadastroId);
      }
    },
    [activeCadastros, fetchCadastroData]
  );

  const handleDisableAll = () => {
    setActiveCadastros(INITIAL_ACTIVE_CADASTROS);
    setCanvasNotice(false);
  };

  // Opções dinâmicas de filtros baseadas nos cadastros carregados
  const ufOptions = useMemo(
    () => BRASIL_UFS.map((u) => ({ value: u.value, label: u.label })),
    []
  );

  const agentGrupoOptions = useMemo(() => {
    const grupos = metaStats.agentes_aesir?.filtrosDisponiveis?.grupos || [];
    return grupos.map((g) => ({ value: g, label: g }));
  }, [metaStats]);

  const towerFilterOptions = useMemo(() => {
    const tipos = new Set();
    const detentoras = new Set();
    const ancoras = new Set();
    const statuses = new Set();
    const regioes = new Set();

    for (const id of ["isystems", "ihs", "sba"]) {
      if (!activeCadastros[id]) continue;
      const fd = metaStats[id]?.filtrosDisponiveis;
      if (!fd) continue;
      (fd.tipos || []).forEach((v) => tipos.add(v));
      (fd.detentoras || []).forEach((v) => detentoras.add(v));
      (fd.ancoras || []).forEach((v) => ancoras.add(v));
      (fd.statuses || []).forEach((v) => statuses.add(v));
      (fd.regioes || []).forEach((v) => regioes.add(v));
    }

    const toOpts = (set) =>
      Array.from(set)
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((v) => ({ value: v, label: v }));

    return {
      tipos: toOpts(tipos),
      detentoras: toOpts(detentoras),
      ancoras: toOpts(ancoras),
      statuses: toOpts(statuses),
      regioes: toOpts(regioes),
    };
  }, [activeCadastros, metaStats]);

  // Aplica filtros em memória sobre cada cadastro ativo
  const filteredLayers = useMemo(() => {
    const termo = searchQuery.trim().toLowerCase();
    const termoDigits = termo.replace(/\D/g, "");
    const result = {};

    for (const id of CADASTRO_ORDER) {
      if (!activeCadastros[id]) {
        result[id] = [];
        continue;
      }

      const raw = loadedData[id] || [];
      result[id] = raw.filter((item) => {
        if (id === "agentes_aesir") {
          if (ufFilter && item.uf !== ufFilter) return false;
          if (agentStatusFilter === "ativos" && item.ativo === false) {
            return false;
          }
          if (agentStatusFilter === "desabilitados" && item.ativo !== false) {
            return false;
          }
          if (agentGrupoFilter && item.nomeGrupo !== agentGrupoFilter) {
            return false;
          }
          if (agentRatingFilter !== "todos") {
            const qty = Number(item.rating?.quantidade) || 0;
            const media = Number(item.rating?.media);
            if (agentRatingFilter === "4plus" && !(qty > 0 && media >= 4)) {
              return false;
            }
            if (agentRatingFilter === "3plus" && !(qty > 0 && media >= 3)) {
              return false;
            }
            if (agentRatingFilter === "avaliados" && qty <= 0) {
              return false;
            }
            if (agentRatingFilter === "sem_avaliacao" && qty > 0) {
              return false;
            }
          }
          if (!termo) return true;
          return (
            item.nome?.toLowerCase().includes(termo) ||
            item.nomeGrupo?.toLowerCase().includes(termo) ||
            item.cidade?.toLowerCase().includes(termo) ||
            item.uf?.toLowerCase().includes(termo) ||
            item.observacoes?.toLowerCase().includes(termo) ||
            (termoDigits && String(item.telefone || "").includes(termoDigits))
          );
        }

        if (id === "agentes_sci2") {
          if (sci2SubFilter === "ativos" && !item.ativo) return false;
          if (sci2SubFilter === "inativos" && item.ativo) return false;
          if (sci2SubFilter === "guincho" && !item.usuGuincho) return false;
          if (sci2SubFilter === "agentes" && !item.usuAgente) return false;
          if (!termo) return true;
          return (
            item.nome?.toLowerCase().includes(termo) ||
            String(item.value ?? "").toLowerCase().includes(termo)
          );
        }

        // Torres de telecom (isystems, ihs, sba)
        if (ufFilter && item.uf !== ufFilter) return false;
        if (towerTipoFilter && item.tipo !== towerTipoFilter) return false;
        if (towerDetentoraFilter && item.detentora !== towerDetentoraFilter) {
          return false;
        }
        if (towerAncoraFilter && item.ancora !== towerAncoraFilter) {
          return false;
        }
        if (towerStatusFilter && item.status !== towerStatusFilter) {
          return false;
        }
        if (towerRegiaoFilter && item.regiao !== towerRegiaoFilter) {
          return false;
        }
        if (!termo) return true;

        return (
          item.codigo?.toLowerCase().includes(termo) ||
          item.nome?.toLowerCase().includes(termo) ||
          item.armario?.toLowerCase().includes(termo) ||
          item.msan?.toLowerCase().includes(termo) ||
          item.endereco?.toLowerCase().includes(termo) ||
          item.cidade?.toLowerCase().includes(termo) ||
          item.uf?.toLowerCase().includes(termo) ||
          item.detentora?.toLowerCase().includes(termo) ||
          item.ancora?.toLowerCase().includes(termo)
        );
      });
    }

    return result;
  }, [
    activeCadastros,
    loadedData,
    searchQuery,
    ufFilter,
    agentStatusFilter,
    agentGrupoFilter,
    agentRatingFilter,
    sci2SubFilter,
    towerTipoFilter,
    towerDetentoraFilter,
    towerAncoraFilter,
    towerStatusFilter,
    towerRegiaoFilter,
  ]);

  const activeCount = useMemo(
    () => CADASTRO_ORDER.filter((id) => activeCadastros[id]).length,
    [activeCadastros]
  );

  const totalVisiblePins = useMemo(
    () =>
      CADASTRO_ORDER.reduce(
        (acc, id) =>
          acc + (activeCadastros[id] ? (filteredLayers[id] || []).length : 0),
        0
      ),
    [activeCadastros, filteredLayers]
  );

  const hasAnyAttributeFilter = Boolean(
    searchQuery ||
      ufFilter ||
      agentStatusFilter !== "todos" ||
      agentGrupoFilter ||
      agentRatingFilter !== "todos" ||
      sci2SubFilter !== "todos" ||
      towerTipoFilter ||
      towerDetentoraFilter ||
      towerAncoraFilter ||
      towerStatusFilter ||
      towerRegiaoFilter
  );

  const clearAttributeFilters = () => {
    setSearchQuery("");
    setUfFilter("");
    setAgentStatusFilter("todos");
    setAgentGrupoFilter("");
    setAgentRatingFilter("todos");
    setSci2SubFilter("todos");
    setTowerTipoFilter("");
    setTowerDetentoraFilter("");
    setTowerAncoraFilter("");
    setTowerStatusFilter("");
    setTowerRegiaoFilter("");
  };

  // Cálculo da Rota multi-paradas
  const executeCalculateRoute = useCallback(
    async (stopsList) => {
      const filled = (stopsList || []).filter(
        (pt) =>
          pt &&
          typeof pt.latitude === "number" &&
          typeof pt.longitude === "number"
      );

      if (filled.length < 2) {
        routeCalcIdRef.current += 1;
        setRouteResult(null);
        return;
      }

      const reqId = ++routeCalcIdRef.current;
      setCalculatingRoute(true);

      try {
        const response = await apiFetch("/api/ferramentas/sgr/rota", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            waypoints: filled.map((pt) => ({
              lat: pt.latitude,
              lng: pt.longitude,
            })),
          }),
        });
        const data = await response.json().catch(() => ({}));

        if (reqId !== routeCalcIdRef.current) return;

        if (!response.ok) {
          toast.error("Erro ao calcular rota", {
            description: data?.error || "Não foi possível obter a rota.",
          });
          return;
        }

        setRouteResult(data);
      } catch {
        if (reqId === routeCalcIdRef.current) {
          toast.error("Falha de conexão ao calcular rota");
        }
      } finally {
        if (reqId === routeCalcIdRef.current) {
          setCalculatingRoute(false);
        }
      }
    },
    [apiFetch]
  );

  const commitStops = useCallback(
    (nextStops) => {
      setRouteStops(nextStops);
      executeCalculateRoute(nextStops);
    },
    [executeCalculateRoute]
  );

  const handleSetStop = useCallback(
    (index, point) => {
      const next = [...routeStops];
      next[index] = point;
      commitStops(next);
    },
    [routeStops, commitStops]
  );

  const handleClearStop = useCallback(
    (index) => {
      const next = [...routeStops];
      next[index] = null;
      commitStops(next);
    },
    [routeStops, commitStops]
  );

  const handleAddStopSlot = useCallback(() => {
    if (routeStops.length >= 15) {
      toast.info("Limite atingido", {
        description: "É possível adicionar até 15 pontos na rota.",
      });
      return;
    }
    setRouteStops((prev) => [...prev, null]);
  }, [routeStops.length]);

  const handleRemoveStopSlot = useCallback(
    (index) => {
      if (routeStops.length <= 2) return;
      const next = routeStops.filter((_, idx) => idx !== index);
      commitStops(next);
    },
    [routeStops, commitStops]
  );

  const handleMoveStopSlot = useCallback(
    (fromIndex, toIndex) => {
      if (
        fromIndex === toIndex ||
        toIndex < 0 ||
        toIndex >= routeStops.length
      ) {
        return;
      }
      const next = [...routeStops];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      commitStops(next);
    },
    [routeStops, commitStops]
  );

  const handleReverseStops = useCallback(() => {
    const next = [...routeStops].reverse();
    commitStops(next);
  }, [routeStops, commitStops]);

  const toStopPoint = (item) => ({
    label: getItemDisplayTitle(item),
    subtitle: getItemDisplaySubtitle(item) || item.endereco || "",
    latitude: item.latitude,
    longitude: item.longitude,
    source: item.fonte,
  });

  const handleSetOriginFromItem = useCallback(
    (item) => {
      const next = [...routeStops];
      next[0] = toStopPoint(item);
      setSidebarTab("rota");
      setPanelOpen(true);
      commitStops(next);
    },
    [routeStops, commitStops]
  );

  const handleSetDestinationFromItem = useCallback(
    (item) => {
      const next = [...routeStops];
      next[next.length - 1] = toStopPoint(item);
      setSidebarTab("rota");
      setPanelOpen(true);
      commitStops(next);
    },
    [routeStops, commitStops]
  );

  const handleAddWaypointFromItem = useCallback(
    (item) => {
      const point = toStopPoint(item);
      const next = [...routeStops];

      const emptyIdx = next.findIndex((pt, idx) => idx >= 1 && !pt);
      if (emptyIdx !== -1) {
        next[emptyIdx] = point;
      } else if (next.length < 15) {
        next.push(point);
      } else {
        toast.warning("Limite de paradas atingido", {
          description: "A rota já possui o máximo de 15 pontos.",
        });
        return;
      }

      setSidebarTab("rota");
      setPanelOpen(true);
      commitStops(next);
    },
    [routeStops, commitStops]
  );

  const handleOpenContextMenu = useCallback((ctx) => {
    setContextMenu(ctx);
  }, []);

  const handleCloseContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  const buildPointFromContext = useCallback((ctx, stopIndex) => {
    if (ctx.item) {
      return toStopPoint(ctx.item);
    }
    const letter = getStopLetter(stopIndex);
    return {
      label: `Ponto marcado no mapa (${letter})`,
      subtitle: `${ctx.latitude.toFixed(5)}, ${ctx.longitude.toFixed(5)}`,
      latitude: ctx.latitude,
      longitude: ctx.longitude,
      source: "mapa",
    };
  }, []);

  const handleMarkStopFromContext = useCallback(
    (stopIndex) => {
      if (!contextMenu) return;
      const point = buildPointFromContext(contextMenu, stopIndex);
      const next = [...routeStops];
      next[stopIndex] = point;
      setContextMenu(null);
      setSidebarTab("rota");
      setPanelOpen(true);
      commitStops(next);
    },
    [contextMenu, routeStops, buildPointFromContext, commitStops]
  );

  const handleAddNewStopFromContext = useCallback(() => {
    if (!contextMenu) return;
    if (routeStops.length >= 15) {
      toast.warning("Limite de paradas atingido", {
        description: "A rota já possui o máximo de 15 pontos.",
      });
      setContextMenu(null);
      return;
    }
    const nextIdx = routeStops.length;
    const point = buildPointFromContext(contextMenu, nextIdx);
    const next = [...routeStops, point];
    setContextMenu(null);
    setSidebarTab("rota");
    setPanelOpen(true);
    commitStops(next);
  }, [contextMenu, routeStops, buildPointFromContext, commitStops]);

  const handleSolicitarApoioFromContext = useCallback(() => {
    if (!contextMenu) return;
    setApoioTarget({
      latitude: contextMenu.latitude,
      longitude: contextMenu.longitude,
      item: contextMenu.item || null,
      openSeq: Date.now(),
    });
    setApoioSheetOpen(true);
    setContextMenu(null);
  }, [contextMenu]);

  const handleMoveStop = useCallback(
    (stopIndex, coords) => {
      const letter = getStopLetter(stopIndex);
      const next = [...routeStops];
      const existing = next[stopIndex];
      next[stopIndex] = {
        label: existing?.label || `Ponto ${letter}`,
        subtitle: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
        latitude: coords.latitude,
        longitude: coords.longitude,
        source: "ajuste",
      };
      commitStops(next);
    },
    [routeStops, commitStops]
  );

  const handleClearRoute = useCallback(() => {
    routeCalcIdRef.current += 1;
    setRouteStops([null, null]);
    setRouteResult(null);
  }, []);

  const filledStopsCount = useMemo(
    () =>
      routeStops.filter(
        (s) =>
          s &&
          typeof s.latitude === "number" &&
          typeof s.longitude === "number"
      ).length,
    [routeStops]
  );

  const handleCopyText = useCallback(async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} copiado`, { description: String(value) });
    } catch {
      toast.error("Não foi possível copiar para a área de transferência.");
    }
  }, []);

  const hasAnyAgentActive =
    activeCadastros.agentes_aesir || activeCadastros.agentes_sci2;
  const hasAnyTowerActive =
    activeCadastros.isystems || activeCadastros.ihs || activeCadastros.sba;

  return (
    <div className="relative flex h-[calc(100dvh-var(--app-topbar,0px))] w-full overflow-hidden bg-zinc-50 dark:bg-black">
      {/* Painel Lateral de Controle (Camadas, Filtros e Rota A->B) */}
      <AnimatePresence initial={false}>
        {panelOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 380, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="relative z-20 flex h-full max-w-[90vw] shrink-0 flex-col border-r border-zinc-200 bg-white/95 backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-950/95 overflow-hidden"
          >
            {/* Cabeçalho do Painel */}
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3.5 dark:border-zinc-800">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Radar className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                    <span>Ferramentas</span>
                    <span>&bull;</span>
                    <span>SGR</span>
                  </div>
                  <Tooltip
                    content="Mapa Operacional SGR"
                    onlyWhenTruncated
                    hideFromScreenReader
                    className="min-w-0"
                  >
                    <h1 className="text-sm font-bold tracking-tight text-zinc-950 dark:text-zinc-50 truncate">
                      Mapa Operacional SGR
                    </h1>
                  </Tooltip>
                </div>
              </div>

              <Tooltip content="Recolher painel lateral" className="inline-flex shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Recolher painel lateral"
                  onClick={() => setPanelOpen(false)}
                  className="shrink-0"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </Button>
              </Tooltip>
            </div>

            {/* Navegação interna do Painel: Camadas & Filtros | Rota A -> B */}
            <div
              data-tour="sgr-abas"
              className="grid grid-cols-2 gap-1 border-b border-zinc-200 bg-zinc-100/70 p-1.5 dark:border-zinc-800 dark:bg-zinc-900/70"
            >
              <button
                type="button"
                onClick={() => setSidebarTab("filtros")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer",
                  sidebarTab === "filtros"
                    ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Camadas e Filtros
                {activeCount > 0 && (
                  <span className="rounded-full bg-blue-500/15 px-1.5 py-0.2 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                    {activeCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSidebarTab("rota")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer",
                  sidebarTab === "rota"
                    ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                )}
              >
                <Route className="h-3.5 w-3.5" />
                Rota e Paradas
                {filledStopsCount > 0 && (
                  <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    {filledStopsCount}
                  </span>
                )}
              </button>
            </div>

            {/* Conteúdo rolável do Painel */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {sidebarTab === "filtros" ? (
                <>
                  {/* SEÇÃO 1: Switches dos Cadastros */}
                  <div data-tour="sgr-cadastros" className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5" />
                        Cadastros para Exibir
                      </span>
                      {activeCount > 0 && (
                        <Tooltip
                          content="Desativar todos os cadastros do mapa"
                          className="inline-flex"
                        >
                          <button
                            type="button"
                            onClick={handleDisableAll}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 cursor-pointer"
                          >
                            <PowerOff className="h-3 w-3" />
                            Desligar tudo
                          </button>
                        </Tooltip>
                      )}
                    </div>

                    {/* Grupo Agentes */}
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-0.5">
                        Agentes (Recrutamento)
                      </p>
                      {["agentes_aesir", "agentes_sci2"].map((id) => {
                        const meta = CADASTROS_META[id];
                        const isOn = Boolean(activeCadastros[id]);
                        const isLoading = Boolean(loadingMap[id]);
                        const loadedList = loadedData[id];
                        const filteredCount = (filteredLayers[id] || []).length;

                        return (
                          <div
                            key={id}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors",
                              isOn
                                ? "border-zinc-300 bg-zinc-50/90 dark:border-zinc-700 dark:bg-zinc-900/70"
                                : "border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950"
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleCadastro(id)}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                            >
                              <LegendShape cadastroId={id} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Tooltip
                                    content={meta.label}
                                    onlyWhenTruncated
                                    hideFromScreenReader
                                    className="min-w-0"
                                  >
                                    <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                      {meta.label}
                                    </span>
                                  </Tooltip>
                                  {isOn && loadedList && (
                                    <span className="shrink-0 rounded-full bg-zinc-200/80 px-1.5 py-0.2 text-[10px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                      {filteredCount.toLocaleString("pt-BR")}
                                    </span>
                                  )}
                                </div>
                                <Tooltip
                                  content={meta.description}
                                  onlyWhenTruncated
                                  hideFromScreenReader
                                  className="min-w-0"
                                >
                                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {meta.description}
                                  </p>
                                </Tooltip>
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isOn && loadedList && (
                                <Tooltip
                                  content={`Atualizar ${meta.shortLabel}`}
                                  className="inline-flex"
                                >
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    disabled={isLoading}
                                    aria-label={`Recarregar ${meta.label}`}
                                    onClick={() =>
                                      fetchCadastroData(id, {
                                        forceRefresh: true,
                                      })
                                    }
                                    className="h-7 w-7 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                                  >
                                    <RefreshCw
                                      className={cn(
                                        "h-3.5 w-3.5",
                                        isLoading && "animate-spin"
                                      )}
                                    />
                                  </Button>
                                </Tooltip>
                              )}

                              <Tooltip
                                content={
                                  isOn
                                    ? `Ocultar ${meta.shortLabel} do mapa`
                                    : `Carregar ${meta.shortLabel} no mapa`
                                }
                                className="inline-flex"
                              >
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isOn}
                                  aria-label={`Alternar ${meta.label}`}
                                  onClick={() => handleToggleCadastro(id)}
                                  disabled={isLoading}
                                  className={cn(
                                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer",
                                    isOn
                                      ? "bg-emerald-600"
                                      : "bg-zinc-300 dark:bg-zinc-700"
                                  )}
                                >
                                  {isLoading ? (
                                    <Loader2 className="mx-auto h-3 w-3 animate-spin text-white" />
                                  ) : (
                                    <span
                                      className={cn(
                                        "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform",
                                        isOn ? "translate-x-4.5" : "translate-x-1"
                                      )}
                                    />
                                  )}
                                </button>
                              </Tooltip>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Grupo Torres de Telecom */}
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-0.5">
                        Torres de Telecom (Sites)
                      </p>
                      {["isystems", "ihs", "sba"].map((id) => {
                        const meta = CADASTROS_META[id];
                        const isOn = Boolean(activeCadastros[id]);
                        const isLoading = Boolean(loadingMap[id]);
                        const loadedList = loadedData[id];
                        const filteredCount = (filteredLayers[id] || []).length;

                        return (
                          <div
                            key={id}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors",
                              isOn
                                ? "border-zinc-300 bg-zinc-50/90 dark:border-zinc-700 dark:bg-zinc-900/70"
                                : "border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950"
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleCadastro(id)}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                            >
                              <LegendShape cadastroId={id} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Tooltip
                                    content={meta.label}
                                    onlyWhenTruncated
                                    hideFromScreenReader
                                    className="min-w-0"
                                  >
                                    <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                      {meta.label}
                                    </span>
                                  </Tooltip>
                                  {isOn && loadedList && (
                                    <span className="shrink-0 rounded-full bg-zinc-200/80 px-1.5 py-0.2 text-[10px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                      {filteredCount.toLocaleString("pt-BR")}
                                    </span>
                                  )}
                                </div>
                                <Tooltip
                                  content={meta.description}
                                  onlyWhenTruncated
                                  hideFromScreenReader
                                  className="min-w-0"
                                >
                                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {meta.description}
                                  </p>
                                </Tooltip>
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isOn && loadedList && (
                                <Tooltip
                                  content={`Recarregar base ${meta.shortLabel}`}
                                  className="inline-flex"
                                >
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    disabled={isLoading}
                                    aria-label={`Recarregar ${meta.label}`}
                                    onClick={() =>
                                      fetchCadastroData(id, {
                                        forceRefresh: true,
                                      })
                                    }
                                    className="h-7 w-7 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                                  >
                                    <RefreshCw
                                      className={cn(
                                        "h-3.5 w-3.5",
                                        isLoading && "animate-spin"
                                      )}
                                    />
                                  </Button>
                                </Tooltip>
                              )}

                              <Tooltip
                                content={
                                  isOn
                                    ? `Ocultar ${meta.shortLabel} do mapa`
                                    : `Carregar ${meta.shortLabel} no mapa`
                                }
                                className="inline-flex"
                              >
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isOn}
                                  aria-label={`Alternar ${meta.label}`}
                                  onClick={() => handleToggleCadastro(id)}
                                  disabled={isLoading}
                                  className={cn(
                                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer",
                                    isOn
                                      ? "bg-blue-600"
                                      : "bg-zinc-300 dark:bg-zinc-700"
                                  )}
                                >
                                  {isLoading ? (
                                    <Loader2 className="mx-auto h-3 w-3 animate-spin text-white" />
                                  ) : (
                                    <span
                                      className={cn(
                                        "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform",
                                        isOn ? "translate-x-4.5" : "translate-x-1"
                                      )}
                                    />
                                  )}
                                </button>
                              </Tooltip>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* SEÇÃO 2: Filtros de Refinamento */}
                  <div
                    data-tour="sgr-filtros"
                    className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Filtros
                      </span>
                      {hasAnyAttributeFilter && (
                        <button
                          type="button"
                          onClick={clearAttributeFilters}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                          Limpar filtros
                        </button>
                      )}
                    </div>

                    {/* Busca e UF */}
                    <div className="space-y-2.5">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                        <Input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Buscar nome, código, armário, cidade, telefone..."
                          className="h-9 pl-8 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          UF (Estado)
                        </Label>
                        <SearchableSelect
                          value={ufFilter}
                          onValueChange={setUfFilter}
                          options={ufOptions}
                          placeholder="Todas as UFs"
                          searchPlaceholder="Buscar UF..."
                          emptyMessage="Nenhuma UF encontrada."
                          allowClear
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>

                    {/* Filtros de Agentes (exibidos quando camada de agente está ligada) */}
                    {hasAnyAgentActive && (
                      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-2.5">
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                          <UserCheck className="h-3.5 w-3.5" />
                          Filtros de Agentes
                        </p>

                        {activeCadastros.agentes_aesir && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-1">
                              {AGENT_AESIR_STATUS_OPTIONS.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setAgentStatusFilter(opt.id)}
                                  className={cn(
                                    "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                                    agentStatusFilter === opt.id
                                      ? "border-emerald-600 bg-emerald-600 text-white"
                                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                                  )}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>

                            {agentGrupoOptions.length > 0 && (
                              <SearchableSelect
                                value={agentGrupoFilter}
                                onValueChange={setAgentGrupoFilter}
                                options={agentGrupoOptions}
                                placeholder="Todos os grupos"
                                searchPlaceholder="Buscar grupo..."
                                allowClear
                                className="h-8 text-xs"
                              />
                            )}

                            <div className="space-y-1 pt-1">
                              <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                                Rating (Estrelas)
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {AGENT_RATING_FILTER_OPTIONS.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setAgentRatingFilter(opt.id)}
                                    className={cn(
                                      "rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer",
                                      agentRatingFilter === opt.id
                                        ? "border-amber-500 bg-amber-500 text-white"
                                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                                    )}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {activeCadastros.agentes_sci2 && (
                          <div className="space-y-1.5 pt-1 border-t border-emerald-500/15">
                            <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                              <Database className="h-3 w-3" />
                              SCI2
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {SCI2_FILTER_OPTIONS.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setSci2SubFilter(opt.id)}
                                  className={cn(
                                    "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                                    sci2SubFilter === opt.id
                                      ? "border-violet-600 bg-violet-600 text-white"
                                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                                  )}
                                >
                                  {opt.label === "Guincho" && (
                                    <Truck className="inline h-3 w-3 mr-1" />
                                  )}
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Filtros de Torres de Telecom */}
                    <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 space-y-2.5">
                      <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                        <RadioTower className="h-3.5 w-3.5" />
                        Filtros das Torres de Telecom
                      </p>

                      {!hasAnyTowerActive ? (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Ligue ao menos uma base de torres acima (I-Systems,
                          IHS ou SBA) para habilitar os filtros específicos de
                          tipo, detentora, âncora e status.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {towerFilterOptions.tipos.length > 0 && (
                            <div className="space-y-1">
                              <Label className="text-[10px] uppercase text-zinc-500">
                                Tipo / Rede
                              </Label>
                              <SearchableSelect
                                value={towerTipoFilter}
                                onValueChange={setTowerTipoFilter}
                                options={towerFilterOptions.tipos}
                                placeholder="Todos os tipos"
                                searchPlaceholder="Buscar tipo..."
                                allowClear
                                className="h-8 text-xs"
                              />
                            </div>
                          )}

                          {towerFilterOptions.detentoras.length > 0 && (
                            <div className="space-y-1">
                              <Label className="text-[10px] uppercase text-zinc-500">
                                Detentora / Proprietário
                              </Label>
                              <SearchableSelect
                                value={towerDetentoraFilter}
                                onValueChange={setTowerDetentoraFilter}
                                options={towerFilterOptions.detentoras}
                                placeholder="Todas as detentoras"
                                searchPlaceholder="Buscar detentora..."
                                allowClear
                                className="h-8 text-xs"
                              />
                            </div>
                          )}

                          {towerFilterOptions.ancoras.length > 0 && (
                            <div className="space-y-1">
                              <Label className="text-[10px] uppercase text-zinc-500">
                                Âncora
                              </Label>
                              <SearchableSelect
                                value={towerAncoraFilter}
                                onValueChange={setTowerAncoraFilter}
                                options={towerFilterOptions.ancoras}
                                placeholder="Todas as âncoras"
                                searchPlaceholder="Buscar âncora..."
                                allowClear
                                className="h-8 text-xs"
                              />
                            </div>
                          )}

                          {towerFilterOptions.statuses.length > 0 && (
                            <div className="space-y-1">
                              <Label className="text-[10px] uppercase text-zinc-500">
                                Status do Site
                              </Label>
                              <SearchableSelect
                                value={towerStatusFilter}
                                onValueChange={setTowerStatusFilter}
                                options={towerFilterOptions.statuses}
                                placeholder="Todos os status"
                                searchPlaceholder="Buscar status..."
                                allowClear
                                className="h-8 text-xs"
                              />
                            </div>
                          )}

                          {towerFilterOptions.regioes.length > 0 && (
                            <div className="space-y-1">
                              <Label className="text-[10px] uppercase text-zinc-500">
                                Região
                              </Label>
                              <SearchableSelect
                                value={towerRegiaoFilter}
                                onValueChange={setTowerRegiaoFilter}
                                options={towerFilterOptions.regioes}
                                placeholder="Todas as regiões"
                                searchPlaceholder="Buscar região..."
                                allowClear
                                className="h-8 text-xs"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <SgrRoutePanel
                  stops={routeStops}
                  routeResult={routeResult}
                  calculating={calculatingRoute}
                  loadedCadastros={loadedData}
                  activeCadastros={activeCadastros}
                  onSetStop={handleSetStop}
                  onClearStop={handleClearStop}
                  onAddStopSlot={handleAddStopSlot}
                  onRemoveStopSlot={handleRemoveStopSlot}
                  onMoveStopSlot={handleMoveStopSlot}
                  onReverseStops={handleReverseStops}
                  onClearRoute={handleClearRoute}
                  onCalculateRoute={() => executeCalculateRoute(routeStops)}
                />
              )}
            </div>

            {/* Rodapé do Painel */}
            <div
              data-tour="sgr-rodape"
              className="flex items-center justify-between border-t border-zinc-200 px-4 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400"
            >
              <span>
                Exibindo{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {totalVisiblePins.toLocaleString("pt-BR")}
                </strong>{" "}
                pin(s)
              </span>
              <Tooltip
                content="Agrupa pins próximos por cadastro para manter o mapa rápido"
                className="inline-flex"
              >
                <button
                  type="button"
                  onClick={() => setClusteringEnabled((v) => !v)}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer",
                    clusteringEnabled
                      ? "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                      : "border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                  )}
                >
                  Cluster: {clusteringEnabled ? "ON" : "OFF"}
                </button>
              </Tooltip>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Área Principal do Mapa */}
      <div className="relative flex-1 min-w-0 h-full">
        <SgrMapCanvas
          layersByCadastro={filteredLayers}
          activeCadastros={activeCadastros}
          clusteringEnabled={clusteringEnabled}
          mapStyle={mapStyle}
          routeStops={routeStops}
          routeResult={routeResult}
          fitRequest={fitRequest}
          onMapContextMenu={handleOpenContextMenu}
          onCloseContextMenu={handleCloseContextMenu}
          onMoveStop={handleMoveStop}
          onSetOriginFromItem={handleSetOriginFromItem}
          onSetDestinationFromItem={handleSetDestinationFromItem}
          onAddWaypointFromItem={handleAddWaypointFromItem}
          onCopyText={handleCopyText}
          onCanvasModeNotice={setCanvasNotice}
        />

        {/* Barra Flutuante Superior */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {!panelOpen && (
              <Tooltip
                content="Abrir painel de camadas, filtros e rota"
                side="bottom"
                className="inline-flex"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-tour="sgr-abrir-painel"
                  onClick={() => setPanelOpen(true)}
                  className="h-9 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md shadow-md"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                  Filtros e Rotas
                </Button>
              </Tooltip>
            )}

            {totalVisiblePins > 0 && (
              <Tooltip
                content="Ajustar o zoom do mapa para enquadrar todos os pins filtrados"
                side="bottom"
                className="inline-flex"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFitRequest((n) => n + 1)}
                  className="h-9 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md shadow-md text-xs"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  Enquadrar ({totalVisiblePins.toLocaleString("pt-BR")})
                </Button>
              </Tooltip>
            )}
          </div>

          {/* Seletor de Estilo do Mapa */}
          <div
            data-tour="sgr-estilos"
            className="pointer-events-auto inline-flex items-center rounded-xl border border-zinc-200 bg-white/95 p-1 shadow-md backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95"
          >
            <MapIcon className="mx-1.5 h-3.5 w-3.5 text-zinc-400" />
            {MAP_STYLE_OPTIONS.map((opt) => (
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
                    "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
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
                  Math.min(contextMenu.x, (contextMenu.width || 600) - 264)
                ),
                top: Math.max(
                  8,
                  Math.min(contextMenu.y, (contextMenu.height || 500) - 320)
                ),
              }}
              className="pointer-events-auto absolute z-30 w-64 rounded-xl border border-zinc-200 bg-white/98 p-1.5 text-xs shadow-2xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/98"
            >
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-2.5 py-1.5 dark:border-zinc-800">
                <div className="min-w-0">
                  <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    <MapPin className="h-3 w-3 text-blue-500" />
                    Coordenadas
                  </span>
                  <p className="font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200 truncate">
                    {contextMenu.latitude.toFixed(5)},{" "}
                    {contextMenu.longitude.toFixed(5)}
                  </p>
                </div>
                <Tooltip content="Copiar coordenadas" className="inline-flex shrink-0">
                  <button
                    type="button"
                    aria-label="Copiar coordenadas"
                    onClick={() => {
                      handleCopyText(
                        "Coordenadas",
                        `${contextMenu.latitude}, ${contextMenu.longitude}`
                      );
                      setContextMenu(null);
                    }}
                    className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </Tooltip>
              </div>

              {contextMenu.item && (
                <div className="border-b border-zinc-200/70 px-2.5 py-1.5 dark:border-zinc-800">
                  <Tooltip
                    content={getItemDisplayTitle(contextMenu.item)}
                    onlyWhenTruncated
                    hideFromScreenReader
                    className="min-w-0"
                  >
                    <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                      {getItemDisplayTitle(contextMenu.item)}
                    </p>
                  </Tooltip>
                </div>
              )}

              <div className="py-1 space-y-0.5 max-h-48 overflow-y-auto">
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Marcar ponto na rota
                </p>
                {routeStops.map((_, index) => {
                  const letter = getStopLetter(index);
                  const role = getStopRole(index, routeStops.length);
                  const dotColor =
                    role === "origin"
                      ? "bg-emerald-600"
                      : role === "destination"
                      ? "bg-rose-600"
                      : "bg-amber-600";
                  const labelText =
                    role === "origin"
                      ? `Marcar Origem (${letter})`
                      : role === "destination"
                      ? `Marcar Destino Final (${letter})`
                      : `Marcar Parada (${letter})`;

                  return (
                    <button
                      key={`ctx-stop-${index}`}
                      type="button"
                      onClick={() => handleMarkStopFromContext(index)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900 cursor-pointer"
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
                          dotColor
                        )}
                      >
                        {letter}
                      </span>
                      <span className="truncate">{labelText}</span>
                    </button>
                  );
                })}

                {routeStops.length < 15 && (
                  <button
                    type="button"
                    onClick={handleAddNewStopFromContext}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-400 cursor-pointer"
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    <span>
                      Adicionar parada ({getStopLetter(routeStops.length)})
                    </span>
                  </button>
                )}
              </div>

              <div className="border-t border-zinc-200/80 pt-1 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={handleSolicitarApoioFromContext}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-amber-700 bg-amber-500/10 hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                >
                  <Siren className="h-4 w-4 shrink-0" />
                  <span>Solicitar apoio (Recrutamento)</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Estado Inicial Vazio (sem nada ligado) */}
        <AnimatePresence>
          {activeCount === 0 && filledStopsCount === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="pointer-events-none absolute inset-x-4 bottom-6 z-10 flex justify-center"
            >
              <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border border-zinc-200/90 bg-white/95 px-4 py-3 text-xs shadow-xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Layers className="h-4 w-4" />
                </div>
                <div className="space-y-0.5">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Mapa vazio no carregamento inicial
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Ative um ou mais cadastros no painel{" "}
                    <strong>Camadas e Filtros</strong> para carregar agentes ou
                    torres de telecom.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Aviso quando exibindo >450 pins sem cluster em Canvas */}
        {canvasNotice && activeCount > 0 && (
          <div className="pointer-events-none absolute top-16 right-3 z-10 rounded-lg border border-amber-500/30 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-amber-700 shadow-md backdrop-blur-md dark:bg-zinc-950/95 dark:text-amber-300">
            Modo Canvas ativo (&gt; 450 pins visíveis). Aproxime o zoom para
            ícones detalhados.
          </div>
        )}

        {/* Legenda Dinâmica (apenas dos cadastros ativos) */}
        {activeCount > 0 && (
          <div className="pointer-events-auto absolute bottom-3 left-3 right-14 z-10 flex w-fit max-w-[calc(100%-4.5rem)] flex-wrap items-center gap-2 rounded-xl border border-zinc-200/90 bg-white/92 px-3 py-2 text-[11px] shadow-lg backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/92">
            {CADASTRO_ORDER.filter((id) => activeCadastros[id]).map((id) => {
              const meta = CADASTROS_META[id];
              const count = (filteredLayers[id] || []).length;
              return (
                <div key={id} className="flex items-center gap-1.5">
                  <LegendShape cadastroId={id} />
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {meta.shortLabel}
                  </span>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                    ({count.toLocaleString("pt-BR")})
                  </span>
                </div>
              );
            })}
            {activeCadastros.agentes_aesir && (
              <div className="flex items-center gap-1 border-l border-zinc-200 pl-2 dark:border-zinc-800">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500 border border-white" />
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Desabilitado
                </span>
              </div>
            )}
            {activeCadastros.agentes_sci2 && (
              <div className="flex items-center gap-1 border-l border-zinc-200 pl-2 dark:border-zinc-800">
                <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-amber-500 border border-white" />
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Guincho
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      {/* Sheet de Solicitação de Apoio (SGR -> Recrutamento) */}
      <SgrApoioSheet
        open={apoioSheetOpen}
        target={apoioTarget}
        onOpenChange={setApoioSheetOpen}
      />
    </div>
  );
}
