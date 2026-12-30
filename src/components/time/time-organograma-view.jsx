"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlowProvider,
  useReactFlow,
} from "reactflow";
import "reactflow/dist/style.css";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Building2,
  Loader2,
  Maximize2,
  Network,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  User,
  Users,
  UsersRound,
  Workflow,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useTheme } from "@/components/theme-provider";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { cn } from "@/lib/utils";
import { filterOrganogramasByMemberUid } from "@/lib/meu-time";
import { buildOrganogramaGraph, getLineageSets } from "@/lib/time-org-layout";
import { ORGANOGRAMA_NODE_TYPES } from "@/components/time/organograma-nodes";
import { MembroDetalhesSheet } from "@/components/time/membro-detalhes-sheet";

function pickInitialOrganograma(lista = [], currentUserUid = null) {
  if (!Array.isArray(lista) || lista.length === 0) return null;
  if (currentUserUid) {
    const withUser = lista.find((org) =>
      (org.membros || []).some((m) => m.uid === currentUserUid)
    );
    if (withUser) return withUser.id;
  }
  return lista[0].id;
}

function OrganogramaFlowCanvas({
  organograma,
  currentUserUid,
  isShowTime,
  selectedUid,
  focusRequest,
  onSelectUid,
  onOpenDetails,
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const { fitView } = useReactFlow();

  const handleSelectMember = useCallback(
    (uid) => {
      const nextUid = selectedUid === uid ? null : uid;
      onSelectUid?.(nextUid);
    },
    [selectedUid, onSelectUid]
  );

  const handleOpenMemberDetails = useCallback(
    (uid) => {
      onSelectUid?.(uid);
      onOpenDetails?.(uid);
    },
    [onSelectUid, onOpenDetails]
  );

  const baseGraph = useMemo(
    () =>
      buildOrganogramaGraph(organograma, {
        currentUserUid,
        selectedUid,
        isShowTime,
      }),
    [organograma, currentUserUid, selectedUid, isShowTime]
  );

  const styledNodes = useMemo(() => {
    return baseGraph.nodes.map((node) => {
      if (node.type === "orgUenBox") {
        return {
          ...node,
          data: {
            ...node.data,
            onSelectMember: handleSelectMember,
            onOpenMemberDetails: handleOpenMemberDetails,
          },
        };
      }
      return node;
    });
  }, [baseGraph.nodes, handleSelectMember, handleOpenMemberDetails]);

  const styledEdges = useMemo(() => {
    return baseGraph.edges.map((edge) => {
      const isHighlighted = Boolean(edge.data?.isHighlighted);
      const isHierarchy = edge.data?.kind === "hierarchy";
      const stroke = isHighlighted
        ? isDark
          ? "#34d399"
          : "#059669"
        : isHierarchy
        ? isDark
          ? "#71717a"
          : "#a1a1aa"
        : isDark
        ? "#a1a1aa"
        : "#52525b";

      return {
        ...edge,
        style: {
          ...edge.style,
          stroke,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: stroke,
        },
      };
    });
  }, [baseGraph.edges, isDark]);

  const handleNodeClick = useCallback(
    (_event, node) => {
      if (!node || node.type !== "orgUser") return;
      handleSelectMember(node.id);
    },
    [handleSelectMember]
  );

  const handleNodeDoubleClick = useCallback(
    (_event, node) => {
      if (!node || node.type !== "orgUser") return;
      handleOpenMemberDetails(node.id);
    },
    [handleOpenMemberDetails]
  );

  const handlePaneClick = useCallback(() => {
    if (selectedUid) {
      onSelectUid?.(null);
    }
  }, [selectedUid, onSelectUid]);

  const handleFocusMember = useCallback(
    (uid) => {
      if (!uid) {
        onSelectUid?.(null);
        return;
      }
      onSelectUid?.(uid);
      const targetNodeId = baseGraph.memberNodeIdMap[uid] || uid;
      setTimeout(() => {
        fitView({
          nodes: [{ id: targetNodeId }],
          duration: 420,
          padding: 0.55,
          maxZoom: 1.15,
        });
      }, 20);
    },
    [baseGraph.memberNodeIdMap, fitView, onSelectUid]
  );

  const memberSearchOptions = useMemo(() => {
    const niveisMap = new Map(
      (organograma?.niveis || []).map((n) => [n.id, n.nome])
    );
    return (organograma?.membros || [])
      .slice()
      .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"))
      .map((m) => {
        const aeAtivo = Boolean(isShowTime && m.alterEgo?.ativo);
        const label = aeAtivo && m.alterEgo?.nome ? m.alterEgo.nome : m.nome;
        const cargo = aeAtivo && m.alterEgo?.cargo ? m.alterEgo.cargo : m.cargo;
        const uensLabel = Array.isArray(m.uens) ? m.uens.join(", ") : "";
        return {
          value: m.uid,
          label,
          description: [
            aeAtivo && m.alterEgo?.nome ? m.nome : null,
            niveisMap.get(m.nivelId),
            cargo,
            uensLabel || null,
          ]
            .filter(Boolean)
            .join(" • "),
          icon: aeAtivo ? Sparkles : User,
        };
      });
  }, [organograma, isShowTime]);

  const selectedMember = useMemo(() => {
    if (!selectedUid) return null;
    return (
      (organograma?.membros || []).find((m) => m.uid === selectedUid) || null
    );
  }, [organograma, selectedUid]);

  const selectedLineage = useMemo(
    () => getLineageSets(organograma?.membros || [], selectedUid),
    [organograma, selectedUid]
  );

  // Ajusta o viewport quando troca de organograma
  useEffect(() => {
    const timer = setTimeout(() => {
      fitView({ duration: 320, padding: 0.14 });
    }, 60);
    return () => clearTimeout(timer);
  }, [organograma?.id, fitView]);

  // Centraliza quando navegado pelo painel de detalhes
  useEffect(() => {
    if (!focusRequest?.uid) return;
    const targetNodeId =
      baseGraph.memberNodeIdMap[focusRequest.uid] || focusRequest.uid;
    const timer = setTimeout(() => {
      fitView({
        nodes: [{ id: targetNodeId }],
        duration: 420,
        padding: 0.55,
        maxZoom: 1.15,
      });
    }, 40);
    return () => clearTimeout(timer);
  }, [focusRequest, baseGraph.memberNodeIdMap, fitView]);

  if (!organograma || (organograma.membros || []).length === 0) {
    return (
      <div
        data-tour="time-fluxograma-vazio"
        className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="max-w-md space-y-2">
          <Users className="mx-auto h-8 w-8 text-zinc-400" />
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Este organograma ainda não possui colaboradores
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Adicione colaboradores internos e organize seus níveis hierárquicos no módulo de gestão para visualizá-los no fluxograma.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      data-tour="time-fluxograma"
      className="relative flex-1 min-h-[560px] w-full overflow-hidden rounded-2xl border border-zinc-200/90 bg-zinc-50 dark:border-zinc-800/90 dark:bg-zinc-950 shadow-sm"
    >
      <ReactFlow
        className="org-flow-canvas"
        nodes={styledNodes}
        edges={styledEdges}
        nodeTypes={ORGANOGRAMA_NODE_TYPES}
        onNodeClick={handleNodeClick}
        onNodeDoubleClick={handleNodeDoubleClick}
        onPaneClick={handlePaneClick}
        fitView
        fitViewOptions={{ padding: 0.14 }}
        minZoom={0.2}
        maxZoom={1.75}
        nodesDraggable={false}
        nodesConnectable={false}
        elevateEdgesOnSelect={false}
        elementsSelectable
        panOnDrag
        zoomOnScroll
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.2}
          color={isDark ? "#27272a" : "#d4d4d8"}
        />

        <Controls
          showInteractive={false}
          className={cn(
            "!shadow-md !rounded-xl !overflow-hidden !border",
            isDark
              ? "!border-zinc-800 !bg-zinc-900 [&>button]:!bg-zinc-900 [&>button]:!border-zinc-800 [&>button]:!text-zinc-200 [&>button:hover]:!bg-zinc-800 [&>button>svg]:!fill-current"
              : "!border-zinc-200 !bg-white [&>button]:!bg-white [&>button]:!border-zinc-200 [&>button]:!text-zinc-700 [&>button:hover]:!bg-zinc-100 [&>button>svg]:!fill-current"
          )}
        />

        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => {
            if (n.type === "orgRoot") return isDark ? "#fafafa" : "#18181b";
            if (n.type === "orgUenBox") return isDark ? "#27272a" : "#e4e4e7";
            if (n.data?.isSelected) return isDark ? "#fafafa" : "#09090b";
            if (n.data?.isCurrentUser) return "#10b981";
            return isDark ? "#3f3f46" : "#a1a1aa";
          }}
          nodeStrokeWidth={0}
          maskColor={
            isDark ? "rgba(9, 9, 11, 0.72)" : "rgba(244, 244, 245, 0.75)"
          }
          className={cn(
            "!rounded-xl !border !shadow-md",
            isDark
              ? "!border-zinc-800 !bg-zinc-900/95"
              : "!border-zinc-200 !bg-white/95"
          )}
        />

        {/* Painel Superior Esquerdo: Legenda fixa do fluxograma */}
        <Panel position="top-left" className="!m-3 hidden sm:block">
          <div className="flex items-center gap-3 rounded-xl border border-zinc-200/90 bg-white/90 px-3 py-2 text-[11px] text-zinc-600 shadow-xs backdrop-blur-md dark:border-zinc-800/90 dark:bg-zinc-900/90 dark:text-zinc-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Workflow className="h-3.5 w-3.5 text-zinc-500" />
              Fluxograma Fixo
            </span>
            <span className="h-3 w-px bg-zinc-200 dark:bg-zinc-800" />
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full bg-zinc-600 dark:bg-zinc-300" />
              Reporte direto
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-zinc-400 dark:border-zinc-500" />
              Estrutura / UEN
            </span>
          </div>
        </Panel>

        {/* Painel Superior Direito: Busca e Ajuste de Zoom */}
        <Panel position="top-right" className="!m-3 flex flex-wrap items-center gap-2">
          <div data-tour="time-busca" className="w-60 sm:w-72">
            <SearchableSelect
              value={selectedUid || ""}
              onValueChange={(val) => handleFocusMember(val || null)}
              options={memberSearchOptions}
              placeholder="Localizar colaborador..."
              searchPlaceholder="Buscar por nome, cargo ou UEN..."
              emptyMessage="Nenhum colaborador neste organograma."
              clearOptionLabel="Limpar seleção"
              clearOptionValue=""
              allowClear
              icon={Search}
              className="h-9 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md text-xs"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fitView({ duration: 350, padding: 0.14 })}
            className="h-9 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md text-xs"
            title="Centralizar e ajustar fluxograma à tela"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Centralizar</span>
          </Button>
        </Panel>

        {/* Painel Inferior Esquerdo: Resumo do Colaborador Selecionado */}
        {selectedMember && (
          <Panel position="bottom-left" className="!m-3">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95">
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-950 dark:text-zinc-50 truncate max-w-[220px]">
                  {selectedMember.nome}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {selectedLineage.ancestorUids.size} acima &bull;{" "}
                  {selectedLineage.descendantUids.size} abaixo na cadeia
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onOpenDetails?.(selectedMember.uid)}
                  className="h-7 px-2.5 text-[11px]"
                >
                  Detalhes
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => onSelectUid?.(null)}
                  className="h-7 w-7 p-0"
                  title="Limpar destaque"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}

