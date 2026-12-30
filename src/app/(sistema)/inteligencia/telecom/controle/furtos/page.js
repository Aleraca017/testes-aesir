"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ShieldAlert,
  ShieldCheck,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  Calendar,
  Clock,
  MapPin,
  Coins,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
  User,
  Package,
  BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/inteligencia/telecom/controle/furtos";
const PAGE_SIZE = 10;

const TIPOS_OCORRENCIA = [
  "Furto",
  "Furto de Fio/Cabos",
  "Vandalismo",
  "Recuperação de equipamentos",
];

const PERIODOS_OPCOES = ["Manhã", "Tarde", "Noite", "Madrugada"];

const STATUS_TABS = [
  { id: "todos", label: "Todos" },
  { id: "saving", label: "Saving (Evitados)" },
  { id: "furto", label: "Furtos (Ocorridos)" },
];

function formatCentavosBrl(centavos) {
  const num = Number(centavos) || 0;
  return (num / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDataBr(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("pt-BR");
  } catch {
    return "—";
  }
}

function isoToDateInput(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

function resolvePeriodoClient(horario) {
  if (!horario || typeof horario !== "string") return "";
  const match = horario.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return "";
  const hora = Number.parseInt(match[1], 10);
  if (!Number.isFinite(hora) || hora < 0 || hora > 23) return "";
  if (hora >= 6 && hora < 12) return "Manhã";
  if (hora >= 12 && hora < 18) return "Tarde";
  if (hora >= 18 && hora <= 23) return "Noite";
  return "Madrugada";
}

function getLast12MonthsBuckets() {
  const now = new Date();
  const buckets = [];
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d
      .toLocaleDateString("pt-BR", { month: "short" })
      .replace(".", "")
      .toUpperCase();
    const fullLabel = d.toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
    });
    buckets.push({
      key,
      label: `${label}/${String(d.getFullYear()).slice(-2)}`,
      fullLabel,
      savingQtd: 0,
      savingValor: 0,
      furtoQtd: 0,
      furtoValor: 0,
    });
  }
  return buckets;
}

