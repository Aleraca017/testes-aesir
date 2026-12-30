"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  Loader2,
  ShieldAlert,
  Users,
  Building,
  Building2,
  Home,
  CalendarDays,
  CalendarOff,
  CalendarCheck2,
  Filter,
  Eye,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TrocaPreviewSheet } from "@/components/escalas/troca-preview-sheet";
import {
  STATUS_TROCA_LABELS,
  buildFeriadosMap,
  formatDateBr,
  getTrocaStatusBadgeClass,
  isoToLocalDateKey,
  pad2,
  parseDateParts,
} from "@/lib/escalas-utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const TABS = [
  { id: "aguardando supervisor", label: "Aguardando Supervisor" },
  { id: "em_negociacao", label: "Entre Colaboradores" },
  { id: "aprovado", label: "Aprovadas" },
  { id: "cancelado", label: "Canceladas" },
  { id: "todas", label: "Todas" },
];

const TIPO_FILTROS = [
  { id: "todos", label: "Todos os tipos" },
  { id: "12x36", label: "12x36 (Plantão)" },
  { id: "5x2", label: "5x2 (Home Office)" },
];

const MESES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const DIAS_SEMANA_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function formatDateComDiaSemana(val) {
  const key = isoToLocalDateKey(val);
  if (!key) return "—";
  const parts = parseDateParts(key);
  if (!parts) return "—";
  const weekDay = new Date(
    parts.year,
    parts.monthIndex,
    parts.day,
    12,
    0,
    0
  ).getDay();
  return `${DIAS_SEMANA_CURTO[weekDay]}, ${pad2(parts.day)}/${pad2(
    parts.monthIndex + 1
  )}/${parts.year}`;
}

function formatMesReferenciaLabel(mesRef) {
  if (!mesRef || typeof mesRef !== "string") return "Sem mês de referência";
  const match = /^(\d{4})-(\d{2})$/.exec(mesRef.trim());
  if (!match) return mesRef;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return mesRef;
  return `${MESES_PT[monthIndex]} de ${year}`;
}

