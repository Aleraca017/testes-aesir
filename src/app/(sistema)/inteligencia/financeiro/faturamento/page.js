"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  FileText,
  Filter,
  Layers,
  Loader2,
  RadioTower,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import { FaturamentoStatusSelect } from "@/components/financeiro/faturamento-status-select";
import { FaturamentoDetalheSheet } from "@/components/financeiro/faturamento-detalhe-sheet";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { cn } from "@/lib/utils";
import {
  STATUS_FATURAMENTO_LABELS,
  STATUS_FATURAMENTO_OPTIONS,
  STATUS_FATURAMENTO_STYLES,
  UEN_TABS_BASE,
  formatMesLabel,
  gerarOpcoesMes,
  getCurrentMonthKeySaoPaulo,
  normalizeText,
  shiftMonthKey,
} from "@/lib/faturamento";
import { formatReaisBrl } from "@/lib/pagamentos";

const API_ENDPOINT = "/api/inteligencia/financeiro/faturamento";
const PERIOD_STORAGE_KEY = "aesir_faturamento_mes_consulta_v1";
const PERIOD_CHANGE_EVENT = "aesir-faturamento-period-change";
const PAGE_SIZE = 20;

const UEN_META_MAP = {
  ALL: {
    icon: Layers,
    activeClass:
      "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shadow-xs",
    badgeActiveClass:
      "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950",
    accentIcon: "text-emerald-600 dark:text-emerald-400",
  },
  NS: {
    icon: FileSearch,
    activeClass:
      "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 shadow-xs",
    badgeActiveClass: "bg-red-600 text-white dark:bg-red-500 dark:text-zinc-950",
    accentIcon: "text-red-600 dark:text-red-400",
  },
  NST: {
    icon: RadioTower,
    activeClass:
      "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300 shadow-xs",
    badgeActiveClass:
      "bg-blue-600 text-white dark:bg-blue-500 dark:text-zinc-950",
    accentIcon: "text-blue-600 dark:text-blue-400",
  },
  NID: {
    icon: ShieldCheck,
    activeClass:
      "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 shadow-xs",
    badgeActiveClass:
      "bg-amber-600 text-white dark:bg-amber-500 dark:text-zinc-950",
    accentIcon: "text-amber-600 dark:text-amber-400",
  },
};

function subscribePeriodStore(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(PERIOD_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(PERIOD_CHANGE_EVENT, callback);
  };
}

function getPeriodSnapshot() {
  try {
    const val = localStorage.getItem(PERIOD_STORAGE_KEY) || "";
    if (val === "all" || /^\d{4}-(0[1-9]|1[0-2])$/.test(val)) return val;
  } catch {
    // Fallback para mês atual
  }
  return getCurrentMonthKeySaoPaulo();
}

function getPeriodServerSnapshot() {
  return "";
}

function SortIcon({ active, direction }) {
  if (!active) {
    return (
      <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-zinc-400 opacity-40 group-hover/th:opacity-100 transition-opacity" />
    );
  }
  return direction === "asc" ? (
    <ArrowUp className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
  ) : (
    <ArrowDown className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
  );
}

