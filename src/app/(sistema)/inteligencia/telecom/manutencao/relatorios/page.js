"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  FileText,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Clock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Activity,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Filter,
  RotateCcw,
  X,
  ArrowDownUp,
  Calendar,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  HeaderFilterPopover,
  CheckboxHeaderFilterContent,
  DualCheckboxHeaderFilterContent,
  TableFilterChip,
} from "@/components/ui/table-header-filter";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/inteligencia/telecom/manutencao/relatorios";
const PAGE_SIZE = 10;
const NAO_INFORMADO_VALUE = "__nao_informado__";

const STATUS_FILTER_OPTIONS = [
  { value: "Pendente", label: "Pendente (Campo)" },
  { value: "campoPreenchido", label: "Campo Preenchido" },
  { value: "Concluido", label: "Concluído" },
];

const SORT_OPTIONS = [
  { value: "criado_desc", label: "Mais recentes" },
  { value: "criado_asc", label: "Mais antigos" },
];

const DATE_PRESETS = [
  { label: "Hoje", days: 0 },
  { label: "7d", days: 6 },
  { label: "30d", days: 29 },
  { label: "60d", days: 59 },
];

function toYmdLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getIsoLocalYmd(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return toYmdLocal(dt);
}

function formatYmdBr(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

function formatDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function getStatusBadge(status) {
  if (status === "Concluido") {
    return {
      label: "Concluído",
      cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      icon: CheckCircle2,
    };
  }
  if (status === "campoPreenchido") {
    return {
      label: "Campo Preenchido",
      cls: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
      icon: ClipboardCheck,
    };
  }
  return {
    label: "Pendente",
    cls: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    icon: Clock,
  };
}

export default function RelatoriosManutencaoListPage() {
  const router = useRouter();
  const { apiFetch } = useApiAuth();

  const [relatorios, setRelatorios] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [sortBy, setSortBy] = useState("criado_desc");
  const [siteFilter, setSiteFilter] = useState([]);
  const [clienteFilter, setClienteFilter] = useState([]);
  const [prestadorFilter, setPrestadorFilter] = useState([]);
  const [servicoFilter, setServicoFilter] = useState([]);
  const [gabineteFilter, setGabineteFilter] = useState([]);
  const [statusFilter, setStatusFilter] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);

  const toggleArrayFilter = useCallback((setter, val) => {
    setter((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
    setCurrentPage(1);
  }, []);

  const clearAllFilters = useCallback(() => {
    setSearchTerm("");
    setDataInicio("");
    setDataFim("");
    setSortBy("criado_desc");
    setSiteFilter([]);
    setClienteFilter([]);
    setPrestadorFilter([]);
    setServicoFilter([]);
    setGabineteFilter([]);
    setStatusFilter([]);
    setCurrentPage(1);
  }, []);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      dataInicio ||
      dataFim ||
      sortBy !== "criado_desc" ||
      siteFilter.length > 0 ||
      clienteFilter.length > 0 ||
      prestadorFilter.length > 0 ||
      servicoFilter.length > 0 ||
      gabineteFilter.length > 0 ||
      statusFilter.length > 0
  );

  const carregarRelatorios = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao carregar relatórios", {
          description: data.error || "Não foi possível consultar os registros.",
        });
        return;
      }
      setRelatorios(data.relatorios || []);
      setDashboard(data.dashboard || null);
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const res = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json();
        if (!isMounted) return;
        if (res.ok) {
          setRelatorios(data.relatorios || []);
          setDashboard(data.dashboard || null);
        } else {
          toast.error("Erro ao carregar relatórios");
        }
      } catch {
        if (isMounted) toast.error("Falha de conexão");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  const siteOptions = useMemo(() => {
    const map = new Map();
    for (const r of relatorios) {
      const db = r.dadosBasicos || {};
      const nome = (db.siteNome || "").trim();
      const val = nome || NAO_INFORMADO_VALUE;
      const msan = (db.codigoMsan || "").trim();
      const prev = map.get(val);
      if (prev) {
        prev.count += 1;
        if (!prev.description && msan) prev.description = msan;
      } else {
        map.set(val, {
          value: val,
          label: nome || "Não informado",
          description: msan || undefined,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [relatorios]);

  const clienteOptions = useMemo(() => {
    const map = new Map();
    for (const r of relatorios) {
      const nome = (r.clienteNome || "").trim();
      const val = nome || NAO_INFORMADO_VALUE;
      const prev = map.get(val);
      if (prev) prev.count += 1;
      else map.set(val, { value: val, label: nome || "Não informado", count: 1 });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [relatorios]);

  const prestadorOptions = useMemo(() => {
    const map = new Map();
    for (const r of relatorios) {
      const nome = (r.dadosBasicos?.prestadorNome || "").trim();
      const val = nome || NAO_INFORMADO_VALUE;
      const prev = map.get(val);
      if (prev) prev.count += 1;
      else map.set(val, { value: val, label: nome || "Não informado", count: 1 });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [relatorios]);

  const servicoOptions = useMemo(() => {
    const map = new Map();
    for (const r of relatorios) {
      const nome = (r.dadosBasicos?.tipoServico || "").trim();
      const val = nome || NAO_INFORMADO_VALUE;
      const prev = map.get(val);
      if (prev) prev.count += 1;
      else map.set(val, { value: val, label: nome || "Não informado", count: 1 });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [relatorios]);

  const gabineteOptions = useMemo(() => {
    const map = new Map();
    for (const r of relatorios) {
      const nome = (r.dadosBasicos?.tipoGabinete || "").trim();
      const val = nome || NAO_INFORMADO_VALUE;
      const prev = map.get(val);
      if (prev) prev.count += 1;
      else map.set(val, { value: val, label: nome || "Não informado", count: 1 });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [relatorios]);

  const statusOptions = useMemo(() => {
    const counts = {};
    for (const r of relatorios) {
      const key = r.status || "Pendente";
      counts[key] = (counts[key] || 0) + 1;
    }
    return STATUS_FILTER_OPTIONS.map((opt) => ({
      ...opt,
      count: counts[opt.value] || 0,
    }));
  }, [relatorios]);

  const filtrados = useMemo(() => {
    const termo = searchTerm.toLocaleLowerCase("pt-BR").trim();
    const siteSet = new Set(siteFilter);
    const clienteSet = new Set(clienteFilter);
    const prestadorSet = new Set(prestadorFilter);
    const servicoSet = new Set(servicoFilter);
    const gabineteSet = new Set(gabineteFilter);
    const statusSet = new Set(statusFilter);

    const list = relatorios.filter((r) => {
      const db = r.dadosBasicos || {};
      const statusKey = r.status || "Pendente";

      if (statusSet.size > 0 && !statusSet.has(statusKey)) return false;

      if (dataInicio || dataFim) {
        const ymd = getIsoLocalYmd(r.criadoEm);
        if (!ymd) return false;
        if (dataInicio && ymd < dataInicio) return false;
        if (dataFim && ymd > dataFim) return false;
      }

      if (siteSet.size > 0) {
        const val = (db.siteNome || "").trim() || NAO_INFORMADO_VALUE;
        if (!siteSet.has(val)) return false;
      }

      if (clienteSet.size > 0) {
        const val = (r.clienteNome || "").trim() || NAO_INFORMADO_VALUE;
        if (!clienteSet.has(val)) return false;
      }

      if (prestadorSet.size > 0) {
        const val = (db.prestadorNome || "").trim() || NAO_INFORMADO_VALUE;
        if (!prestadorSet.has(val)) return false;
      }

      if (servicoSet.size > 0) {
        const val = (db.tipoServico || "").trim() || NAO_INFORMADO_VALUE;
        if (!servicoSet.has(val)) return false;
      }

      if (gabineteSet.size > 0) {
        const val = (db.tipoGabinete || "").trim() || NAO_INFORMADO_VALUE;
        if (!gabineteSet.has(val)) return false;
      }

      if (!termo) return true;
      const statusLabel = getStatusBadge(statusKey).label;
      const haystack = [
        r.clienteNome,
        db.siteNome,
        db.codigoMsan,
        db.prestadorNome,
        db.tipoServico,
        db.tipoGabinete,
        db.caUtilizado,
        statusLabel,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("pt-BR");

      return haystack.includes(termo);
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      const tA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const tB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return sortBy === "criado_asc" ? tA - tB : tB - tA;
    });
    return sorted;
  }, [
    relatorios,
    searchTerm,
    dataInicio,
    dataFim,
    sortBy,
    siteFilter,
    clienteFilter,
    prestadorFilter,
    servicoFilter,
    gabineteFilter,
    statusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginados = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtrados.slice(start, start + PAGE_SIZE);
  }, [filtrados, safePage]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-manutencao-relatorios-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            <span>Inteligência</span>
            <span>&bull;</span>
            <span>Telecom</span>
            <span>&bull;</span>
            <span>Manutenção</span>
            <span>&bull;</span>
            <span>Relatórios</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <FileText className="h-5 w-5" />
            </span>
            Relatórios de Manutenção
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Abertura de relatórios para técnicos de campo, conferência de fotos
            e finalização interna.
          </p>
        </div>

        <div
          data-tour="telecom-manutencao-relatorios-actions"
          className="flex items-center gap-2.5"
        >
          <Button
            type="button"
            variant="outline"
            onClick={carregarRelatorios}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>

          <Link href="/inteligencia/telecom/manutencao/configuracao">
            <Button type="button" variant="outline">
              <SlidersHorizontal className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Configurar Formulário
            </Button>
          </Link>

          <Link href="/inteligencia/telecom/manutencao/relatorios/novo">
            <Button
              type="button"
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Novo Relatório
            </Button>
          </Link>
        </div>
      </motion.div>

      {/* Dashboard Sites x Relatórios (Janela de 60 dias) */}
      {dashboard && (
        <motion.div
          data-tour="telecom-manutencao-relatorios-dashboard"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.04 }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-zinc-500">
                      Média de Saúde (60 dias)
                    </p>
                    <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                      {dashboard.mediaSaude}%
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Activity className="h-5 w-5" />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${dashboard.mediaSaude}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    {dashboard.sitesEmDia} de {dashboard.totalSites} sites com
                    relatório em até 60d ({dashboard.coberturaPercentual}%)
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-500">
                    Sites Saudáveis (&gt; 15d)
                  </p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {dashboard.saudaveis}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Dentro da janela ideal
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-amber-500/30 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Alerta Amarelo (7 a 15d)
                  </p>
                  <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                    {dashboard.alertaAmarelo}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Próximos do vencimento
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-red-500/30 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    Alerta Vermelho (&lt; 7d / Venc.)
                  </p>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                    {dashboard.alertaVermelho + dashboard.vencidosOuSem}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {dashboard.alertaVermelho} vencendo &bull;{" "}
                    {dashboard.vencidosOuSem} vencidos/sem rel.
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          {Array.isArray(dashboard.sitesAtencao) &&
            dashboard.sitesAtencao.length > 0 && (
              <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold">
                      Sites Próximos do Vencimento ou Críticos
                    </h2>
                    <p className="text-[11px] text-zinc-500">
                      Amarelo: 7 a 15 dias restantes &bull; Vermelho: menos de 7
                      dias ou sem relatório nos últimos 60 dias.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-zinc-500">
                    {dashboard.sitesAtencao.length}{" "}
                    {dashboard.sitesAtencao.length === 1 ? "site" : "sites"}
                  </span>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-60 overflow-y-auto pr-1">
                    {dashboard.sitesAtencao.map((s) => {
                      const isAmarelo = s.nivel === "amarelo";
                      return (
                        <div
                          key={s.siteId}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs",
                            isAmarelo
                              ? "border-amber-500/30 bg-amber-500/5"
                              : "border-red-500/30 bg-red-500/5"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate text-zinc-950 dark:text-zinc-50">
                              {s.siteNome}
                            </p>
                            <p className="text-[11px] text-zinc-500 font-mono truncate">
                              {s.msan || "Sem MSAN"}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold",
                              isAmarelo
                                ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300"
                            )}
                          >
                            {s.diasRestantes < 0
                              ? "Vencido"
                              : `${s.diasRestantes}d`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
        </motion.div>
      )}

      <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm overflow-hidden">
        {/* Barra compacta: Contador, Dica, Busca Rápida e Chips de Filtros Ativos */}
        <div
          data-tour="telecom-manutencao-relatorios-filters"
          className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 space-y-2.5"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                Exibindo{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {filtrados.length}
                </strong>
                {hasActiveFilters ? (
                  <>
                    {" "}
                    de{" "}
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {relatorios.length}
                    </strong>
                  </>
                ) : null}{" "}
                relatório(s)
              </span>
              <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                <Filter className="h-3 w-3" />
                Clique nos cabeçalhos da tabela para filtrar
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Busca rápida..."
                  className="h-8 pl-8 pr-7 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-blue-500"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      setCurrentPage(1);
                    }}
                    aria-label="Limpar busca rápida"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearAllFilters}
                  className="h-8 px-2.5 text-xs text-blue-600 hover:bg-blue-500/10 dark:text-blue-400 shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  Limpar
                </Button>
              )}
            </div>
          </div>

          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80 text-[11px]">
              <span className="text-zinc-500 dark:text-zinc-400 mr-1">
                Filtros ativos ({filtrados.length} de {relatorios.length}):
              </span>

              {(dataInicio || dataFim) && (
                <TableFilterChip
                  accent="blue"
                  onRemove={() => {
                    setDataInicio("");
                    setDataFim("");
                    setCurrentPage(1);
                  }}
                >
                  <span>
                    Período:{" "}
                    {dataInicio && dataFim
                      ? dataInicio === dataFim
                        ? formatYmdBr(dataInicio)
                        : `${formatYmdBr(dataInicio)} → ${formatYmdBr(dataFim)}`
                      : dataInicio
                      ? `A partir de ${formatYmdBr(dataInicio)}`
                      : `Até ${formatYmdBr(dataFim)}`}
                  </span>
                </TableFilterChip>
              )}

              {siteFilter.map((val) => (
                <TableFilterChip
                  key={`chip-site-${val}`}
                  accent="blue"
                  onRemove={() => toggleArrayFilter(setSiteFilter, val)}
                >
                  <span>
                    Site: {val === NAO_INFORMADO_VALUE ? "Não informado" : val}
                  </span>
                </TableFilterChip>
              ))}

              {clienteFilter.map((val) => (
                <TableFilterChip
                  key={`chip-cli-${val}`}
                  accent="blue"
                  onRemove={() => toggleArrayFilter(setClienteFilter, val)}
                >
                  <span>
                    Cliente:{" "}
                    {val === NAO_INFORMADO_VALUE ? "Não informado" : val}
                  </span>
                </TableFilterChip>
              ))}

              {prestadorFilter.map((val) => (
                <TableFilterChip
                  key={`chip-prest-${val}`}
                  accent="blue"
                  onRemove={() => toggleArrayFilter(setPrestadorFilter, val)}
                >
                  <span>
                    Prestador:{" "}
                    {val === NAO_INFORMADO_VALUE ? "Não informado" : val}
                  </span>
                </TableFilterChip>
              ))}

              {servicoFilter.map((val) => (
                <TableFilterChip
                  key={`chip-srv-${val}`}
                  accent="blue"
                  onRemove={() => toggleArrayFilter(setServicoFilter, val)}
                >
                  <span>
                    Serviço:{" "}
                    {val === NAO_INFORMADO_VALUE ? "Não informado" : val}
                  </span>
                </TableFilterChip>
              ))}

              {gabineteFilter.map((val) => (
                <TableFilterChip
                  key={`chip-gab-${val}`}
                  accent="blue"
                  onRemove={() => toggleArrayFilter(setGabineteFilter, val)}
                >
                  <span>
                    Gabinete:{" "}
                    {val === NAO_INFORMADO_VALUE ? "Não informado" : val}
                  </span>
                </TableFilterChip>
              ))}

              {statusFilter.map((val) => {
                const label =
                  STATUS_FILTER_OPTIONS.find((o) => o.value === val)?.label ||
                  val;
                return (
                  <TableFilterChip
                    key={`chip-st-${val}`}
                    accent="blue"
                    onRemove={() => toggleArrayFilter(setStatusFilter, val)}
                  >
                    <span>Status: {label}</span>
                  </TableFilterChip>
                );
              })}

              {sortBy !== "criado_desc" && (
                <TableFilterChip
                  variant="neutral"
                  onRemove={() => {
                    setSortBy("criado_desc");
                    setCurrentPage(1);
                  }}
                >
                  <ArrowDownUp className="h-3 w-3" />
                  <span>
                    {SORT_OPTIONS.find((o) => o.value === sortBy)?.label}
                  </span>
                </TableFilterChip>
              )}
            </div>
          )}
        </div>

        <div
          data-tour="telecom-manutencao-relatorios-table"
          className="overflow-x-auto"
        >
          <Table>
            <TableHeader className="bg-zinc-50/80 dark:bg-zinc-950/60">
              <TableRow className="border-zinc-200 dark:border-zinc-800">
                <TableHead>
                  <HeaderFilterPopover
                    accent="blue"
                    label="Criado em"
                    active={Boolean(
                      dataInicio || dataFim || sortBy !== "criado_desc"
                    )}
                    activeCount={dataInicio || dataFim ? 1 : 0}
                    widthClass="w-80"
                    popoverWidth={320}
                  >
                    {({ close }) => (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            Período e Ordenação
                          </span>
                          {(dataInicio || dataFim || sortBy !== "criado_desc") && (
                            <button
                              type="button"
                              onClick={() => {
                                setDataInicio("");
                                setDataFim("");
                                setSortBy("criado_desc");
                                setCurrentPage(1);
                              }}
                              className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                            >
                              Limpar
                            </button>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                            Atalhos
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {DATE_PRESETS.map((preset) => {
                              const end = new Date();
                              const start = new Date();
                              start.setDate(end.getDate() - preset.days);
                              const startYmd = toYmdLocal(start);
                              const endYmd = toYmdLocal(end);
                              const active =
                                dataInicio === startYmd && dataFim === endYmd;
                              return (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() => {
                                    setDataInicio(startYmd);
                                    setDataFim(endYmd);
                                    setCurrentPage(1);
                                  }}
                                  className={cn(
                                    "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border",
                                    active
                                      ? "bg-blue-600 text-white border-blue-600"
                                      : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                                  )}
                                >
                                  {preset.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                              De
                            </span>
                            <input
                              type="date"
                              value={dataInicio}
                              onChange={(e) => {
                                setDataInicio(e.target.value);
                                setCurrentPage(1);
                              }}
                              className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                              Até
                            </span>
                            <input
                              type="date"
                              value={dataFim}
                              onChange={(e) => {
                                setDataFim(e.target.value);
                                setCurrentPage(1);
                              }}
                              className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                            Ordenação
                          </span>
                          {SORT_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setSortBy(opt.value);
                                setCurrentPage(1);
                              }}
                              className={cn(
                                "flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors cursor-pointer",
                                sortBy === opt.value
                                  ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold"
                                  : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                              )}
                            >
                              <span className="flex items-center gap-1.5">
                                <ArrowDownUp className="h-3 w-3" />
                                {opt.label}
                              </span>
                              {sortBy === opt.value && (
                                <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                              )}
                            </button>
                          ))}
                        </div>

                        <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 flex justify-end">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={close}
                            className="h-7 px-2.5 text-xs"
                          >
                            Fechar
                          </Button>
                        </div>
                      </div>
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="blue"
                    label="Site / MSAN"
                    active={siteFilter.length > 0 || clienteFilter.length > 0}
                    activeCount={siteFilter.length + clienteFilter.length}
                    widthClass="w-[540px]"
                    popoverWidth={540}
                  >
                    {({ close }) => (
                      <DualCheckboxHeaderFilterContent
                        accent="blue"
                        left={{
                          title: "Site / MSAN",
                          options: siteOptions,
                          selectedValues: siteFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setSiteFilter, val),
                          onClear: () => {
                            setSiteFilter([]);
                            setCurrentPage(1);
                          },
                          searchable: true,
                          searchPlaceholder: "Buscar site ou MSAN...",
                        }}
                        right={{
                          title: "Cliente",
                          options: clienteOptions,
                          selectedValues: clienteFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setClienteFilter, val),
                          onClear: () => {
                            setClienteFilter([]);
                            setCurrentPage(1);
                          },
                          searchable: true,
                          searchPlaceholder: "Buscar cliente...",
                        }}
                        onClearAll={() => {
                          setSiteFilter([]);
                          setClienteFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="blue"
                    label="Prestador"
                    active={prestadorFilter.length > 0}
                    activeCount={prestadorFilter.length}
                    widthClass="w-80"
                    popoverWidth={320}
                  >
                    {({ close }) => (
                      <CheckboxHeaderFilterContent
                        accent="blue"
                        title="Filtrar por Prestador"
                        options={prestadorOptions}
                        selectedValues={prestadorFilter}
                        onToggleValue={(val) =>
                          toggleArrayFilter(setPrestadorFilter, val)
                        }
                        onClear={() => {
                          setPrestadorFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                        searchable
                        searchPlaceholder="Buscar prestador..."
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="blue"
                    label="Serviço / Gabinete"
                    active={
                      servicoFilter.length > 0 || gabineteFilter.length > 0
                    }
                    activeCount={servicoFilter.length + gabineteFilter.length}
                    widthClass="w-[540px]"
                    popoverWidth={540}
                  >
                    {({ close }) => (
                      <DualCheckboxHeaderFilterContent
                        accent="blue"
                        left={{
                          title: "Tipo de Serviço",
                          options: servicoOptions,
                          selectedValues: servicoFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setServicoFilter, val),
                          onClear: () => {
                            setServicoFilter([]);
                            setCurrentPage(1);
                          },
                          searchable: true,
                          searchPlaceholder: "Buscar serviço...",
                        }}
                        right={{
                          title: "Tipo de Gabinete",
                          options: gabineteOptions,
                          selectedValues: gabineteFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setGabineteFilter, val),
                          onClear: () => {
                            setGabineteFilter([]);
                            setCurrentPage(1);
                          },
                          searchable: true,
                          searchPlaceholder: "Buscar gabinete...",
                        }}
                        onClearAll={() => {
                          setServicoFilter([]);
                          setGabineteFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead className="text-center">
                  <HeaderFilterPopover
                    accent="blue"
                    align="center"
                    label="Status"
                    active={statusFilter.length > 0}
                    activeCount={statusFilter.length}
                  >
                    {({ close }) => (
                      <CheckboxHeaderFilterContent
                        accent="blue"
                        title="Filtrar por Status"
                        options={statusOptions}
                        selectedValues={statusFilter}
                        onToggleValue={(val) =>
                          toggleArrayFilter(setStatusFilter, val)
                        }
                        onClear={() => {
                          setStatusFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead className="text-right">Abrir</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center">
                    <div className="flex flex-col items-center justify-center gap-3 text-zinc-500">
                      <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                      <span className="text-xs">Carregando relatórios...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filtrados.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-zinc-500 max-w-sm mx-auto">
                      <FileText className="h-8 w-8 text-blue-500/70" />
                      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        Nenhum relatório encontrado
                      </p>
                      <p className="text-xs">
                        {relatorios.length === 0
                          ? 'Clique em "Novo Relatório" para criar uma solicitação de preenchimento em campo.'
                          : "Ajuste os filtros nos cabeçalhos ou a busca rápida."}
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                paginados.map((r) => {
                  const db = r.dadosBasicos || {};
                  const badge = getStatusBadge(r.status);
                  const BadgeIcon = badge.icon;
                  return (
                    <TableRow
                      key={r.id}
                      onClick={() =>
                        router.push(
                          `/inteligencia/telecom/manutencao/relatorios/${r.id}`
                        )
                      }
                      className="cursor-pointer hover:bg-blue-50/50 dark:hover:bg-blue-950/20"
                    >
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDataHora(r.criadoEm)}
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-semibold text-zinc-950 dark:text-zinc-50">
                          {db.siteNome || "—"}
                        </p>
                        <p className="font-mono text-blue-600 dark:text-blue-400">
                          {db.codigoMsan || "—"}
                        </p>
                        {r.clienteNome && (
                          <p className="text-[11px] text-zinc-500">
                            {r.clienteNome}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {db.prestadorNome || "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">
                          {db.tipoServico || "—"}
                        </p>
                        <p className="text-zinc-500">
                          {db.tipoGabinete || "—"}
                        </p>
                      </TableCell>
                      <TableCell className="text-center">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            badge.cls
                          )}
                        >
                          <BadgeIcon className="h-3 w-3" />
                          {badge.label}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-blue-600 dark:text-blue-400"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <CardContent className="px-4 py-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
          {!loading && filtrados.length > 0 ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                Mostrando{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {(safePage - 1) * PAGE_SIZE + 1}
                </strong>
                –
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {Math.min(safePage * PAGE_SIZE, filtrados.length)}
                </strong>{" "}
                de{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {filtrados.length}
                </strong>{" "}
                registro(s)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-8 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Anterior
                </Button>
                <span className="px-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Página{" "}
                  <strong className="text-blue-600 dark:text-blue-400">
                    {safePage}
                  </strong>{" "}
                  de <strong>{totalPages}</strong>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="h-8 text-xs"
                >
                  Próxima
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              {loading ? "Carregando..." : "0 registro(s) exibido(s)"}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