function getIniciais(nome) {
  if (!nome || typeof nome !== "string") return "?";
  const parts = nome.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getStatusAccentBar(status) {
  switch (status) {
    case "aguardando supervisor":
      return "border-l-amber-500";
    case "aprovado":
      return "border-l-emerald-500";
    case "aguardando solicitado":
      return "border-l-purple-500";
    case "aguardando solicitante":
      return "border-l-sky-500";
    case "cancelado":
    default:
      return "border-l-zinc-400 dark:border-l-zinc-600";
  }
}

async function fetchTrocasSupervisor(apiFetch) {
  const res = await apiFetch("/api/escalas/aprovar-trocas", {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "Não foi possível carregar as trocas.");
  }
  return data;
}

export default function AprovarTrocasPage() {
  const { apiFetch } = useApiAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [trocas, setTrocas] = useState([]);
  const [podeAprovarTrocas, setPodeAprovarTrocas] = useState(false);
  const [activeTab, setActiveTab] = useState("aguardando supervisor");
  const [tipoFiltro, setTipoFiltro] = useState("todos");
  const [mesFiltro, setMesFiltro] = useState("todos");
  const [searchQuery, setSearchQuery] = useState("");
  const [processingId, setProcessingId] = useState(null);

  // Pré-visualização sob demanda do calendário da troca
  const [previewTroca, setPreviewTroca] = useState(null);
  const [previewCache, setPreviewCache] = useState({});
  const [loadingPreviewId, setLoadingPreviewId] = useState(null);
  const [feriadosPorAno, setFeriadosPorAno] = useState({});
  const feriadosFetchedRef = useRef(new Set());

  const aplicarDados = useCallback((data) => {
    setTrocas(Array.isArray(data.trocas) ? data.trocas : []);
    setPodeAprovarTrocas(Boolean(data.podeAprovarTrocas));
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchTrocasSupervisor(apiFetch);
      aplicarDados(data);
    } catch (err) {
      toast.error(err?.message || "Erro ao atualizar solicitações de troca.");
    } finally {
      setRefreshing(false);
    }
  }, [aplicarDados, apiFetch]);

  useEffect(() => {
    let cancelado = false;
    fetchTrocasSupervisor(apiFetch)
      .then((data) => {
        if (!cancelado) aplicarDados(data);
      })
      .catch((err) => {
        if (!cancelado) {
          toast.error(
            err?.message || "Erro ao consultar solicitações de troca."
          );
        }
      })
      .finally(() => {
        if (!cancelado) setLoading(false);
      });

    return () => {
      cancelado = true;
    };
  }, [aplicarDados, apiFetch]);

  const contadores = useMemo(() => {
    let aguardandoSupervisor = 0;
    let aprovado = 0;
    let emNegociacao = 0;
    let cancelado = 0;

    for (const t of trocas) {
      switch (t.status) {
        case "aguardando supervisor":
          aguardandoSupervisor++;
          break;
        case "aprovado":
          aprovado++;
          break;
        case "aguardando solicitado":
        case "aguardando solicitante":
          emNegociacao++;
          break;
        case "cancelado":
          cancelado++;
          break;
        default:
          break;
      }
    }

    return {
      aguardandoSupervisor,
      aprovado,
      emNegociacao,
      cancelado,
      todas: trocas.length,
    };
  }, [trocas]);

  const mesesDisponiveis = useMemo(() => {
    const set = new Set();
    for (const t of trocas) {
      if (t.mesReferencia) set.add(t.mesReferencia);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [trocas]);

  const mesesOptions = useMemo(
    () => [
      { value: "todos", label: "Todos os meses" },
      ...mesesDisponiveis.map((m) => ({
        value: m,
        label: formatMesReferenciaLabel(m),
      })),
    ],
    [mesesDisponiveis]
  );

  const trocasFiltradas = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();

    return trocas.filter((t) => {
      if (activeTab === "em_negociacao") {
        if (
          t.status !== "aguardando solicitado" &&
          t.status !== "aguardando solicitante"
        ) {
          return false;
        }
      } else if (activeTab !== "todas" && t.status !== activeTab) {
        return false;
      }

      if (tipoFiltro !== "todos" && t.tipo !== tipoFiltro) {
        return false;
      }

      if (mesFiltro !== "todos" && t.mesReferencia !== mesFiltro) {
        return false;
      }

      if (!termo) return true;

      return (
        t.solicitanteNome?.toLowerCase().includes(termo) ||
        t.solicitanteCargo?.toLowerCase().includes(termo) ||
        t.solicitadoNome?.toLowerCase().includes(termo) ||
        t.solicitadoCargo?.toLowerCase().includes(termo) ||
        t.escalaNome?.toLowerCase().includes(termo) ||
        t.diretoriaNome?.toLowerCase().includes(termo) ||
        t.mesReferencia?.toLowerCase().includes(termo) ||
        t.tipo?.toLowerCase().includes(termo) ||
        formatDateBr(t.dataFolgaSolicitante).includes(termo) ||
        formatDateBr(t.dataFolgaColega).includes(termo)
      );
    });
  }, [trocas, activeTab, tipoFiltro, mesFiltro, searchQuery]);

  const gruposPorMes = useMemo(() => {
    const map = new Map();

    for (const t of trocasFiltradas) {
      const key = t.mesReferencia || "sem_mes";
      if (!map.has(key)) {
        map.set(key, []);
      }
      map.get(key).push(t);
    }

    const entries = Array.from(map.entries()).sort(([a], [b]) => {
      if (a === "sem_mes") return 1;
      if (b === "sem_mes") return -1;
      return b.localeCompare(a);
    });

    return entries.map(([mesKey, itens]) => {
      // Quando visualizando todas, prioriza pendências de aprovação no topo do mês
      const ordenados = [...itens].sort((a, b) => {
        if (activeTab === "todas") {
          const prioA = a.status === "aguardando supervisor" ? 0 : 1;
          const prioB = b.status === "aguardando supervisor" ? 0 : 1;
          if (prioA !== prioB) return prioA - prioB;
        }
        const tA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
        const tB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
        return tB - tA;
      });

      return {
        mesKey,
        label:
          mesKey === "sem_mes"
            ? "Sem mês de referência"
            : formatMesReferenciaLabel(mesKey),
        itens: ordenados,
      };
    });
  }, [trocasFiltradas, activeTab]);

  const temFiltrosExtras =
    tipoFiltro !== "todos" ||
    mesFiltro !== "todos" ||
    searchQuery.trim().length > 0;

  const limparFiltros = () => {
    setTipoFiltro("todos");
    setMesFiltro("todos");
    setSearchQuery("");
  };

  const handleAbrirPreview = useCallback(
    async (troca) => {
      if (!troca?.id) return;
      setPreviewTroca(troca);

      // Carrega feriados de SP sob demanda apenas quando a troca for 5x2
      if (troca.tipo === "5x2") {
        const solKey = isoToLocalDateKey(troca.dataFolgaSolicitante);
        const ano =
          parseDateParts(solKey)?.year || new Date().getFullYear();
        if (!feriadosFetchedRef.current.has(ano)) {
          feriadosFetchedRef.current.add(ano);
          apiFetch(`/api/localizacao/feriados?ano=${ano}&uf=sp`, {
            cache: "no-store",
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (Array.isArray(d?.feriados)) {
                setFeriadosPorAno((prev) => ({ ...prev, [ano]: d.feriados }));
              }
            })
            .catch(() => {
              feriadosFetchedRef.current.delete(ano);
            });
        }
      }

      if (previewCache[troca.id]) return;

      setLoadingPreviewId(troca.id);
      try {
        const res = await apiFetch(
          `/api/escalas/aprovar-trocas/preview?id=${encodeURIComponent(
            troca.id
          )}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(
            data?.error || "Não foi possível carregar a pré-visualização."
          );
        }
        setPreviewCache((prev) => ({ ...prev, [troca.id]: data }));
      } catch (err) {
        toast.error(
          err?.message || "Erro ao carregar a pré-visualização da escala."
        );
      } finally {
        setLoadingPreviewId((prev) => (prev === troca.id ? null : prev));
      }
    },
    [apiFetch, previewCache]
  );

  const feriadosMapPreview = useMemo(
    () => buildFeriadosMap(Object.values(feriadosPorAno).flat()),
    [feriadosPorAno]
  );

  const handleAvaliarTroca = async (troca, action) => {
    if (!podeAprovarTrocas) {
      toast.error("Ação bloqueada", {
        description:
          "Você precisa da permissão 'aprovar_trocas_wfm' para aprovar ou recusar trocas.",
      });
      return;
    }

    setProcessingId(troca.id);
    try {
      const res = await apiFetch("/api/escalas/aprovar-trocas", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: troca.id, action }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data?.error || "Não foi possível processar a solicitação.");
        return;
      }

      if (data.troca) {
        setTrocas((prev) =>
          prev.map((item) => (item.id === troca.id ? data.troca : item))
        );
      }

      if (previewTroca?.id === troca.id) {
        setPreviewTroca(null);
      }

      toast.success(
        action === "aprovar" ? "Troca aprovada" : "Solicitação recusada",
        {
          description:
            action === "aprovar"
              ? `Solicitação de ${troca.solicitanteNome} aprovada com sucesso.`
              : `Solicitação de ${troca.solicitanteNome} foi marcada como cancelada.`,
        }
      );
    } catch {
      toast.error("Erro de comunicação ao avaliar solicitação.");
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="aprovar-trocas-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Escalas</span>
            <span>&bull;</span>
            <span>Aprovar Trocas</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <ArrowLeftRight className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Aprovação de Trocas (WFM)
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Avalie e aprove solicitações de troca de plantão (12x36) e de Home
            Office (5x2) encaminhadas pelas equipes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={loading || refreshing}
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Aviso de permissão */}
      {!loading && !podeAprovarTrocas && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <p>
            Modo somente visualização: você não possui a permissão{" "}
            <code className="font-mono font-semibold">aprovar_trocas_wfm</code>{" "}
            para aprovar ou recusar trocas.
          </p>
        </div>
      )}

      {/* Indicadores interativos (clicáveis para filtrar por status) */}
      <motion.div
        data-tour="aprovar-trocas-kpis"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <button
          type="button"
          onClick={() => setActiveTab("aguardando supervisor")}
          className="text-left"
        >
          <Card
            className={`h-full bg-white shadow-sm transition-all hover:border-amber-500/60 dark:bg-zinc-950 ${
              activeTab === "aguardando supervisor"
                ? "border-amber-500 ring-2 ring-amber-500/20 dark:border-amber-400"
                : "border-amber-500/30 dark:border-amber-500/25"
            }`}
          >
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Aguardando Supervisor
                </p>
                <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                  {contadores.aguardandoSupervisor}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Clock className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("em_negociacao")}
          className="text-left"
        >
          <Card
            className={`h-full bg-white shadow-sm transition-all hover:border-sky-500/60 dark:bg-zinc-950 ${
              activeTab === "em_negociacao"
                ? "border-sky-500 ring-2 ring-sky-500/20 dark:border-sky-400"
                : "border-zinc-200/80 dark:border-zinc-800/80"
            }`}
          >
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Entre Colaboradores
                </p>
                <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                  {contadores.emNegociacao}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <Users className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("aprovado")}
          className="text-left"
        >
          <Card
            className={`h-full bg-white shadow-sm transition-all hover:border-emerald-500/60 dark:bg-zinc-950 ${
              activeTab === "aprovado"
                ? "border-emerald-500 ring-2 ring-emerald-500/20 dark:border-emerald-400"
                : "border-emerald-500/25 dark:border-emerald-500/20"
            }`}
          >
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Aprovadas
                </p>
                <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                  {contadores.aprovado}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("cancelado")}
          className="text-left"
        >
          <Card
            className={`h-full bg-white shadow-sm transition-all hover:border-zinc-400 dark:bg-zinc-950 dark:hover:border-zinc-600 ${
              activeTab === "cancelado"
                ? "border-zinc-500 ring-2 ring-zinc-500/20 dark:border-zinc-400"
                : "border-zinc-200/80 dark:border-zinc-800/80"
            }`}
          >
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Canceladas
                </p>
                <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                  {contadores.cancelado}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-500/10 text-zinc-500 dark:text-zinc-400">
                <XCircle className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>
      </motion.div>

      {/* Painel de Filtros e Lista Organizada */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950">
          <CardHeader
            data-tour="aprovar-trocas-filtros"
            className="space-y-4 border-b border-zinc-100 pb-5 dark:border-zinc-800/80"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle className="text-lg">
                  Solicitações de Troca
                </CardTitle>
                <CardDescription>
                  Agrupadas por mês de referência. Apenas solicitações em
                  &ldquo;Aguardando Supervisor&rdquo; ficam liberadas para
                  aprovação ou recusa.
                </CardDescription>
              </div>

              <div className="relative w-full lg:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar colaborador, escala, diretoria ou data..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 text-xs"
                />
              </div>
            </div>

            {/* Abas de Status */}
            <div className="flex flex-wrap gap-2">
              {TABS.map((tab) => {
                const count =
                  tab.id === "aguardando supervisor"
                    ? contadores.aguardandoSupervisor
                    : tab.id === "em_negociacao"
                    ? contadores.emNegociacao
                    : tab.id === "aprovado"
                    ? contadores.aprovado
                    : tab.id === "cancelado"
                    ? contadores.cancelado
                    : contadores.todas;
                const active = activeTab === tab.id;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active
                          ? "bg-white/20 text-white dark:bg-black/20 dark:text-black"
                          : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Filtros secundários: Tipo de escala + Mês de referência */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-zinc-50/80 px-3 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/40">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <Filter className="h-3.5 w-3.5" />
                  Escala:
                </span>
                <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
                  {TIPO_FILTROS.map((f) => {
                    const active = tipoFiltro === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTipoFiltro(f.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                            : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {mesesDisponiveis.length > 0 && (
                  <div className="w-52">
                    <SearchableSelect
                      id="aprovar-trocas-mes"
                      value={mesFiltro}
                      onValueChange={(val) => setMesFiltro(val || "todos")}
                      options={mesesOptions}
                      icon={CalendarDays}
                      placeholder="Todos os meses"
                      searchPlaceholder="Buscar mês..."
                      emptyMessage="Nenhum mês encontrado."
                      allowClear={mesFiltro !== "todos"}
                      clearOptionValue="todos"
                      className="h-8 rounded-lg border-zinc-200 bg-white text-xs dark:border-zinc-800 dark:bg-zinc-950"
                    />
                  </div>
                )}

                {temFiltrosExtras && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={limparFiltros}
                    className="h-8 px-2.5 text-xs text-zinc-600 dark:text-zinc-400"
                  >
                    Limpar filtros
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent
            data-tour="aprovar-trocas-lista"
            className="p-4 sm:p-6"
          >
            {loading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">
                  Carregando solicitações de troca...
                </span>
              </div>
            ) : gruposPorMes.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <ArrowLeftRight className="mb-2 h-8 w-8 text-zinc-400" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhuma solicitação encontrada
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Não há solicitações correspondentes aos filtros selecionados.
                </p>
                {temFiltrosExtras && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={limparFiltros}
                    className="mt-4"
                  >
                    Limpar filtros
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-7">
                {gruposPorMes.map((grupo) => (
                  <section key={grupo.mesKey} className="space-y-3">
                    {/* Cabeçalho do Mês */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                        <h2 className="text-sm font-semibold capitalize text-zinc-900 dark:text-zinc-100">
                          {grupo.label}
                        </h2>
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {grupo.itens.length}{" "}
                          {grupo.itens.length === 1
                            ? "solicitação"
                            : "solicitações"}
                        </span>
                      </div>
                      <div className="hidden h-px flex-1 bg-zinc-200/80 dark:bg-zinc-800/80 sm:block" />
                    </div>

                    {/* Cards de Troca */}
                    <div className="space-y-3">
                      <AnimatePresence initial={false}>
                        {grupo.itens.map((t) => {
                          const aguardandoSupervisor =
                            t.status === "aguardando supervisor";
                          const isBusy = processingId === t.id;
                          const is5x2 = t.tipo === "5x2";

                          return (
                            <motion.div
                              key={t.id}
                              layout
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -6 }}
                              transition={{ duration: 0.18 }}
                              className={`overflow-hidden rounded-xl border border-l-4 border-zinc-200/90 bg-white shadow-xs transition-colors hover:border-zinc-300 dark:border-zinc-800/90 dark:bg-zinc-900/40 dark:hover:border-zinc-700 ${getStatusAccentBar(
                                t.status
                              )}`}
                            >
                              {/* Topo do card: Tipo, Escala, Diretoria e Status */}
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/70">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${
                                      is5x2
                                        ? "border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                        : "border-purple-500/30 bg-purple-500/15 text-purple-700 dark:text-purple-300"
                                    }`}
                                  >
                                    {is5x2 ? (
                                      <>
                                        <Home className="h-3 w-3" />
                                        5x2 • Home Office
                                      </>
                                    ) : (
                                      <>
                                        <ArrowLeftRight className="h-3 w-3" />
                                        12x36 • Plantão
                                      </>
                                    )}
                                  </span>

                                  {t.escalaNome && (
                                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                                      {t.escalaNome}
                                    </span>
                                  )}

                                  {t.escalaHorario && (
                                    <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                                      <Clock className="h-3 w-3" />
                                      {t.escalaHorario}
                                    </span>
                                  )}

                                  {t.diretoriaNome && (
                                    <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                                      <Building className="h-3 w-3" />
                                      {t.diretoriaNome}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2">
                                  {t.criadoEm && (
                                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                      Criada em {formatDateBr(t.criadoEm)}
                                    </span>
                                  )}
                                  <span
                                    className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${getTrocaStatusBadgeClass(
                                      t.status
                                    )}`}
                                  >
                                    {STATUS_TROCA_LABELS[t.status] || t.status}
                                  </span>
                                </div>
                              </div>

                              {/* Corpo do card: Resumo visual claro da troca */}
                              <div className="p-4">
                                {is5x2 ? (
                                  <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
                                    {/* Colaborador 5x2 */}
                                    <div className="flex items-center gap-3 lg:col-span-4">
                                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-xs font-bold text-sky-700 dark:text-sky-300">
                                        {getIniciais(t.solicitanteNome)}
                                      </div>
                                      <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                          {t.solicitanteNome}
                                        </p>
                                        <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                          {t.solicitanteCargo ||
                                            "Solicitante (5x2)"}
                                        </p>
                                      </div>
                                    </div>

                                    {/* Fluxo Visual: HO original -> Novo HO */}
                                    <div className="grid gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-center lg:col-span-8">
                                      <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/80 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/70">
                                        <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                          <Building2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                          HO original (vira Presencial)
                                        </p>
                                        <p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                          {formatDateComDiaSemana(
                                            t.dataFolgaSolicitante
                                          )}
                                        </p>
                                      </div>

                                      <div className="hidden justify-center sm:flex">
                                        <div className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                                          <ArrowRight className="h-3.5 w-3.5" />
                                        </div>
                                      </div>

                                      <div className="rounded-lg border border-sky-500/35 bg-sky-500/[0.08] px-3 py-2.5 dark:border-sky-500/30 dark:bg-sky-500/[0.12]">
                                        <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-sky-700 dark:text-sky-300">
                                          <Home className="h-3.5 w-3.5" />
                                          Novo dia de Home Office
                                        </p>
                                        <p className="mt-1 text-sm font-semibold text-sky-900 dark:text-sky-100">
                                          {formatDateComDiaSemana(
                                            t.dataFolgaColega
                                          )}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-stretch">
                                    {/* Bloco Solicitante (12x36) */}
                                    <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                                      <div className="flex items-center gap-2.5">
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-500/15 text-xs font-bold text-purple-700 dark:text-purple-300">
                                          {getIniciais(t.solicitanteNome)}
                                        </div>
                                        <div className="min-w-0">
                                          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                            Solicitante
                                          </span>
                                          <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                            {t.solicitanteNome}
                                          </p>
                                          {t.solicitanteCargo && (
                                            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                              {t.solicitanteCargo}
                                            </p>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                                        <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                                          <CalendarOff className="h-3.5 w-3.5" />
                                          Folga solicitada:
                                        </span>
                                        <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                                          {formatDateComDiaSemana(
                                            t.dataFolgaSolicitante
                                          )}
                                        </strong>
                                      </div>
                                    </div>

                                    {/* Conector de troca */}
                                    <div className="flex items-center justify-center">
                                      <div className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-500 shadow-2xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                                        <ArrowLeftRight className="h-4 w-4" />
                                      </div>
                                    </div>

                                    {/* Bloco Colega (12x36) */}
                                    <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                                      <div className="flex items-center gap-2.5">
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-200/80 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                          {getIniciais(t.solicitadoNome || "?")}
                                        </div>
                                        <div className="min-w-0">
                                          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                            Colega na troca
                                          </span>
                                          <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                            {t.solicitadoNome || "—"}
                                          </p>
                                          {t.solicitadoCargo && (
                                            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                              {t.solicitadoCargo}
                                            </p>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                                        <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                                          <CalendarCheck2 className="h-3.5 w-3.5" />
                                          Folga do colega:
                                        </span>
                                        {t.dataFolgaColega ? (
                                          <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                                            {formatDateComDiaSemana(
                                              t.dataFolgaColega
                                            )}
                                          </strong>
                                        ) : (
                                          <span className="italic text-zinc-400 dark:text-zinc-500">
                                            Aguardando definição
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Rodapé do card: Histórico de aprovação e botões de ação */}
                              <div className="flex flex-col gap-3 border-t border-zinc-100 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800/80">
                                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                  {t.aprovadoPorNome ? (
                                    <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                      Aprovada por{" "}
                                      <strong className="font-semibold">
                                        {t.aprovadoPorNome}
                                      </strong>{" "}
                                      em {formatDateBr(t.aprovadoEm)}
                                    </span>
                                  ) : aguardandoSupervisor ? (
                                    <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                                      <Clock className="h-3.5 w-3.5 shrink-0" />
                                      Pronta para avaliação da supervisão
                                    </span>
                                  ) : t.status === "aguardando solicitado" ? (
                                    <span>
                                      Aguardando {t.solicitadoNome || "colega"}{" "}
                                      escolher o dia em que deseja folgar
                                    </span>
                                  ) : t.status === "aguardando solicitante" ? (
                                    <span>
                                      Aguardando {t.solicitanteNome} confirmar a
                                      proposta do colega
                                    </span>
                                  ) : (
                                    <span>
                                      Solicitação encerrada{" "}
                                      {t.atualizadoEm
                                        ? `em ${formatDateBr(t.atualizadoEm)}`
                                        : ""}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleAbrirPreview(t)}
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    Pré-visualizar escala
                                  </Button>

                                  {aguardandoSupervisor && (
                                    <>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={!podeAprovarTrocas || isBusy}
                                        onClick={() =>
                                          handleAvaliarTroca(t, "recusar")
                                        }
                                        className="border-red-500/30 text-red-600 hover:bg-red-500/10 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/15"
                                      >
                                        <XCircle className="h-3.5 w-3.5" />
                                        Recusar
                                      </Button>

                                      <Tooltip
                                        content={
                                          !podeAprovarTrocas
                                            ? "Permissão 'aprovar_trocas_wfm' necessária"
                                            : "Aprovar troca"
                                        }
                                        className="inline-flex"
                                      >
                                        <Button
                                          type="button"
                                          size="sm"
                                          disabled={!podeAprovarTrocas || isBusy}
                                          onClick={() =>
                                            handleAvaliarTroca(t, "aprovar")
                                          }
                                          className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                                        >
                                          {isBusy ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                          )}
                                          Aprovar
                                        </Button>
                                      </Tooltip>
                                    </>
                                  )}
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
      {/* Sheet de pré-visualização do calendário da troca */}
      <TrocaPreviewSheet
        open={Boolean(previewTroca)}
        onOpenChange={(open) => {
          if (!open) setPreviewTroca(null);
        }}
        troca={previewTroca}
        todasTrocas={trocas}
        previewData={previewTroca ? previewCache[previewTroca.id] || null : null}
        loadingPreview={Boolean(
          previewTroca &&
            loadingPreviewId === previewTroca.id &&
            !previewCache[previewTroca.id]
        )}
        feriadosMap={feriadosMapPreview}
        podeAprovarTrocas={podeAprovarTrocas}
        processing={Boolean(previewTroca && processingId === previewTroca.id)}
        onAvaliar={handleAvaliarTroca}
      />
    </div>
  );
}
