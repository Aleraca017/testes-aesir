"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  History,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  SlidersHorizontal,
  X,
  Clock,
  Plus,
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

const API_ENDPOINT = "/api/inteligencia/telecom/tecnicos/historico";
const PAGE_SIZE = 10;

const TIPOS_CREDENCIAL = ["CA", "TTK", "TSK", "NTP", "Lista Vertis"];

const TIPOS_SERVICO = [
  "Manutenção Corretiva",
  "Manutenção Preventiva",
  "Implantação",
  "Vistoria",
  "Instalação",
  "Medição",
  "Limpeza",
  "Migração",
  "Remanejamento",
  "Readequação",
  "Swap",
];

const APROVACAO_OPCOES = [
  { value: "", label: "Todos os status" },
  { value: "true", label: "Aprovados" },
  { value: "false", label: "Não aprovados" },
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
const DIAS_SEMANA_PT = ["D", "S", "T", "Q", "Q", "S", "S"];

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

function formatYmdBr(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

function toYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isoToLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

function formatDocumento(doc) {
  const clean = String(doc || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  if (!clean) return "—";
  if (/^\d{11}$/.test(clean)) {
    return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(
      6,
      9
    )}-${clean.slice(9)}`;
  }
  if (clean.length === 9) {
    return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(
      5,
      8
    )}-${clean.slice(8)}`;
  }
  return clean;
}

function DateRangePicker({ startDate, endDate, onChange }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const handleDayClick = (day) => {
    const clicked = toYmd(new Date(viewYear, viewMonth, day));
    if (!startDate || (startDate && endDate)) {
      onChange({ start: clicked, end: "" });
    } else if (clicked < startDate) {
      onChange({ start: clicked, end: startDate });
    } else {
      onChange({ start: startDate, end: clicked });
    }
  };

  const applyPreset = (daysBack) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - daysBack);
    onChange({ start: toYmd(start), end: toYmd(end) });
    setOpen(false);
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const labelText =
    startDate && endDate
      ? `${formatYmdBr(startDate)} → ${formatYmdBr(endDate)}`
      : startDate
      ? `${formatYmdBr(startDate)} → Selecione fim`
      : "Selecionar período (De - Até)...";

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 shadow-xs transition-all hover:border-blue-500/50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 cursor-pointer",
          open && "ring-2 ring-blue-500/40 border-blue-500"
        )}
      >
        <span className="flex items-center gap-2 truncate">
          <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span
            className={cn(
              "truncate",
              startDate
                ? "font-mono font-medium"
                : "text-zinc-400 dark:text-zinc-500"
            )}
          >
            {labelText}
          </span>
        </span>
        {(startDate || endDate) && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onChange({ start: "", end: "" });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.stopPropagation();
                onChange({ start: "", end: "" });
              }
            }}
            className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 z-50 mt-2 w-72 rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => {
                  if (viewMonth === 0) {
                    setViewMonth(11);
                    setViewYear((y) => y - 1);
                  } else {
                    setViewMonth((m) => m - 1);
                  }
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-semibold">
                {MESES_PT[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (viewMonth === 11) {
                    setViewMonth(0);
                    setViewYear((y) => y + 1);
                  } else {
                    setViewMonth((m) => m + 1);
                  }
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center mb-1">
              {DIAS_SEMANA_PT.map((d, i) => (
                <span
                  key={i}
                  className="text-[10px] font-semibold text-zinc-400 py-1"
                >
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`e-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const ymd = toYmd(new Date(viewYear, viewMonth, day));
                const isStart = ymd === startDate;
                const isEnd = ymd === endDate;
                const inRange =
                  startDate && endDate && ymd > startDate && ymd < endDate;

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleDayClick(day)}
                    className={cn(
                      "h-8 w-full rounded-lg text-xs font-medium transition-colors cursor-pointer",
                      isStart || isEnd
                        ? "bg-blue-600 text-white font-semibold"
                        : inRange
                        ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                        : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => applyPreset(0)}
                  className="text-[11px]"
                >
                  Hoje
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => applyPreset(7)}
                  className="text-[11px]"
                >
                  7d
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => applyPreset(30)}
                  className="text-[11px]"
                >
                  30d
                </Button>
              </div>
              <Button
                type="button"
                size="xs"
                onClick={() => setOpen(false)}
                className="bg-blue-600 text-white hover:bg-blue-700 text-[11px]"
              >
                OK
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SwitchControl({ checked, onChange, label, tone = "blue" }) {
  const activeBg =
    tone === "red"
      ? "bg-red-600"
      : tone === "emerald"
      ? "bg-emerald-600"
      : "bg-blue-600";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer",
        checked
          ? tone === "red"
            ? "border-red-500/40 bg-red-500/10"
            : tone === "emerald"
            ? "border-emerald-500/40 bg-emerald-500/10"
            : "border-blue-500/40 bg-blue-500/10"
          : "border-zinc-200 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40"
      )}
    >
      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
        {label}
      </span>
      <span
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
          checked ? activeBg : "bg-zinc-300 dark:bg-zinc-700"
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-4" : "translate-x-0.5"
          )}
        />
      </span>
    </button>
  );
}

export default function HistoricoAcessosPage() {
  const { apiFetch } = useApiAuth();

  const [acessos, setAcessos] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [hasMore, setHasMore] = useState(false);
  const [queryLimit, setQueryLimit] = useState(30);
  const [loadingList, setLoadingList] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);

  const podeEditar = Boolean(minhasPermissoes?.editar_acessos_tecnicos);
  const podeExcluir = Boolean(minhasPermissoes?.excluir_acesso_tecnicos);

  // Auxiliares carregados sob demanda
  const [sitesAux, setSitesAux] = useState([]);
  const [tecnicosAux, setTecnicosAux] = useState([]);
  const [loadingSites, setLoadingSites] = useState(false);
  const [loadingTecnicos, setLoadingTecnicos] = useState(false);

  // Filtros de consulta ao banco
  const [siteFilter, setSiteFilter] = useState("");
  const [tecnicoFilter, setTecnicoFilter] = useState("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [credencialFilter, setCredencialFilter] = useState("");
  const [aprovadoFilter, setAprovadoFilter] = useState("");
  const [showFilters, setShowFilters] = useState(true);

  // Sheet de Edição
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingAcesso, setEditingAcesso] = useState(null);
  const [editEmpresa, setEditEmpresa] = useState("");
  const [editTipoCredencial, setEditTipoCredencial] = useState("CA");
  const [editCodigoCredencial, setEditCodigoCredencial] = useState("");
  const [editTipoServico, setEditTipoServico] = useState("");
  const [editDataEntrada, setEditDataEntrada] = useState("");
  const [editDataSaida, setEditDataSaida] = useState("");
  const [editAprovado, setEditAprovado] = useState(true);
  const [editErro, setEditErro] = useState(false);
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
          toast.error("Erro ao carregar histórico", {
            description: data.error || "Não foi possível consultar o banco.",
          });
          setLoadingList(false);
          return;
        }
        setAcessos(data.acessos || []);
        setHasMore(Boolean(data.hasMore));
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão");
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

  const handleFetchSitesOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || sitesAux.length > 0) return;
      setLoadingSites(true);
      try {
        const res = await apiFetch(`${API_ENDPOINT}?scope=sites`, {
          method: "GET",
          cache: "no-store",
        });
        const d = await res.json();
        if (res.ok) setSitesAux(d.sites || []);
      } catch {
        toast.error("Erro ao carregar sites");
      } finally {
        setLoadingSites(false);
      }
    },
    [apiFetch, sitesAux.length]
  );

  const handleFetchTecnicosOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || tecnicosAux.length > 0) return;
      setLoadingTecnicos(true);
      try {
        const res = await apiFetch(`${API_ENDPOINT}?scope=tecnicos`, {
          method: "GET",
          cache: "no-store",
        });
        const d = await res.json();
        if (res.ok) setTecnicosAux(d.tecnicos || []);
      } catch {
        toast.error("Erro ao carregar técnicos");
      } finally {
        setLoadingTecnicos(false);
      }
    },
    [apiFetch, tecnicosAux.length]
  );

  const hasFilterInputs = Boolean(
    siteFilter ||
      tecnicoFilter ||
      dataInicio ||
      dataFim ||
      credencialFilter.trim() ||
      aprovadoFilter
  );

  const executarBusca = async ({ nextLimit = 30, resetPage = true } = {}) => {
    if (hasFilterInputs && (!dataInicio || !dataFim)) {
      toast.error("Período obrigatório", {
        description:
          "Ao utilizar filtros, selecione o período (data inicial e final) para otimizar a consulta.",
      });
      return;
    }

    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (hasFilterInputs) {
        params.set("dataInicio", dataInicio);
        params.set("dataFim", dataFim);
        params.set("limit", String(nextLimit));
        if (siteFilter) params.set("siteId", siteFilter);
        if (tecnicoFilter) params.set("tecnicoId", tecnicoFilter);
        if (credencialFilter.trim()) {
          params.set("credencial", credencialFilter.trim());
        }
        if (aprovadoFilter) params.set("aprovado", aprovadoFilter);
      }

      const qs = params.toString();
      const url = qs ? `${API_ENDPOINT}?${qs}` : API_ENDPOINT;
      const response = await apiFetch(url, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro na consulta", {
          description: data.error || "Não foi possível consultar os acessos.",
        });
        return;
      }

      setAcessos(data.acessos || []);
      setHasMore(Boolean(data.hasMore));
      setQueryLimit(nextLimit);
      setMinhasPermissoes(data.minhasPermissoes || {});
      if (resetPage) setCurrentPage(1);
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setLoadingList(false);
    }
  };

  const handleLimparFiltros = async () => {
    setSiteFilter("");
    setTecnicoFilter("");
    setDataInicio("");
    setDataFim("");
    setCredencialFilter("");
    setAprovadoFilter("");
    setQueryLimit(30);
    setCurrentPage(1);
    setLoadingList(true);
    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "GET",
        cache: "no-store",
      });
      const d = await res.json();
      if (res.ok) {
        setAcessos(d.acessos || []);
        setHasMore(Boolean(d.hasMore));
      }
    } finally {
      setLoadingList(false);
    }
  };

  const handleOpenEdit = (ac) => {
    if (!podeEditar) {
      toast.error("Acesso negado", {
        description:
          "Você precisa da permissão editar_acessos_tecnicos para editar.",
      });
      return;
    }
    setEditingAcesso(ac);
    setEditEmpresa(ac.empresa || "");
    setEditTipoCredencial(ac.tipoCredencial || "CA");
    setEditCodigoCredencial(ac.codigoCredencial || "");
    setEditTipoServico(ac.tipoServico || "Manutenção Corretiva");
    setEditDataEntrada(isoToLocalInput(ac.dataEntrada));
    setEditDataSaida(isoToLocalInput(ac.dataSaida));
    setEditAprovado(Boolean(ac.aprovado));
    setEditErro(Boolean(ac.erro));
    setSheetOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingAcesso || !podeEditar) return;

    setSubmittingEdit(true);
    try {
      const payload = {
        id: editingAcesso.id,
        empresa: editEmpresa.trim(),
        tipoCredencial: editTipoCredencial,
        codigoCredencial:
          editTipoCredencial === "Lista Vertis"
            ? ""
            : editCodigoCredencial.trim(),
        tipoServico: editTipoServico,
        dataEntrada: new Date(editDataEntrada).toISOString(),
        dataSaida: editDataSaida ? new Date(editDataSaida).toISOString() : null,
        aprovado: editAprovado,
        erro: editErro,
      };

      const res = await apiFetch(API_ENDPOINT, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error("Erro ao atualizar acesso", {
          description: data.error || "Não foi possível salvar as alterações.",
        });
        return;
      }

      toast.success("Acesso atualizado com sucesso");
      setAcessos((prev) =>
        prev.map((item) =>
          item.id === editingAcesso.id ? data.acesso : item
        )
      );
      setSheetOpen(false);
    } catch {
      toast.error("Erro de conexão");
    } finally {
      setSubmittingEdit(false);
    }
  };

  const handleDeleteAcesso = async () => {
    if (!editingAcesso || !podeExcluir) return;
    if (
      !window.confirm(
        `Deseja excluir permanentemente o acesso de "${editingAcesso.tecnicoNome}" em "${editingAcesso.siteNome}"?`
      )
    ) {
      return;
    }

    setDeleting(true);
    try {
      const res = await apiFetch(
        `${API_ENDPOINT}?id=${encodeURIComponent(editingAcesso.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao excluir acesso", {
          description: data.error || "Não foi possível excluir.",
        });
        return;
      }

      toast.success("Acesso excluído com sucesso");
      setAcessos((prev) => prev.filter((item) => item.id !== editingAcesso.id));
      setSheetOpen(false);
    } catch {
      toast.error("Erro de conexão");
    } finally {
      setDeleting(false);
    }
  };

  const siteOptions = useMemo(
    () =>
      sitesAux.map((s) => ({
        value: s.id,
        label: s.nome,
        description: [s.msan, s.endereco].filter(Boolean).join(" • "),
      })),
    [sitesAux]
  );

  const tecnicoOptions = useMemo(
    () =>
      tecnicosAux.map((t) => ({
        value: t.id,
        label: `${t.nome} - ${formatDocumento(t.documento)}`,
      })),
    [tecnicosAux]
  );

  const totalPages = Math.max(1, Math.ceil(acessos.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const acessosPaginados = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return acessos.slice(start, start + PAGE_SIZE);
  }, [acessos, safeCurrentPage]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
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
            <span>Técnicos</span>
            <span>&bull;</span>
            <span>Histórico</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <History className="h-5 w-5" />
            </span>
            Histórico de Acessos
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Consulta paginada dos últimos acessos registrados com filtros
            diretos no banco por período, site, técnico, credencial e status.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => executarBusca({ nextLimit: queryLimit, resetPage: false })}
            disabled={loadingList}
          >
            <RefreshCw
              className={cn("h-4 w-4", loadingList && "animate-spin")}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Card Principal */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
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
                  Filtros de Busca (DB)
                </Button>

                {hasFilterInputs && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleLimparFiltros}
                    className="h-9 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Limpar
                  </Button>
                )}
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Exibindo <strong>{acessos.length}</strong> acesso(s)
              </span>
            </div>

            {showFilters && (
              <div className="space-y-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                      Período (De - Até) *
                    </Label>
                    <DateRangePicker
                      startDate={dataInicio}
                      endDate={dataFim}
                      onChange={({ start, end }) => {
                        setDataInicio(start);
                        setDataFim(end);
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                      Site
                    </Label>
                    <SearchableSelect
                      value={siteFilter}
                      onValueChange={setSiteFilter}
                      options={siteOptions}
                      loading={loadingSites}
                      onOpenChange={handleFetchSitesOnOpen}
                      placeholder="Todos os sites"
                      searchPlaceholder="Buscar site..."
                      emptyMessage="Nenhum site."
                      allowClear
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                      Técnico
                    </Label>
                    <SearchableSelect
                      value={tecnicoFilter}
                      onValueChange={setTecnicoFilter}
                      options={tecnicoOptions}
                      loading={loadingTecnicos}
                      onOpenChange={handleFetchTecnicosOnOpen}
                      placeholder="Todos os técnicos"
                      searchPlaceholder="Buscar técnico..."
                      emptyMessage="Nenhum técnico."
                      allowClear
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                      Credencial
                    </Label>
                    <Input
                      value={credencialFilter}
                      onChange={(e) => setCredencialFilter(e.target.value)}
                      placeholder="Código ou tipo..."
                      className="h-10 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                      Status Aprovação
                    </Label>
                    <SearchableSelect
                      value={aprovadoFilter}
                      onValueChange={setAprovadoFilter}
                      options={APROVACAO_OPCOES}
                      placeholder="Todos os status"
                      searchPlaceholder="Filtrar..."
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Para economizar consultas no banco, buscas filtradas exigem
                    selecionar o período e retornam blocos de 30 registros.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => executarBusca({ nextLimit: 30, resetPage: true })}
                    disabled={loadingList}
                    className="bg-blue-600 text-white hover:bg-blue-700 h-9 text-xs"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Buscar no Histórico
                  </Button>
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                <span className="text-xs">Consultando histórico de acessos...</span>
              </div>
            ) : acessos.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <History className="h-8 w-8 text-blue-500/70 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum acesso encontrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Ajuste os filtros e período ou limpe a busca para ver os
                  últimos 30 acessos.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-x-auto">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Técnico</TableHead>
                      <TableHead>Site</TableHead>
                      <TableHead>MSAN</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Credencial</TableHead>
                      <TableHead>Serviço</TableHead>
                      <TableHead>Entrada</TableHead>
                      <TableHead>Saída</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="text-center">Abertura</TableHead>
                      {podeEditar && (
                        <TableHead className="text-right">Ações</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {acessosPaginados.map((ac) => (
                      <TableRow key={ac.id}>
                        <TableCell className="whitespace-nowrap">
                          <div className="text-xs">
                            <p className="font-semibold text-zinc-950 dark:text-zinc-50">
                              {ac.tecnicoNome || "—"}
                            </p>
                            <p className="font-mono text-[11px] text-zinc-500">
                              {formatDocumento(ac.tecnicoDocumento)}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell className="text-xs font-medium whitespace-nowrap">
                          {ac.siteNome || "—"}
                        </TableCell>

                        <TableCell className="font-mono text-xs text-blue-600 dark:text-blue-400 whitespace-nowrap">
                          {ac.siteMsan || "—"}
                        </TableCell>

                        <TableCell className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {ac.empresa || "—"}
                        </TableCell>

                        <TableCell className="text-xs whitespace-nowrap">
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">
                            {ac.tipoCredencial}
                            {ac.codigoCredencial
                              ? ` - ${ac.codigoCredencial}`
                              : ""}
                          </span>
                        </TableCell>

                        <TableCell className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {ac.tipoServico || "—"}
                        </TableCell>

                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDataHora(ac.dataEntrada)}
                        </TableCell>

                        <TableCell className="text-xs whitespace-nowrap">
                          {ac.dataSaida ? (
                            formatDataHora(ac.dataSaida)
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                              <Clock className="h-3 w-3" />
                              Em andamento
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          {ac.aprovado ? (
                            <span
                              title="Aprovado"
                              className="inline-flex items-center justify-center rounded-full bg-emerald-500/10 p-1 text-emerald-600 dark:text-emerald-400"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </span>
                          ) : (
                            <span
                              title="Não aprovado"
                              className="inline-flex items-center justify-center rounded-full bg-zinc-500/10 p-1 text-zinc-500"
                            >
                              <XCircle className="h-4 w-4" />
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          {ac.erro ? (
                            <span
                              title="Com erro na abertura"
                              className="inline-flex items-center justify-center rounded-full bg-red-500/10 p-1 text-red-600 dark:text-red-400"
                            >
                              <AlertTriangle className="h-4 w-4" />
                            </span>
                          ) : (
                            <span
                              title="Abertura sem erro"
                              className="inline-flex items-center justify-center rounded-full bg-emerald-500/10 p-1 text-emerald-600 dark:text-emerald-400"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </span>
                          )}
                        </TableCell>

                        {podeEditar && (
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              title="Editar acesso"
                              onClick={() => handleOpenEdit(ac)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Paginação (10 por página) + Carregar +30 quando aplicável */}
            {!loadingList && acessos.length > 0 && (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-zinc-200/70 pt-4 dark:border-zinc-800/70">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Mostrando{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {(safeCurrentPage - 1) * PAGE_SIZE + 1}
                  </strong>
                  –
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {Math.min(safeCurrentPage * PAGE_SIZE, acessos.length)}
                  </strong>{" "}
                  de{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {acessos.length}
                  </strong>{" "}
                  registro(s)
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  {hasMore && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        executarBusca({
                          nextLimit: queryLimit + 30,
                          resetPage: false,
                        })
                      }
                      className="h-8 text-xs border-blue-500/30 text-blue-600 dark:text-blue-400"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Buscar +30
                    </Button>
                  )}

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

      {/* Sheet de Edição (editar_acessos_tecnicos) e Exclusão (excluir_acesso_tecnicos) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <form onSubmit={handleSaveEdit} className="flex flex-col h-full">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <Pencil className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Editar Acesso de Técnico
              </SheetTitle>
              <SheetDescription>
                {editingAcesso
                  ? `${editingAcesso.tecnicoNome} • ${editingAcesso.siteNome}`
                  : ""}
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
              <div className="space-y-1.5">
                <Label htmlFor="edit-empresa">Empresa</Label>
                <Input
                  id="edit-empresa"
                  value={editEmpresa}
                  onChange={(e) => setEditEmpresa(e.target.value)}
                  placeholder="Nome da empresa..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Tipo de Credencial *</Label>
                  <SearchableSelect
                    value={editTipoCredencial}
                    onValueChange={(val) => {
                      setEditTipoCredencial(val);
                      if (val === "Lista Vertis") setEditCodigoCredencial("");
                    }}
                    options={TIPOS_CREDENCIAL}
                  />
                </div>

                {editTipoCredencial !== "Lista Vertis" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-cod-cred">
                      Código da Credencial *
                    </Label>
                    <Input
                      id="edit-cod-cred"
                      value={editCodigoCredencial}
                      onChange={(e) => setEditCodigoCredencial(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Tipo de Serviço *</Label>
                <SearchableSelect
                  value={editTipoServico}
                  onValueChange={setEditTipoServico}
                  options={TIPOS_SERVICO}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-entrada">Entrada *</Label>
                  <Input
                    id="edit-entrada"
                    type="datetime-local"
                    value={editDataEntrada}
                    onChange={(e) => setEditDataEntrada(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-saida">
                    Saída (deixe vazio se em andamento)
                  </Label>
                  <Input
                    id="edit-saida"
                    type="datetime-local"
                    value={editDataSaida}
                    onChange={(e) => setEditDataSaida(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <SwitchControl
                  checked={editAprovado}
                  onChange={setEditAprovado}
                  label="Acesso Aprovado"
                  tone="emerald"
                />
                <SwitchControl
                  checked={editErro}
                  onChange={setEditErro}
                  label="Erro na Abertura"
                  tone="red"
                />
              </div>
            </div>

            <SheetFooter className="sm:justify-between gap-2">
              {podeExcluir ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleting || submittingEdit}
                  onClick={handleDeleteAcesso}
                  className="border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  {deleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Excluir Acesso
                </Button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSheetOpen(false)}
                  disabled={submittingEdit || deleting}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={submittingEdit || deleting}
                  className="bg-blue-600 text-white hover:bg-blue-700"
                >
                  {submittingEdit && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Salvar Alterações
                </Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