export default function ControleFurtosPage() {
  const { apiFetch } = useApiAuth();

  const [registros, setRegistros] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);

  const podeRegistrar = Boolean(minhasPermissoes?.registrar_oc_telecom);
  const podeEditarExcluir = Boolean(minhasPermissoes?.editar_oc_telecom);

  // Sites carregados sob demanda para o formulário
  const [sitesAux, setSitesAux] = useState([]);
  const [loadingSites, setLoadingSites] = useState(false);

  // Filtros
  const [statusTab, setStatusTab] = useState("todos");
  const [searchQuery, setSearchQuery] = useState("");
  const [ufFilter, setUfFilter] = useState("");
  const [tipoFilter, setTipoFilter] = useState("");
  const [periodoFilter, setPeriodoFilter] = useState("");
  const [showFilters, setShowFilters] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);

  // Hover no gráfico
  const [hoveredMonthKey, setHoveredMonthKey] = useState(null);

  // Sheet de Criação / Edição
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create");
  const [editingRegistro, setEditingRegistro] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  // Campos do Formulário
  const [siteId, setSiteId] = useState("");
  const [evitado, setEvitado] = useState(true);
  const [tipo, setTipo] = useState("Furto");
  const [dataOcorrencia, setDataOcorrencia] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [horario, setHorario] = useState("12:00");
  const [quantidade, setQuantidade] = useState("1");

  const carregarRegistros = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingList(true);
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) {
          toast.error("Erro ao carregar registros", {
            description:
              data.error || "Não foi possível consultar furtos e saving.",
          });
          return;
        }
        setRegistros(data.registros || []);
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível consultar os registros.",
        });
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!isMounted) return;
        if (!response.ok) {
          toast.error("Erro ao carregar registros", {
            description:
              data.error || "Não foi possível consultar furtos e saving.",
          });
          setLoadingList(false);
          return;
        }
        setRegistros(data.registros || []);
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar os registros.",
          });
        }
      } finally {
        if (isMounted) setLoadingList(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  const carregarSitesSobDemanda = useCallback(async () => {
    if (sitesAux.length > 0) return;
    setLoadingSites(true);
    try {
      const response = await apiFetch(`${API_ENDPOINT}?scope=sites`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();
      if (response.ok && Array.isArray(data.sites)) {
        setSitesAux(data.sites);
      }
    } catch {
      toast.error("Erro ao carregar sites", {
        description: "Não foi possível buscar os sites Odeen.",
      });
    } finally {
      setLoadingSites(false);
    }
  }, [apiFetch, sitesAux.length]);

  const selectedSite = useMemo(
    () => sitesAux.find((s) => s.id === siteId) || null,
    [sitesAux, siteId]
  );

  const siteSelectOptions = useMemo(
    () =>
      sitesAux.map((s) => ({
        value: s.id,
        label: s.nome,
        description: [s.uf, s.enderecoExtenso].filter(Boolean).join(" • "),
      })),
    [sitesAux]
  );

  const periodoPreview = useMemo(
    () => resolvePeriodoClient(horario),
    [horario]
  );

  const quantidadeEfetiva = useMemo(() => {
    if (evitado) {
      return selectedSite ? selectedSite.qtdEquipamentosProtegidos : 0;
    }
    const parsed = Number.parseInt(quantidade, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [evitado, selectedSite, quantidade]);

  const valorCalculadoPreview = useMemo(() => {
    if (!selectedSite) return 0;
    return quantidadeEfetiva * (selectedSite.valorEquipamentos || 0);
  }, [selectedSite, quantidadeEfetiva]);

  const handleOpenCreateSheet = () => {
    if (!podeRegistrar) {
      toast.error("Acesso negado", {
        description:
          "Você precisa da permissão registrar_oc_telecom para registrar ocorrências.",
      });
      return;
    }
    setSheetMode("create");
    setEditingRegistro(null);
    setSiteId("");
    setEvitado(true);
    setTipo("Furto");
    setDataOcorrencia(new Date().toISOString().slice(0, 10));
    setHorario("12:00");
    setQuantidade("1");
    setSheetOpen(true);
    carregarSitesSobDemanda();
  };

  const handleOpenEditSheet = (reg) => {
    if (!podeEditarExcluir) {
      toast.error("Acesso negado", {
        description:
          "Você precisa da permissão editar_oc_telecom para editar ocorrências.",
      });
      return;
    }
    setSheetMode("edit");
    setEditingRegistro(reg);
    setSiteId(reg.siteId || "");
    setEvitado(Boolean(reg.evitado));
    setTipo(reg.tipo || "Furto");
    setDataOcorrencia(
      isoToDateInput(reg.dataOcorrencia) ||
        new Date().toISOString().slice(0, 10)
    );
    setHorario(reg.horario || "12:00");
    setQuantidade(reg.quantidade || "1");
    setSheetOpen(true);
    carregarSitesSobDemanda();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!siteId) {
      toast.error("Site obrigatório", {
        description: "Selecione o site relacionado à ocorrência.",
      });
      return;
    }
    if (!dataOcorrencia) {
      toast.error("Data obrigatória", {
        description: "Informe a data da ocorrência.",
      });
      return;
    }
    if (!periodoPreview) {
      toast.error("Horário inválido", {
        description: "Informe um horário válido no formato HH:MM.",
      });
      return;
    }
    if (!evitado && quantidadeEfetiva <= 0) {
      toast.error("Quantidade inválida", {
        description: "Informe a quantidade de equipamentos furtados.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(sheetMode === "edit" && editingRegistro?.id
          ? { id: editingRegistro.id }
          : {}),
        siteId,
        evitado,
        tipo,
        dataOcorrencia,
        horario,
        quantidade: String(quantidadeEfetiva),
      };

      const method = sheetMode === "edit" ? "PATCH" : "POST";
      const response = await apiFetch(API_ENDPOINT, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao salvar registro", {
          description: data.error || "Não foi possível salvar a ocorrência.",
        });
        return;
      }

      toast.success(
        sheetMode === "edit"
          ? "Registro atualizado"
          : "Ocorrência registrada com sucesso"
      );
      setSheetOpen(false);
      await carregarRegistros({ silent: true });
    } catch {
      toast.error("Erro de conexão", {
        description: "Falha ao se comunicar com o servidor.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reg) => {
    if (!podeEditarExcluir) {
      toast.error("Acesso negado", {
        description:
          "Você precisa da permissão editar_oc_telecom para excluir ocorrências.",
      });
      return;
    }
    if (
      !window.confirm(
        `Deseja excluir o registro do site "${reg.siteNome}" (${formatDataBr(
          reg.dataOcorrencia
        )})?`
      )
    ) {
      return;
    }

    setDeletingId(reg.id);
    try {
      const response = await apiFetch(
        `${API_ENDPOINT}?id=${encodeURIComponent(reg.id)}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        toast.error("Erro ao excluir registro", {
          description: data.error || "Não foi possível excluir.",
        });
        return;
      }
      toast.success("Registro excluído");
      setRegistros((prev) => prev.filter((item) => item.id !== reg.id));
    } catch {
      toast.error("Erro de conexão");
    } finally {
      setDeletingId(null);
    }
  };

  // KPIs e Evolução dos últimos 12 meses
  const { kpis, chartData, maxChartCount } = useMemo(() => {
    let savingQtd = 0;
    let savingValor = 0;
    let furtoQtd = 0;
    let furtoValor = 0;

    const buckets = getLast12MonthsBuckets();
    const bucketMap = new Map(buckets.map((b) => [b.key, b]));

    for (const r of registros) {
      if (r.evitado) {
        savingQtd += 1;
        savingValor += r.valor || 0;
      } else {
        furtoQtd += 1;
        furtoValor += r.valor || 0;
      }

      if (r.dataOcorrencia) {
        const d = new Date(r.dataOcorrencia);
        if (!Number.isNaN(d.getTime())) {
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
            2,
            "0"
          )}`;
          const bucket = bucketMap.get(key);
          if (bucket) {
            if (r.evitado) {
              bucket.savingQtd += 1;
              bucket.savingValor += r.valor || 0;
            } else {
              bucket.furtoQtd += 1;
              bucket.furtoValor += r.valor || 0;
            }
          }
        }
      }
    }

    const total = registros.length;
    const taxaSaving =
      total > 0 ? Math.round((savingQtd / total) * 100) : 0;

    let maxCount = 1;
    for (const b of buckets) {
      if (b.savingQtd > maxCount) maxCount = b.savingQtd;
      if (b.furtoQtd > maxCount) maxCount = b.furtoQtd;
    }

    return {
      kpis: {
        total,
        savingQtd,
        savingValor,
        furtoQtd,
        furtoValor,
        taxaSaving,
      },
      chartData: buckets,
      maxChartCount: maxCount,
    };
  }, [registros]);

  // Opções de filtros
  const ufOptions = useMemo(() => {
    const set = new Set();
    for (const r of registros) {
      if (r.UF) set.add(r.UF);
    }
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((v) => ({ value: v, label: v }));
  }, [registros]);

  const registrosFiltrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    return registros.filter((r) => {
      if (statusTab === "saving" && !r.evitado) return false;
      if (statusTab === "furto" && r.evitado) return false;
      if (ufFilter && r.UF !== ufFilter) return false;
      if (tipoFilter && r.tipo !== tipoFilter) return false;
      if (periodoFilter && r.periodo !== periodoFilter) return false;

      if (!termo) return true;
      return (
        r.siteNome?.toLowerCase().includes(termo) ||
        r.siteEndereco?.toLowerCase().includes(termo) ||
        r.registradoPor?.toLowerCase().includes(termo) ||
        r.tipo?.toLowerCase().includes(termo) ||
        r.UF?.toLowerCase().includes(termo)
      );
    });
  }, [
    registros,
    statusTab,
    searchQuery,
    ufFilter,
    tipoFilter,
    periodoFilter,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(registrosFiltrados.length / PAGE_SIZE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const registrosPaginados = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return registrosFiltrados.slice(start, start + PAGE_SIZE);
  }, [registrosFiltrados, safeCurrentPage]);

  const hasActiveFilters = Boolean(
    statusTab !== "todos" ||
      searchQuery ||
      ufFilter ||
      tipoFilter ||
      periodoFilter
  );

  const clearFilters = () => {
    setStatusTab("todos");
    setSearchQuery("");
    setUfFilter("");
    setTipoFilter("");
    setPeriodoFilter("");
    setCurrentPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-furtos-header"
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
            <span>Controle</span>
            <span>&bull;</span>
            <span>Furtos &amp; Saving</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <ShieldAlert className="h-5 w-5" />
            </span>
            Controle de Furtos &amp; Saving
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Registro, cálculo automático de valores protegidos/subtraídos e
            histórico de evolução dos últimos 12 meses.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => carregarRegistros()}
            disabled={loadingList}
          >
            <RefreshCw
              className={cn("h-4 w-4", loadingList && "animate-spin")}
            />
            Atualizar
          </Button>

          <Button
            type="button"
            data-tour="telecom-furtos-new"
            disabled={!podeRegistrar}
            onClick={handleOpenCreateSheet}
            title={
              !podeRegistrar
                ? "Requer permissão registrar_oc_telecom"
                : "Registrar nova ocorrência"
            }
            className={cn(
              "bg-blue-600 text-white dark:text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500",
              !podeRegistrar &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Novo Registro
          </Button>
        </div>
      </motion.div>

      {/* Cards de KPIs */}
      <motion.div
        data-tour="telecom-furtos-kpis"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.03 }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Savings (Evitados)
              </p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {kpis.savingQtd}
              </p>
              <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                {formatCentavosBrl(kpis.savingValor)}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Furtos / Ocorrências
              </p>
              <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                {kpis.furtoQtd}
              </p>
              <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                {formatCentavosBrl(kpis.furtoValor)}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Taxa de Efetividade (Saving)
              </p>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                {kpis.taxaSaving}%
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                De {kpis.total} ocorrência(s)
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Saldo Protegido Líquido
              </p>
              <p className="text-xl font-bold font-mono text-zinc-950 dark:text-zinc-50 mt-1">
                {formatCentavosBrl(kpis.savingValor - kpis.furtoValor)}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Saving − Furtos
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Coins className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Gráfico de Evolução nos Últimos 12 Meses */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, delay: 0.05 }}
      >
        <Card
          data-tour="telecom-furtos-chart"
          className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm"
        >
          <CardHeader className="pb-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Evolução de Furtos e Saving — Últimos 12 Meses
                </h2>
              </div>

              <div className="flex items-center gap-4 text-xs">
                <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                  Saving (Evitado)
                </span>
                <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                  <span className="h-2.5 w-2.5 rounded-xs bg-red-500" />
                  Furto (Ocorrido)
                </span>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            <div className="grid grid-cols-12 gap-2 items-end h-48 pt-6 pb-2 border-b border-zinc-200/70 dark:border-zinc-800/70">
              {chartData.map((bucket) => {
                const savingPct = Math.round(
                  (bucket.savingQtd / maxChartCount) * 100
                );
                const furtoPct = Math.round(
                  (bucket.furtoQtd / maxChartCount) * 100
                );
                const isHovered = hoveredMonthKey === bucket.key;

                return (
                  <div
                    key={bucket.key}
                    onMouseEnter={() => setHoveredMonthKey(bucket.key)}
                    onMouseLeave={() => setHoveredMonthKey(null)}
                    className="relative flex flex-col items-center justify-end h-full group"
                  >
                    {/* Tooltip */}
                    {isHovered && (
                      <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 z-20 w-44 rounded-lg border border-zinc-200 bg-white p-2 text-[11px] shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
                        <p className="font-semibold capitalize text-zinc-900 dark:text-zinc-100 mb-1">
                          {bucket.fullLabel}
                        </p>
                        <p className="text-emerald-600 dark:text-emerald-400">
                          Saving: <strong>{bucket.savingQtd}</strong> (
                          {formatCentavosBrl(bucket.savingValor)})
                        </p>
                        <p className="text-red-600 dark:text-red-400">
                          Furtos: <strong>{bucket.furtoQtd}</strong> (
                          {formatCentavosBrl(bucket.furtoValor)})
                        </p>
                      </div>
                    )}

                    <div className="flex items-end justify-center gap-1 w-full h-36 px-0.5">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{
                          height:
                            bucket.savingQtd > 0
                              ? `${Math.max(8, savingPct)}%`
                              : "2px",
                        }}
                        transition={{ duration: 0.4 }}
                        className={cn(
                          "w-2.5 sm:w-3.5 rounded-t-sm transition-opacity",
                          bucket.savingQtd > 0
                            ? "bg-emerald-500"
                            : "bg-zinc-200 dark:bg-zinc-800"
                        )}
                      />
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{
                          height:
                            bucket.furtoQtd > 0
                              ? `${Math.max(8, furtoPct)}%`
                              : "2px",
                        }}
                        transition={{ duration: 0.4 }}
                        className={cn(
                          "w-2.5 sm:w-3.5 rounded-t-sm transition-opacity",
                          bucket.furtoQtd > 0
                            ? "bg-red-500"
                            : "bg-zinc-200 dark:bg-zinc-800"
                        )}
                      />
                    </div>

                    <span className="mt-2 text-[10px] font-medium text-zinc-500 dark:text-zinc-400 tracking-tight">
                      {bucket.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Tabela de Registros */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.08 }}
      >
        <Card
          data-tour="telecom-furtos-table"
          className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm"
        >
          <CardHeader className="pb-4 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
                  {STATUS_TABS.map((tab) => {
                    const active = statusTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setStatusTab(tab.id);
                          setCurrentPage(1);
                        }}
                        className={cn(
                          "px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer",
                          active
                            ? "bg-blue-600 text-white shadow-xs"
                            : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowFilters((v) => !v)}
                  className={cn(
                    "h-9 text-xs",
                    showFilters &&
                      "border-blue-500/40 bg-blue-500/5 text-blue-600 dark:text-blue-400"
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filtros
                </Button>

                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="h-9 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Limpar
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar por site, endereço, UF ou usuário..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  <strong>{registrosFiltrados.length}</strong> registro(s)
                </span>
              </div>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    UF
                  </Label>
                  <SearchableSelect
                    value={ufFilter}
                    onValueChange={(val) => {
                      setUfFilter(val);
                      setCurrentPage(1);
                    }}
                    options={ufOptions}
                    placeholder="Todas as UFs"
                    searchPlaceholder="Buscar UF..."
                    emptyMessage="Nenhuma UF encontrada."
                    allowClear
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Tipo
                  </Label>
                  <SearchableSelect
                    value={tipoFilter}
                    onValueChange={(val) => {
                      setTipoFilter(val);
                      setCurrentPage(1);
                    }}
                    options={TIPOS_OCORRENCIA.map((t) => ({
                      value: t,
                      label: t,
                    }))}
                    placeholder="Todos os tipos"
                    searchPlaceholder="Buscar tipo..."
                    emptyMessage="Nenhum tipo."
                    allowClear
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Período
                  </Label>
                  <SearchableSelect
                    value={periodoFilter}
                    onValueChange={(val) => {
                      setPeriodoFilter(val);
                      setCurrentPage(1);
                    }}
                    options={PERIODOS_OPCOES.map((p) => ({
                      value: p,
                      label: p,
                    }))}
                    placeholder="Todos os períodos"
                    searchPlaceholder="Buscar período..."
                    emptyMessage="Nenhum período."
                    allowClear
                  />
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                <span className="text-xs">Carregando histórico...</span>
              </div>
            ) : registrosFiltrados.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <ShieldAlert className="h-8 w-8 text-blue-500/70 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum registro encontrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Novo Registro&rdquo; para cadastrar um furto ou
                  saving.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Data / Horário</TableHead>
                      <TableHead>Site / UF</TableHead>
                      <TableHead>Classificação</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead className="text-center">Qtd</TableHead>
                      <TableHead>Valor</TableHead>
                      <TableHead>Registrado por</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {registrosPaginados.map((reg) => {
                      const isDeleting = deletingId === reg.id;
                      return (
                        <TableRow key={reg.id}>
                          <TableCell>
                            <div className="text-xs space-y-0.5">
                              <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
                                <Calendar className="h-3 w-3 text-blue-500" />
                                {formatDataBr(reg.dataOcorrencia)}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {reg.horario || "—"} &bull;{" "}
                                {reg.periodo || "—"}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="text-xs space-y-0.5 max-w-[240px]">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                                  {reg.siteNome || "—"}
                                </span>
                                {reg.UF && (
                                  <span className="rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 dark:text-zinc-300">
                                    {reg.UF}
                                  </span>
                                )}
                              </div>
                              <p className="text-zinc-500 dark:text-zinc-400 truncate">
                                {reg.siteEndereco || "—"}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                                reg.evitado
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                              )}
                            >
                              {reg.evitado ? (
                                <>
                                  <ShieldCheck className="h-3 w-3" />
                                  Saving
                                </>
                              ) : (
                                <>
                                  <ShieldAlert className="h-3 w-3" />
                                  Furto
                                </>
                              )}
                            </span>
                          </TableCell>

                          <TableCell>
                            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                              {reg.tipo || "—"}
                            </span>
                          </TableCell>

                          <TableCell className="text-center">
                            <span className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-2 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                              {reg.quantidade}
                            </span>
                          </TableCell>

                          <TableCell>
                            <span
                              className={cn(
                                "font-mono text-xs font-semibold",
                                reg.evitado
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-red-600 dark:text-red-400"
                              )}
                            >
                              {formatCentavosBrl(reg.valor)}
                            </span>
                          </TableCell>

                          <TableCell>
                            <span className="text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                              <User className="h-3 w-3" />
                              {reg.registradoPor || "—"}
                            </span>
                          </TableCell>

                          <TableCell className="text-right">
                            {podeEditarExcluir ? (
                              <div className="inline-flex items-center justify-end gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  title="Editar registro"
                                  onClick={() => handleOpenEditSheet(reg)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>

                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  title="Excluir registro"
                                  disabled={isDeleting}
                                  onClick={() => handleDelete(reg)}
                                  className="text-red-600 hover:text-red-700 hover:bg-red-500/10 dark:text-red-400"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-4 w-4" />
                                  )}
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-zinc-400">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            {!loadingList && registrosFiltrados.length > 0 && (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-zinc-200/70 pt-4 dark:border-zinc-800/70">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Mostrando{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {(safeCurrentPage - 1) * PAGE_SIZE + 1}
                  </strong>
                  –
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {Math.min(
                      safeCurrentPage * PAGE_SIZE,
                      registrosFiltrados.length
                    )}
                  </strong>{" "}
                  de{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {registrosFiltrados.length}
                  </strong>{" "}
                  registro(s)
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safeCurrentPage <= 1}
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(1, prev - 1))
                    }
                    className="h-8 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                  </Button>

                  <span className="px-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Página{" "}
                    <strong className="text-blue-600 dark:text-blue-400">
                      {safeCurrentPage}
                    </strong>{" "}
                    de <strong>{totalPages}</strong>
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() =>
                      setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                    }
                    className="h-8 text-xs"
                  >
                    Próxima
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Sheet de Cadastro / Edição */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <form onSubmit={handleSubmit} className="flex flex-col h-full">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                {sheetMode === "edit"
                  ? "Editar Registro de Furto / Saving"
                  : "Novo Registro de Furto / Saving"}
              </SheetTitle>
              <SheetDescription>
                Selecione o site, informe se foi saving ou furto e defina a data
                e horário da ocorrência.
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
              {/* Seleção do Site */}
              <div className="space-y-2">
                <Label>Site (Sites Odeen) *</Label>
                <SearchableSelect
                  value={siteId}
                  onValueChange={setSiteId}
                  options={siteSelectOptions}
                  placeholder={
                    loadingSites
                      ? "Carregando sites..."
                      : "Selecione o site..."
                  }
                  searchPlaceholder="Buscar por nome, UF ou endereço..."
                  emptyMessage="Nenhum site encontrado."
                />

                {selectedSite && (
                  <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-blue-500" />
                        {selectedSite.uf || "Sem UF"}
                      </span>
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        Unitário:{" "}
                        {formatCentavosBrl(selectedSite.valorEquipamentos)}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-400">
                      {selectedSite.enderecoExtenso || "Sem endereço cadastrado"}
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      Equipamentos protegidos no site:{" "}
                      <strong>{selectedSite.qtdEquipamentosProtegidos}</strong>
                    </p>
                  </div>
                )}
              </div>

              {/* Classificação: Saving vs Furto */}
              <div className="space-y-2">
                <Label>Classificação da Ocorrência *</Label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setEvitado(true)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-semibold transition-colors cursor-pointer",
                      evitado
                        ? "border-emerald-500 bg-emerald-600 text-white shadow-xs"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                    )}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Saving (Evitado)
                  </button>

                  <button
                    type="button"
                    onClick={() => setEvitado(false)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-semibold transition-colors cursor-pointer",
                      !evitado
                        ? "border-red-500 bg-red-600 text-white shadow-xs"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                    )}
                  >
                    <ShieldAlert className="h-4 w-4" />
                    Furto (Ocorrido)
                  </button>
                </div>
              </div>

              {/* Tipo */}
              <div className="space-y-1.5">
                <Label>Tipo *</Label>
                <SearchableSelect
                  value={tipo}
                  onValueChange={setTipo}
                  options={TIPOS_OCORRENCIA.map((t) => ({
                    value: t,
                    label: t,
                  }))}
                  placeholder="Selecione o tipo..."
                  searchPlaceholder="Buscar tipo..."
                  emptyMessage="Nenhum tipo."
                />
              </div>

              {/* Data, Horário e Período */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="furto-data">Data da Ocorrência *</Label>
                  <Input
                    id="furto-data"
                    type="date"
                    value={dataOcorrencia}
                    onChange={(e) => setDataOcorrencia(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="furto-horario">Horário *</Label>
                  <Input
                    id="furto-horario"
                    type="time"
                    value={horario}
                    onChange={(e) => setHorario(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Período (Automático)</Label>
                  <div className="h-9 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 flex items-center text-xs font-semibold text-blue-600 dark:text-blue-400">
                    {periodoPreview || "Horário inválido"}
                  </div>
                </div>
              </div>

              {/* Quantidade e Valor Calculado */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="furto-quantidade">
                    Quantidade de Equipamentos *
                  </Label>
                  {evitado ? (
                    <div className="h-9 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 flex items-center justify-between text-xs">
                      <span className="font-semibold flex items-center gap-1.5">
                        <Package className="h-3.5 w-3.5 text-emerald-500" />
                        {quantidadeEfetiva}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        Equipamentos do site
                      </span>
                    </div>
                  ) : (
                    <Input
                      id="furto-quantidade"
                      type="number"
                      min={1}
                      value={quantidade}
                      onChange={(e) => setQuantidade(e.target.value)}
                      required
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Valor Calculado (Qtd × Site)</Label>
                  <div
                    className={cn(
                      "h-9 rounded-md border px-3 flex items-center font-mono text-sm font-bold",
                      evitado
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                    )}
                  >
                    {formatCentavosBrl(valorCalculadoPreview)}
                  </div>
                </div>
              </div>
            </div>

            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
                disabled={submitting}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {sheetMode === "edit" ? "Salvar Alterações" : "Registrar"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