export function TimeOrganogramaView() {
  const { apiFetch } = useApiAuth();

  const [loading, setLoading] = useState(true);
  const [organogramas, setOrganogramas] = useState([]);
  const [currentUserUid, setCurrentUserUid] = useState(null);
  const [podeOrganizar, setPodeOrganizar] = useState(false);

  const [selectedOrgId, setSelectedOrgId] = useState(null);
  const [selectedMemberUid, setSelectedMemberUid] = useState(null);
  const [focusRequest, setFocusRequest] = useState(null);
  const [detailsSheetUid, setDetailsSheetUid] = useState(null);
  const [isShowTime, setIsShowTime] = useState(false);

  const fetchOrganogramas = useCallback(async () => {
    const response = await apiFetch("/api/time", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json();
    return { ok: response.ok, data };
  }, [apiFetch]);

  const applyPayload = useCallback((data, preferredOrgId = null) => {
    const uid = data.currentUserUid || null;
    const lista = filterOrganogramasByMemberUid(data.organogramas || [], uid);
    setOrganogramas(lista);
    setCurrentUserUid(uid);
    setPodeOrganizar(Boolean(data.podeOrganizar));

    const match = preferredOrgId
      ? lista.find((o) => o.id === preferredOrgId)
      : null;
    const nextId = match ? match.id : pickInitialOrganograma(lista, uid);
    setSelectedOrgId(nextId);
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const { ok, data } = await fetchOrganogramas();
      if (!ok) {
        toast.error("Erro ao carregar organogramas", {
          description:
            data.error || "Não foi possível buscar os dados do time.",
        });
        return;
      }
      applyPayload(data, selectedOrgId);
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível comunicar com o servidor.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    fetchOrganogramas()
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          toast.error("Erro ao carregar organogramas", {
            description:
              data.error || "Não foi possível buscar os dados do time.",
          });
          setLoading(false);
          return;
        }
        applyPayload(data);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        toast.error("Falha de conexão", {
          description: "Não foi possível comunicar com o servidor.",
        });
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchOrganogramas, applyPayload]);

  const activeOrganograma = useMemo(
    () => organogramas.find((o) => o.id === selectedOrgId) || null,
    [organogramas, selectedOrgId]
  );

  const detailsMember = useMemo(() => {
    if (!detailsSheetUid || !activeOrganograma) return null;
    return (
      (activeOrganograma.membros || []).find(
        (m) => m.uid === detailsSheetUid
      ) || null
    );
  }, [detailsSheetUid, activeOrganograma]);

  const handleSwitchOrganograma = (orgId) => {
    if (orgId === selectedOrgId) return;
    setSelectedOrgId(orgId);
    setSelectedMemberUid(null);
    setDetailsSheetUid(null);
  };

  return (
    <div className="mx-auto flex h-full max-w-[1600px] flex-col px-6 py-6 lg:py-8 space-y-5">
      {/* Cabeçalho */}
      <motion.div
        data-tour="time-cabecalho"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-5 dark:border-zinc-800 shrink-0"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <UsersRound className="h-3.5 w-3.5" />
            <span>Fluxograma Organizacional</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Network className="h-6 w-6 text-zinc-700 dark:text-zinc-300" />
            Organograma do Time
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
            Explore a estrutura fixa do time com liderança por nível hierárquico e operação agrupada por UEN. Clique em um colaborador para destacar a cadeia de comando ou dê duplo clique para abrir os detalhes.
          </p>
        </div>

        <div
          data-tour="time-acoes"
          className="flex flex-wrap items-center gap-2 shrink-0"
        >
          {organogramas.length > 0 && (
            <button
              type="button"
              onClick={() => setIsShowTime((prev) => !prev)}
              aria-pressed={isShowTime}
              title={
                isShowTime
                  ? "Desativar modo ShowTime TCG"
                  : "Ativar modo ShowTime TCG nos cards"
              }
              className={cn(
                "relative inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer overflow-hidden",
                isShowTime
                  ? "border-amber-400 bg-gradient-to-r from-[#0f1024] via-[#261142] to-[#0f172a] text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.35)]"
                  : "border-zinc-200 bg-white text-zinc-800 hover:border-amber-500/50 hover:bg-amber-500/5 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-amber-400/50"
              )}
            >
              {isShowTime && (
                <span className="showtime-foil-glare pointer-events-none" />
              )}
              <Sparkles
                className={cn(
                  "relative z-10 h-3.5 w-3.5",
                  isShowTime ? "text-amber-300 animate-pulse" : "text-amber-500"
                )}
              />
              <span className="relative z-10">ShowTime</span>
            </button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>

          {podeOrganizar && (
            <Link
              href="/gerencia/meu-time"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-zinc-900 px-3 text-xs font-medium text-zinc-50 shadow-sm transition-colors hover:bg-zinc-900/90 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-50/90"
            >
              <Settings2 className="h-4 w-4" />
              Organizar Times
            </Link>
          )}
        </div>
      </motion.div>

      {loading ? (
        <div className="flex flex-1 flex-col items-center justify-center py-20 text-zinc-500 dark:text-zinc-400 gap-3">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-xs">Carregando fluxograma do time...</span>
        </div>
      ) : organogramas.length === 0 ? (
        <Card
          data-tour="time-vazio"
          className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
        >
          <CardContent className="flex flex-col items-center justify-center py-16 text-center space-y-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
              <Network className="h-7 w-7 text-zinc-500 dark:text-zinc-400" />
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                Você ainda não está vinculado a nenhum time
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Cada colaborador visualiza apenas o organograma do time em que participa. Solicite à gestão a sua inclusão em um time para acompanhar o fluxograma.
              </p>
            </div>
            {podeOrganizar && (
              <Link
                href="/gerencia/meu-time"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-zinc-900 px-4 text-sm font-medium text-zinc-50 shadow-sm transition-colors hover:bg-zinc-900/90 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-50/90"
              >
                <Settings2 className="h-4 w-4" />
                Configurar em Gerência
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-1 flex-col min-h-0 space-y-4">
          {/* Abas de seleção de organograma */}
          <div
            data-tour="time-abas"
            className="flex flex-wrap items-center justify-between gap-3 shrink-0"
          >
            <div className="flex flex-wrap items-center gap-2">
              {organogramas.map((org) => {
                const isActive = org.id === selectedOrgId;
                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => handleSwitchOrganograma(org.id)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-all cursor-pointer",
                      isActive
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 shadow-xs dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    )}
                  >
                    <Network className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    <span>{org.nome}</span>
                    {org.diretoriaNome && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                          isActive
                            ? "bg-white/15 text-current dark:bg-black/15"
                            : "bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"
                        )}
                      >
                        <Building2 className="h-2.5 w-2.5" />
                        {org.diretoriaNome}
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                        isActive
                          ? "bg-white/20 text-current dark:bg-black/15"
                          : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                      )}
                    >
                      {org.membros?.length || 0}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeOrganograma?.descricao && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-md">
                {activeOrganograma.descricao}
              </p>
            )}
          </div>

          {/* Canvas React Flow Fixo */}
          <ReactFlowProvider>
            <OrganogramaFlowCanvas
              organograma={activeOrganograma}
              currentUserUid={currentUserUid}
              isShowTime={isShowTime}
              selectedUid={selectedMemberUid}
              focusRequest={focusRequest}
              onSelectUid={setSelectedMemberUid}
              onOpenDetails={(uid) => setDetailsSheetUid(uid)}
            />
          </ReactFlowProvider>
        </div>
      )}

      {/* Sheet de Detalhes do Colaborador */}
      <MembroDetalhesSheet
        open={Boolean(detailsMember)}
        onOpenChange={(open) => {
          if (!open) setDetailsSheetUid(null);
        }}
        membro={detailsMember}
        organograma={activeOrganograma}
        isShowTime={isShowTime}
        onFocusMembro={(uid) => {
          setSelectedMemberUid(uid);
          setDetailsSheetUid(uid);
          setFocusRequest({ uid, seq: Date.now() });
        }}
      />
    </div>
  );
}