export default function InteligenciaFinanceiroFaturamentoPage() {
  const { apiFetch } = useApiAuth();

  const mesAtual = useMemo(() => getCurrentMonthKeySaoPaulo(), []);
  const mesConsulta = useSyncExternalStore(
    subscribePeriodStore,
    getPeriodSnapshot,
    getPeriodServerSnapshot
  );

  const [rows, setRows] = useState([]);
  const [loadedPeriod, setLoadedPeriod] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const lastRefreshTickRef = useRef(0);
  const [podeVerDadosSensiveis, setPodeVerDadosSensiveis] = useState(false);

  const [activeUen, setActiveUen] = useState("ALL");
  const [busca, setBusca] = useState("");
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroServico, setFiltroServico] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [sortConfig, setSortConfig] = useState({ key: null, direction: null });
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const opcoesMes = useMemo(() => {
    const base = gerarOpcoesMes(24);
    if (
      mesConsulta &&
      mesConsulta !== "all" &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(mesConsulta) &&
      !base.some((o) => o.value === mesConsulta)
    ) {
      const idxAll = base.findIndex((o) => o.value === "all");
      const extra = { value: mesConsulta, label: formatMesLabel(mesConsulta) };
      if (idxAll !== -1) base.splice(idxAll, 0, extra);
      else base.push(extra);
    }
    return base;
  }, [mesConsulta]);

  const handleSelectPeriodo = useCallback(
    (novaOpcao) => {
      const nextValue = novaOpcao || mesAtual;
      try {
        localStorage.setItem(PERIOD_STORAGE_KEY, nextValue);
      } catch {
        // Ignora falha de storage
      }
      window.dispatchEvent(new Event(PERIOD_CHANGE_EVENT));
      setCurrentPage(1);
      setSelectedTicketId(null);
    },
    [mesAtual]
  );

  const prevMonthKey =
    mesConsulta && mesConsulta !== "all"
      ? shiftMonthKey(mesConsulta, -1)
      : null;
  const nextMonthKey =
    mesConsulta && mesConsulta !== "all"
      ? shiftMonthKey(mesConsulta, 1)
      : null;
  const canGoNext = Boolean(nextMonthKey && nextMonthKey <= mesAtual);

  useEffect(() => {
    if (!mesConsulta) return;

    let cancelled = false;
    const isManualRefresh = refreshTick !== lastRefreshTickRef.current;
    lastRefreshTickRef.current = refreshTick;

    async function fetchFaturamento() {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await apiFetch(
          `${API_ENDPOINT}?periodo=${encodeURIComponent(mesConsulta)}`,
          { method: "GET", cache: "no-store" }
        );
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok) {
          toast.error("Erro ao carregar faturamento", {
            description:
              data?.error || "Não foi possível consultar o faturamento.",
          });
          setRows([]);
          setLoadedPeriod(mesConsulta);
          return;
        }

        setRows(Array.isArray(data?.rows) ? data.rows : []);
        setLoadedPeriod(mesConsulta);
        if (data?.acoesDisponiveis) {
          setPodeVerDadosSensiveis(
            Boolean(data.acoesDisponiveis.verDetalhesAvancados)
          );
        }
      } catch {
        if (!cancelled) {
          toast.error("Falha de conexão", {
            description: "Não foi possível comunicar com o servidor.",
          });
          setRows([]);
          setLoadedPeriod(mesConsulta);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    fetchFaturamento();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, mesConsulta, refreshTick]);

  const activeRows = useMemo(() => {
    if (!mesConsulta || loadedPeriod !== mesConsulta) return [];
    return rows;
  }, [mesConsulta, loadedPeriod, rows]);

  const matchesBaseFilters = useCallback(
    (row) => {
      if (filtroStatus && row.status !== filtroStatus) return false;
      if (busca.trim()) {
        const termo = normalizeText(busca);
        const haystack = normalizeText(
          [
            row.seqId,
            row.protocolo,
            row.titulo,
            row.cliente,
            row.servico,
            row.uenNome,
            row.uenSigla,
            row.relatorioCodigo,
            row.statusTicketDisplay?.label,
          ].join(" ")
        );
        if (!haystack.includes(termo)) return false;
      }
      return true;
    },
    [filtroStatus, busca]
  );

  // Abas de UEN idênticas ao padrão de Lançamentos
  const uenTabs = useMemo(() => {
    const countsByKey = {};
    const extraMeta = new Map();
    let totalCount = 0;

    for (const row of activeRows) {
      if (!matchesBaseFilters(row)) continue;
      totalCount += 1;
      countsByKey[row.uenKey] = (countsByKey[row.uenKey] || 0) + 1;
      if (
        !UEN_TABS_BASE.some((b) => b.key === row.uenKey) &&
        !extraMeta.has(row.uenKey)
      ) {
        extraMeta.set(row.uenKey, {
          key: row.uenKey,
          label: row.uenNome,
          sigla: row.uenSigla,
        });
      }
    }

    const baseTabs = UEN_TABS_BASE.map((tab) => ({
      key: tab.key,
      label: tab.label,
      sigla: tab.sigla,
      count: countsByKey[tab.key] || 0,
    }));

    const extraTabs = Array.from(extraMeta.values()).map((meta) => ({
      ...meta,
      count: countsByKey[meta.key] || 0,
    }));

    return [
      { key: "ALL", label: "Todas", sigla: "", count: totalCount },
      ...baseTabs,
      ...extraTabs,
    ];
  }, [activeRows, matchesBaseFilters]);

  const rowsPorUen = useMemo(() => {
    if (activeUen === "ALL") return activeRows;
    return activeRows.filter((row) => row.uenKey === activeUen);
  }, [activeRows, activeUen]);

  const handleUenTabChange = (novaUen) => {
    setActiveUen(novaUen);
    const destino =
      novaUen === "ALL"
        ? activeRows
        : activeRows.filter((r) => r.uenKey === novaUen);
    if (filtroCliente && !destino.some((r) => r.cliente === filtroCliente)) {
      setFiltroCliente("");
    }
    if (filtroServico && !destino.some((r) => r.servico === filtroServico)) {
      setFiltroServico("");
    }
    setCurrentPage(1);
  };

  const clientesOptions = useMemo(() => {
    return Array.from(new Set(rowsPorUen.map((r) => r.cliente)))
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((c) => ({ value: c, label: c }));
  }, [rowsPorUen]);

  const servicosOptions = useMemo(() => {
    return Array.from(new Set(rowsPorUen.map((r) => r.servico)))
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((s) => ({ value: s, label: s }));
  }, [rowsPorUen]);

  const rowsFiltradas = useMemo(() => {
    return rowsPorUen.filter((row) => {
      if (filtroCliente && row.cliente !== filtroCliente) return false;
      if (filtroServico && row.servico !== filtroServico) return false;
      return matchesBaseFilters(row);
    });
  }, [rowsPorUen, filtroCliente, filtroServico, matchesBaseFilters]);

  const kpis = useMemo(() => {
    return rowsFiltradas.reduce(
      (acc, r) => {
        acc.quantidade += 1;
        acc.valorPagoTotal += Number(r.valorPagoNum) || 0;
        acc.valorRecebimentoTotal += Number(r.valorRecebimentoNum) || 0;
        acc.totalPagamentos += Number(r.quantidadePagamentos) || 0;
        if (r.status === "PEND. FATURAR") acc.qtdPendFaturar += 1;
        if (r.status === "FINALIZADO") acc.qtdFinalizados += 1;
        return acc;
      },
      {
        quantidade: 0,
        valorPagoTotal: 0,
        valorRecebimentoTotal: 0,
        totalPagamentos: 0,
        qtdPendFaturar: 0,
        qtdFinalizados: 0,
      }
    );
  }, [rowsFiltradas]);

  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return { key: null, direction: null };
    });
  };

  const rowsOrdenadas = useMemo(() => {
    if (!sortConfig.key || !sortConfig.direction) return rowsFiltradas;

    const dir = sortConfig.direction === "asc" ? 1 : -1;
    const key = sortConfig.key;

    return [...rowsFiltradas].sort((a, b) => {
      switch (key) {
        case "dataCompetenciaIso": {
          const tA = a.dataCompetenciaIso
            ? new Date(a.dataCompetenciaIso).getTime()
            : 0;
          const tB = b.dataCompetenciaIso
            ? new Date(b.dataCompetenciaIso).getTime()
            : 0;
          return (tA - tB) * dir;
        }
        case "valorRecebimentoNum":
          return (
            ((Number(a.valorRecebimentoNum) || 0) -
              (Number(b.valorRecebimentoNum) || 0)) *
            dir
          );
        default:
          return (
            String(a[key] || "").localeCompare(String(b[key] || ""), "pt-BR", {
              numeric: true,
              sensitivity: "base",
            }) * dir
          );
      }
    });
  }, [rowsFiltradas, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(rowsOrdenadas.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const currentItems = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return rowsOrdenadas.slice(start, start + PAGE_SIZE);
  }, [rowsOrdenadas, safeCurrentPage]);

  const itemSelecionado = useMemo(() => {
    if (!selectedTicketId) return null;
    return activeRows.find((r) => r.ticketId === selectedTicketId) || null;
  }, [activeRows, selectedTicketId]);

  const handleStatusChange = async (row, novoStatus) => {
    if (!row?.ticketId || updatingStatusId === row.ticketId) return;
    const statusAnterior = row.status;
    setUpdatingStatusId(row.ticketId);

    setRows((prev) =>
      prev.map((item) =>
        item.ticketId === row.ticketId ? { ...item, status: novoStatus } : item
      )
    );

    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketId: row.ticketId,
          statusFaturamento: novoStatus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Não foi possível atualizar o status.");
      }
      toast.success(
        `Status atualizado para ${STATUS_FATURAMENTO_LABELS[novoStatus] || novoStatus}`
      );
    } catch (error) {
      setRows((prev) =>
        prev.map((item) =>
          item.ticketId === row.ticketId
            ? { ...item, status: statusAnterior }
            : item
        )
      );
      toast.error(error?.message || "Não foi possível atualizar o status.");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleClearFilters = () => {
    setBusca("");
    setFiltroCliente("");
    setFiltroServico("");
    setFiltroStatus("");
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    busca.trim() || filtroCliente || filtroServico || filtroStatus
  );
  const isTableLoading = !mesConsulta || loading || loadedPeriod !== mesConsulta;
  const saldoTotal = kpis.valorRecebimentoTotal - kpis.valorPagoTotal;
  const pctPago =
    kpis.valorRecebimentoTotal > 0
      ? Math.min(100, (kpis.valorPagoTotal / kpis.valorRecebimentoTotal) * 100)
      : 0;
  const startRange =
    rowsOrdenadas.length === 0 ? 0 : (safeCurrentPage - 1) * PAGE_SIZE + 1;
  const endRange = Math.min(safeCurrentPage * PAGE_SIZE, rowsOrdenadas.length);

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="faturamento-header"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between border-b border-zinc-200 pb-5 dark:border-zinc-800"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Financeiro — Faturamento
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Acompanhe os valores a receber e pagos de cada mês por solicitação.
            </p>
          </div>
        </div>

        {/* Navegação de Mês (padrão Metas de Sindicâncias) */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            data-tour="faturamento-periodo"
            className="flex items-center gap-1.5"
          >
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={!prevMonthKey || isTableLoading}
              onClick={() => prevMonthKey && handleSelectPeriodo(prevMonthKey)}
              title="Mês anterior"
              className="h-9 w-9"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <div className="w-52">
              <SearchableSelect
                value={mesConsulta}
                onValueChange={handleSelectPeriodo}
                options={opcoesMes}
                placeholder="Selecione o mês..."
                searchPlaceholder="Buscar mês..."
                emptyMessage="Nenhum período encontrado."
                className="h-9 text-xs"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={!canGoNext || isTableLoading}
              onClick={() =>
                canGoNext && nextMonthKey && handleSelectPeriodo(nextMonthKey)
              }
              title="Próximo mês"
              className="h-9 w-9"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {mesConsulta && mesConsulta !== mesAtual && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleSelectPeriodo(mesAtual)}
              className="h-9 border-emerald-500/35 bg-emerald-500/5 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
            >
              Mês atual
            </Button>
          )}

          <Tooltip content="Atualizar dados do mês">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isTableLoading || refreshing}
              onClick={() => setRefreshTick((prev) => prev + 1)}
              className="h-9 gap-1.5"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
              />
              Atualizar
            </Button>
          </Tooltip>
        </div>
      </motion.div>

      {/* Abas por UEN (padrão Lançamentos) */}
      <div
        data-tour="faturamento-uen-tabs"
        className="flex flex-wrap items-center gap-2"
      >
        {uenTabs.map((tab) => {
          const meta = UEN_META_MAP[tab.key] || UEN_META_MAP.ALL;
          const Icon = meta.icon;
          const isActive = activeUen === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleUenTabChange(tab.key)}
              className={cn(
                "inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer",
                isActive
                  ? meta.activeClass
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  isActive ? meta.accentIcon : "text-zinc-400"
                )}
              />
              <span>{tab.label}</span>
              {tab.sigla && tab.sigla !== tab.label && (
                <span className="font-mono text-[11px] opacity-70">
                  {tab.sigla}
                </span>
              )}
              <span
                className={cn(
                  "inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums",
                  isActive
                    ? meta.badgeActiveClass
                    : "bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4 KPIs enxutos */}
      <div
        data-tour="faturamento-kpis"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                A Receber
              </span>
              <p className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatReaisBrl(kpis.valorRecebimentoTotal)}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {kpis.quantidade}
                </strong>{" "}
                {kpis.quantidade === 1 ? "solicitação" : "solicitações"} no recorte
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Receipt className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Total Pago
              </span>
              <p className="text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400 tabular-nums">
                {formatReaisBrl(kpis.valorPagoTotal)}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {kpis.totalPagamentos}
                </strong>{" "}
                {kpis.totalPagamentos === 1
                  ? "pagamento vinculado"
                  : "pagamentos vinculados"}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Wallet className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Saldo
                </span>
                <p
                  className={cn(
                    "text-2xl font-bold tracking-tight tabular-nums",
                    saldoTotal >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  )}
                >
                  {formatReaisBrl(saldoTotal)}
                </p>
              </div>
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                  saldoTotal >= 0
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                )}
              >
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <div>
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${pctPago}%` }}
                />
              </div>
              <span className="mt-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                {pctPago.toFixed(0)}% já pago sobre o valor a receber
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Pend. Faturar
              </span>
              <p className="text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums">
                {kpis.qtdPendFaturar}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Finalizadas:{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {kpis.qtdFinalizados}
                </strong>
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <AlertCircle className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Card Único de Filtros (Chips de Status + 3 campos) */}
      <Card
        data-tour="faturamento-filtros"
        className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
      >
        <CardContent className="p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                <Filter className="h-3.5 w-3.5 text-emerald-500" />
                Status:
              </span>

              <button
                type="button"
                onClick={() => {
                  setFiltroStatus("");
                  setCurrentPage(1);
                }}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer",
                  !filtroStatus
                    ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                )}
              >
                Todos{" "}
                <span className="ml-1 font-mono opacity-75">
                  {rowsPorUen.length}
                </span>
              </button>

              {STATUS_FATURAMENTO_OPTIONS.map((statusKey) => {
                const count = rowsPorUen.filter(
                  (r) => r.status === statusKey
                ).length;
                const isActive = filtroStatus === statusKey;
                return (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => {
                      setFiltroStatus(isActive ? "" : statusKey);
                      setCurrentPage(1);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer",
                      STATUS_FATURAMENTO_STYLES[statusKey],
                      isActive
                        ? "ring-2 ring-zinc-900/20 dark:ring-white/30"
                        : count === 0
                        ? "opacity-45 hover:opacity-80"
                        : "hover:brightness-95 dark:hover:brightness-110"
                    )}
                  >
                    {STATUS_FATURAMENTO_LABELS[statusKey]}{" "}
                    <span className="ml-1 font-mono opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Limpar filtros
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
            <div className="xl:col-span-6 relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <Input
                type="text"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Buscar por protocolo, cliente, serviço ou código..."
                className="h-10 pl-9 pr-8 text-xs"
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => {
                    setBusca("");
                    setCurrentPage(1);
                  }}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="xl:col-span-3">
              <SearchableSelect
                value={filtroCliente}
                onValueChange={(val) => {
                  setFiltroCliente(val || "");
                  setCurrentPage(1);
                }}
                options={clientesOptions}
                icon={Building2}
                placeholder="Todos os clientes"
                searchPlaceholder="Buscar cliente..."
                emptyMessage="Nenhum cliente encontrado."
                clearOptionLabel="Todos os clientes"
                allowClear
                className="h-10 text-xs"
              />
            </div>

            <div className="xl:col-span-3">
              <SearchableSelect
                value={filtroServico}
                onValueChange={(val) => {
                  setFiltroServico(val || "");
                  setCurrentPage(1);
                }}
                options={servicosOptions}
                icon={FileText}
                placeholder="Todos os serviços"
                searchPlaceholder="Buscar serviço..."
                emptyMessage="Nenhum serviço encontrado."
                clearOptionLabel="Todos os serviços"
                allowClear
                className="h-10 text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela Enxuta (campos básicos) */}
      <Card
        data-tour="faturamento-tabela"
        className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 overflow-hidden"
      >
        {isTableLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-zinc-500">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-500" />
            <span className="text-xs font-medium">
              Carregando faturamento de {formatMesLabel(mesConsulta)}...
            </span>
          </div>
        ) : rowsOrdenadas.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 px-4 text-center">
            <Receipt className="h-9 w-9 text-zinc-300 dark:text-zinc-700" />
            <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Nenhuma solicitação encontrada em {formatMesLabel(mesConsulta)}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
              {hasActiveFilters
                ? "Tente limpar ou ajustar os filtros acima."
                : "Quando houver solicitações contabilizadas neste mês, elas aparecerão aqui."}
            </p>
            {hasActiveFilters && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleClearFilters}
                className="mt-2"
              >
                Limpar filtros
              </Button>
            )}
          </div>
        ) : (
          <>
            <Table>
              <TableHeader className="bg-zinc-50/80 dark:bg-zinc-900/60">
                <TableRow className="hover:bg-transparent">
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => handleSort("protocolo")}
                      className="inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer group/th"
                    >
                      <span>Protocolo</span>
                      <SortIcon
                        active={sortConfig.key === "protocolo"}
                        direction={sortConfig.direction}
                      />
                    </button>
                  </TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => handleSort("cliente")}
                      className="inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer group/th"
                    >
                      <span>Cliente</span>
                      <SortIcon
                        active={sortConfig.key === "cliente"}
                        direction={sortConfig.direction}
                      />
                    </button>
                  </TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => handleSort("dataCompetenciaIso")}
                      className="inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer group/th"
                    >
                      <span>Data</span>
                      <SortIcon
                        active={sortConfig.key === "dataCompetenciaIso"}
                        direction={sortConfig.direction}
                      />
                    </button>
                  </TableHead>
                  <TableHead className="w-[175px]">
                    <button
                      type="button"
                      onClick={() => handleSort("status")}
                      className="inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer group/th"
                    >
                      <span>Status</span>
                      <SortIcon
                        active={sortConfig.key === "status"}
                        direction={sortConfig.direction}
                      />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("valorRecebimentoNum")}
                      className="inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer group/th"
                    >
                      <span>Valor</span>
                      <SortIcon
                        active={sortConfig.key === "valorRecebimentoNum"}
                        direction={sortConfig.direction}
                      />
                    </button>
                  </TableHead>
                  <TableHead className="w-10">
                    <span className="sr-only">Detalhes</span>
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {currentItems.map((row) => {
                  const isFim = row.consideracaoFinanceira === "fim";
                  const dataPrincipal = isFim
                    ? row.finalizacaoIso
                      ? row.finalizacaoStr
                      : "Em aberto"
                    : row.recebimentoStr;

                  return (
                    <TableRow
                      key={row.ticketId}
                      onClick={() => setSelectedTicketId(row.ticketId)}
                      className="group cursor-pointer"
                    >
                      {/* 1. Protocolo */}
                      <TableCell className="py-3 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {row.protocolo}
                        </span>
                      </TableCell>

                      {/* 2. Cliente */}
                      <TableCell className="py-3 max-w-[280px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor: row.clienteCor || "#3b82f6",
                            }}
                          />
                          <span
                            className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100"
                            title={row.cliente}
                          >
                            {row.cliente}
                          </span>
                        </div>
                      </TableCell>

                      {/* 3. Data */}
                      <TableCell className="py-3 whitespace-nowrap text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {dataPrincipal}
                      </TableCell>

                      {/* 4. Status */}
                      <TableCell
                        className="py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <FaturamentoStatusSelect
                          value={row.status}
                          disabled={updatingStatusId === row.ticketId}
                          onChange={(nextStatus) =>
                            handleStatusChange(row, nextStatus)
                          }
                        />
                      </TableCell>

                      {/* 5. Valor */}
                      <TableCell className="py-3 text-right whitespace-nowrap text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatReaisBrl(row.valorRecebimentoNum)}
                      </TableCell>

                      {/* 6. Abrir modal */}
                      <TableCell className="py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          aria-label={`Ver detalhes de ${row.protocolo}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTicketId(row.ticketId);
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
                        >
                          <ChevronRight className="h-4 w-4 text-zinc-400 transition-all group-hover:translate-x-0.5 group-hover:text-zinc-700 dark:group-hover:text-zinc-200" />
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {/* Paginação */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 px-4 py-3 text-xs">
              <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                Mostrando{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {startRange}–{endRange}
                </strong>{" "}
                de{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {rowsOrdenadas.length}
                </strong>{" "}
                solicitações
              </span>

              {totalPages > 1 && (
                <div className="flex items-center justify-end gap-2">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Página{" "}
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {safeCurrentPage}
                    </strong>{" "}
                    de{" "}
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {totalPages}
                    </strong>
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safeCurrentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="h-8 px-2.5 text-xs"
                    >
                      <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
                      Anterior
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safeCurrentPage >= totalPages}
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="h-8 px-2.5 text-xs"
                    >
                      Próxima
                      <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </Card>

      {/* Painel Lateral de Detalhes */}
      <FaturamentoDetalheSheet
        item={itemSelecionado}
        onClose={() => setSelectedTicketId(null)}
        onStatusChange={handleStatusChange}
        updatingStatusId={updatingStatusId}
        podeVerDadosSensiveis={podeVerDadosSensiveis}
      />
    </div>
  );
}
