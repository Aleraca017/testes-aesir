"use client";

import React, {
  Suspense,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Ticket,
  History,
  Search,
  RefreshCw,
  Loader2,
  Building,
  Users,
  ClipboardList,
  MapPin,
  Calendar,
  Eye,
  RotateCcw,
  X,
  Filter,
  UserCheck,
  Clock,
  CheckCircle2,
  Ban,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  FilePlus2,
  AlertCircle,
  Paperclip,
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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { ClienteTicketChatView } from "@/components/tickets/cliente-ticket-chat-view";

const PAGE_SIZE = 10;
const MAX_DB_RETURN = 50;

const MESES_NOMES = [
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

const DIAS_SEMANA_CURTOS = ["D", "S", "T", "Q", "Q", "S", "S"];

const PRESETS_PERIODO = [
  { id: "hoje", label: "Hoje" },
  { id: "7dias", label: "Últimos 7 dias" },
  { id: "30dias", label: "Últimos 30 dias" },
  { id: "mes_atual", label: "Este mês" },
];

const OPCOES_STATUS_CLIENTE = [
  { value: "pendente", label: "Pendente" },
  { value: "análise", label: "Análise" },
  { value: "campo", label: "Campo" },
  { value: "concluído", label: "Concluído" },
  { value: "cancelado", label: "Cancelado" },
];

function toYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatYmdBr(ymd) {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-");
  if (!y || !m || !d) return ymd;
  return `${d}/${m}/${y}`;
}

function formatarDataHoraBr(isoStr) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusBadgeClass(statusCliente) {
  if (statusCliente === "concluído") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (statusCliente === "campo") {
    return "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300";
  }
  if (statusCliente === "análise") {
    return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300";
  }
  if (statusCliente === "cancelado") {
    return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400";
  }
  return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
}

function SingleMonthRangePicker({
  startDate,
  endDate,
  onChangeRange,
  className,
}) {
  const [open, setOpen] = useState(false);
  const [presetRadio, setPresetRadio] = useState("custom");
  const [viewDate, setViewDate] = useState(() => {
    if (startDate) {
      const [y, m] = startDate.split("-").map(Number);
      if (y && m) return new Date(y, m - 1, 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const calendarDays = useMemo(() => {
    const firstDayWeek = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstDayWeek; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      const ymd = `${year}-${String(month + 1).padStart(2, "0")}-${String(
        d
      ).padStart(2, "0")}`;
      cells.push({ day: d, ymd });
    }
    return cells;
  }, [year, month]);

  const handleDayClick = (ymd) => {
    setPresetRadio("custom");
    if (!startDate || (startDate && endDate)) {
      onChangeRange(ymd, "");
    } else if (ymd < startDate) {
      onChangeRange(ymd, startDate);
    } else {
      onChangeRange(startDate, ymd);
    }
  };

  const handleSelectPresetRadio = (presetId) => {
    setPresetRadio(presetId);
    const hoje = new Date();
    const fim = toYmd(hoje);

    if (presetId === "hoje") {
      onChangeRange(fim, fim);
      setViewDate(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
    } else if (presetId === "7dias") {
      const d = new Date(hoje);
      d.setDate(d.getDate() - 6);
      onChangeRange(toYmd(d), fim);
      setViewDate(new Date(d.getFullYear(), d.getMonth(), 1));
    } else if (presetId === "30dias") {
      const d = new Date(hoje);
      d.setDate(d.getDate() - 29);
      onChangeRange(toYmd(d), fim);
      setViewDate(new Date(d.getFullYear(), d.getMonth(), 1));
    } else if (presetId === "mes_atual") {
      const ini = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
      onChangeRange(toYmd(ini), fim);
      setViewDate(ini);
    }
  };

  const handleClearRange = (e) => {
    e.stopPropagation();
    setPresetRadio("custom");
    onChangeRange("", "");
  };

  const displayLabel = useMemo(() => {
    if (startDate && endDate) {
      return `${formatYmdBr(startDate)} até ${formatYmdBr(endDate)}`;
    }
    if (startDate) {
      return `De ${formatYmdBr(startDate)}...`;
    }
    return "Selecione o período...";
  }, [startDate, endDate]);

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 shadow-2xs transition-all hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 dark:hover:bg-zinc-900 cursor-pointer",
          open && "ring-2 ring-zinc-950 dark:ring-zinc-300"
        )}
      >
        <div className="flex items-center gap-2 truncate">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <span
            className={cn(
              "truncate",
              startDate
                ? "font-medium text-zinc-900 dark:text-zinc-100"
                : "text-zinc-400 dark:text-zinc-500"
            )}
          >
            {displayLabel}
          </span>
        </div>

        {(startDate || endDate) && (
          <span
            role="button"
            tabIndex={0}
            onClick={handleClearRange}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") handleClearRange(e);
            }}
            title="Limpar período"
            className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full z-50 mt-1.5 w-80 rounded-2xl border border-zinc-200 bg-white p-3.5 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 space-y-3"
          >
            <div className="grid grid-cols-2 gap-1.5 border-b border-zinc-200/80 pb-2.5 dark:border-zinc-800">
              {PRESETS_PERIODO.map((preset) => {
                const checked = presetRadio === preset.id;
                return (
                  <label
                    key={preset.id}
                    onClick={() => handleSelectPresetRadio(preset.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer select-none",
                      checked
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                    )}
                  >
                    <input
                      type="radio"
                      name="cliente-hist-periodo-radio"
                      checked={checked}
                      onChange={() => handleSelectPresetRadio(preset.id)}
                      className="h-3 w-3 accent-zinc-900 dark:accent-zinc-100"
                    />
                    <span className="truncate">{preset.label}</span>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={() => setViewDate(new Date(year, month - 1, 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                {MESES_NOMES[month]} {year}
              </span>

              <button
                type="button"
                onClick={() => setViewDate(new Date(year, month + 1, 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              <div className="grid grid-cols-7 text-center">
                {DIAS_SEMANA_CURTOS.map((dia, i) => (
                  <span
                    key={i}
                    className="py-1 text-[10px] font-bold uppercase text-zinc-400 dark:text-zinc-500"
                  >
                    {dia}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="h-8" />;
                  }

                  const isStart = startDate === cell.ymd;
                  const isEnd = endDate === cell.ymd;
                  const isInRange =
                    Boolean(startDate && endDate) &&
                    cell.ymd > startDate &&
                    cell.ymd < endDate;

                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => handleDayClick(cell.ymd)}
                      className={cn(
                        "flex h-8 w-full items-center justify-center rounded-lg text-xs font-medium transition-all cursor-pointer",
                        isStart || isEnd
                          ? "bg-zinc-900 font-bold text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                          : isInRange
                          ? "bg-zinc-200/80 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                          : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-200/80 pt-2.5 text-[11px] dark:border-zinc-800">
              <div className="text-zinc-500 dark:text-zinc-400">
                {startDate ? (
                  <span>
                    De:{" "}
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {formatYmdBr(startDate)}
                    </strong>
                    {endDate ? (
                      <>
                        {" "}
                        &bull; Para:{" "}
                        <strong className="text-zinc-900 dark:text-zinc-100">
                          {formatYmdBr(endDate)}
                        </strong>
                      </>
                    ) : (
                      " (selecione a data final)"
                    )}
                  </span>
                ) : (
                  <span>Clique no dia inicial e final</span>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setOpen(false)}
                className="h-7 px-2.5 text-[11px]"
              >
                Concluir
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function HistoricoSolicitacoesClienteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { apiFetch } = useApiAuth();

  // Contexto do usuário / cliente
  const [loading, setLoading] = useState(true);
  const [usuario, setUsuario] = useState(null);
  const [cliente, setCliente] = useState(null);
  const [timesVisiveis, setTimesVisiveis] = useState([]);
  const [isRestrictedByTeam, setIsRestrictedByTeam] = useState(false);
  const [categoriasDisponiveis, setCategoriasDisponiveis] = useState([]);
  const [resumo, setResumo] = useState({
    total: 0,
    emAndamento: 0,
    concluidos: 0,
    cancelados: 0,
  });

  // Seletor sob demanda de cliente (somente para usuários internos sem cliente fixo)
  const [clientesDisponiveis, setClientesDisponiveis] = useState([]);
  const [loadingClientes, setLoadingClientes] = useState(false);
  const [selectedClienteId, setSelectedClienteId] = useState("");

  // Lista de tickets + paginação
  const [tickets, setTickets] = useState([]);
  const [totalEncontrados, setTotalEncontrados] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);

  // Ticket aberto para visualização de tratativa + chat SSE (sincronizado via ?ticket= na URL)
  const activeTicketId = (searchParams.get("ticket") || "").trim();

  // Filtros da listagem
  const [searchQuery, setSearchQuery] = useState("");
  const [filtroTime, setFiltroTime] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");

  // Monta query string de filtros
  const buildFilterQueryString = useCallback(
    (overrides = {}) => {
      const params = new URLSearchParams();
      params.set("limit", String(MAX_DB_RETURN));

      const cId = overrides.clienteId ?? selectedClienteId;
      const tm = overrides.time ?? filtroTime;
      const cat = overrides.categoria ?? filtroCategoria;
      const st = overrides.status ?? filtroStatus;
      const dtIni = overrides.dataInicio ?? filtroDataInicio;
      const dtFim = overrides.dataFim ?? filtroDataFim;
      const q = overrides.q ?? searchQuery;

      if (cId) params.set("clienteId", cId);
      if (tm) params.set("time", tm);
      if (cat) params.set("categoria", cat);
      if (st) params.set("status", st);
      if (dtIni) params.set("dataInicio", dtIni);
      if (dtFim) params.set("dataFim", dtFim);
      if (q && q.trim()) params.set("q", q.trim());

      return params.toString();
    },
    [
      selectedClienteId,
      filtroTime,
      filtroCategoria,
      filtroStatus,
      filtroDataInicio,
      filtroDataFim,
      searchQuery,
    ]
  );

  const aplicarRespostaListagem = useCallback((data) => {
    setUsuario(data.usuario || null);
    setCliente(data.cliente || null);
    if (data.cliente?.id) {
      setSelectedClienteId((prev) => prev || data.cliente.id);
    }
    setTimesVisiveis(
      Array.isArray(data.timesVisiveis) ? data.timesVisiveis : []
    );
    setIsRestrictedByTeam(Boolean(data.isRestrictedByTeam));
    setCategoriasDisponiveis(
      Array.isArray(data.categoriasDisponiveis)
        ? data.categoriasDisponiveis
        : []
    );
    setResumo(
      data.resumo || {
        total: 0,
        emAndamento: 0,
        concluidos: 0,
        cancelados: 0,
      }
    );
    setTickets(Array.isArray(data.tickets) ? data.tickets : []);
    setTotalEncontrados(data.totalEncontrados ?? (data.tickets || []).length);
    setCurrentPage(1);
  }, []);

  const carregarHistorico = useCallback(
    async (queryString) => {
      setLoading(true);
      try {
        const res = await apiFetch(
          `/api/tickets/cliente/historico?${queryString}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await res.json();

        if (!res.ok) {
          toast.error("Erro ao carregar histórico", {
            description:
              data?.error ||
              "Não foi possível consultar suas solicitações no momento.",
          });
          return;
        }

        aplicarRespostaListagem(data);
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível carregar o histórico de solicitações.",
        });
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, aplicarRespostaListagem]
  );

  // Carrega / reconsulta quando os filtros mudam (somente quando estiver na visão de lista)
  useEffect(() => {
    if (activeTicketId) return;
    let isMounted = true;
    const qs = buildFilterQueryString();

    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/tickets/cliente/historico?${qs}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json();
        if (!isMounted) return;

        if (!res.ok) {
          toast.error("Erro ao carregar histórico", {
            description:
              data?.error ||
              "Não foi possível consultar suas solicitações no momento.",
          });
          setLoading(false);
          return;
        }

        aplicarRespostaListagem(data);
        setLoading(false);
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description:
              "Não foi possível carregar o histórico de solicitações.",
          });
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [activeTicketId, apiFetch, buildFilterQueryString, aplicarRespostaListagem]);

  // Busca lista de clientes sob demanda (apenas para internos/admin sem cliente vinculado)
  const handleFetchClientesOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen) return;
      setLoadingClientes(true);
      try {
        const res = await apiFetch(
          "/api/tickets/cliente/historico?scope=clientes",
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await res.json();
        if (res.ok) {
          setClientesDisponiveis(data.clientesDisponiveis || []);
        }
      } catch {
        toast.error("Erro ao carregar clientes", {
          description: "Não foi possível buscar a lista de clientes.",
        });
      } finally {
        setLoadingClientes(false);
      }
    },
    [apiFetch]
  );

  const handleTrocarClienteContexto = (novoClienteId) => {
    setSelectedClienteId(novoClienteId || "");
    setFiltroTime("");
    setFiltroCategoria("");
    setFiltroStatus("");
    setSearchQuery("");
    setLoading(true);
  };

  // Abre uma solicitação na tela de tratativa + chat SSE
  const handleOpenTicket = (ticketId) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("ticket", ticketId);
    router.push(`/tickets/cliente/historico?${params.toString()}`, {
      scroll: false,
    });
  };

  // Volta para a listagem do histórico
  const handleBackToList = () => {
    setLoading(true);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("ticket");
    const qs = params.toString();
    router.push(
      qs
        ? `/tickets/cliente/historico?${qs}`
        : "/tickets/cliente/historico",
      { scroll: false }
    );
  };

  // Atualiza ticket na lista local quando houver mudança via SSE ou cancelamento
  const handleTicketUpdated = useCallback((updatedTicket) => {
    if (!updatedTicket?.id) return;
    setTickets((prev) =>
      prev.map((item) =>
        item.id === updatedTicket.id ? { ...item, ...updatedTicket } : item
      )
    );
  }, []);

  const opcoesClientesContexto = useMemo(() => {
    const base = clientesDisponiveis.map((c) => ({
      value: c.id,
      label: c.nome,
      color: c.corSistema,
    }));
    if (cliente?.id && !base.some((opt) => opt.value === cliente.id)) {
      base.unshift({
        value: cliente.id,
        label: cliente.nome,
        color: cliente.corSistema || "#3b82f6",
      });
    }
    return base;
  }, [clientesDisponiveis, cliente]);

  const opcoesTimes = useMemo(
    () =>
      timesVisiveis.map((t) => ({
        value: t,
        label: t,
      })),
    [timesVisiveis]
  );

  const opcoesCategorias = useMemo(
    () =>
      categoriasDisponiveis.map((cat) => ({
        value: cat,
        label: cat,
      })),
    [categoriasDisponiveis]
  );

  const temFiltrosAtivos = Boolean(
    searchQuery.trim() ||
      filtroTime ||
      filtroCategoria ||
      filtroStatus ||
      filtroDataInicio ||
      filtroDataFim
  );

  const handleLimparFiltros = () => {
    setSearchQuery("");
    setFiltroTime("");
    setFiltroCategoria("");
    setFiltroStatus("");
    setFiltroDataInicio("");
    setFiltroDataFim("");
  };

  // Paginação (10 por página)
  const totalPages = Math.max(1, Math.ceil(tickets.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTickets = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return tickets.slice(start, start + PAGE_SIZE);
  }, [tickets, safePage]);

  const mostrarColunaTime = Boolean(
    (cliente?.times && cliente.times.length > 0) ||
      tickets.some((t) => Boolean(t.timeCliente))
  );

  // Quando uma solicitação está aberta, exibe o ambiente completo de tratativa + Chat SSE
  if (activeTicketId) {
    return (
      <ClienteTicketChatView
        key={activeTicketId}
        ticketId={activeTicketId}
        clienteIdParam={!usuario?.isUsuarioCliente ? selectedClienteId : ""}
        onBack={handleBackToList}
        onTicketUpdated={handleTicketUpdated}
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* CABEÇALHO DA PÁGINA */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Tickets</span>
            <span>&bull;</span>
            <span>Portal do Cliente</span>
            {cliente && (
              <>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-bold normal-case tracking-normal text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: cliente.corSistema || "#3b82f6" }}
                  />
                  {cliente.nome}
                </span>
              </>
            )}
            {usuario?.isUsuarioCliente && usuario?.timeCliente && (
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300">
                <Users className="h-3 w-3" />
                Time: {usuario.timeCliente}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <History className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Histórico de Solicitações
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Acompanhe o andamento das suas solicitações, converse em tempo real
            com a equipe de atendimento e gerencie cancelamentos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Seletor de Cliente sob demanda apenas para usuários internos/admin sem cliente fixo */}
          {usuario && !usuario.isUsuarioCliente && (
            <div className="w-60">
              <SearchableSelect
                value={selectedClienteId}
                onOpenChange={handleFetchClientesOnOpen}
                loading={loadingClientes}
                onValueChange={handleTrocarClienteContexto}
                options={opcoesClientesContexto}
                placeholder="Selecione um cliente..."
                searchPlaceholder="Buscar cliente..."
                icon={Building}
                className="h-9 text-xs"
              />
            </div>
          )}

          <Button type="button" variant="outline" asChild>
            <Link href="/tickets/cliente/nova">
              <FilePlus2 className="h-4 w-4" />
              Nova Solicitação
            </Link>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => carregarHistorico(buildFilterQueryString())}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {!loading && !cliente ? (
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <AlertCircle className="h-9 w-9 text-zinc-400 mb-2.5" />
            <p className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
              {usuario && !usuario.isUsuarioCliente
                ? "Selecione um cliente no topo da página"
                : "Nenhum cliente vinculado ao seu usuário"}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
              {usuario && !usuario.isUsuarioCliente
                ? "Como você é um usuário interno, selecione um cliente acima para visualizar o histórico de solicitações dele."
                : "Seu usuário precisa estar vinculado a um cliente para consultar o histórico de solicitações."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* INDICADOR DE VISIBILIDADE ENTRE TIMES (quando configurado para o cliente) */}
          {isRestrictedByTeam && timesVisiveis.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200/80 bg-white/80 px-3.5 py-2 text-xs text-zinc-600 dark:border-zinc-800/80 dark:bg-zinc-950/80 dark:text-zinc-400"
            >
              <Eye className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Escopo de visualização de times:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {timesVisiveis.map((t) => (
                  <span
                    key={t}
                    className={cn(
                      "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                      t === usuario?.timeCliente
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                    )}
                  >
                    {t}
                    {t === usuario?.timeCliente ? " (Seu time)" : ""}
                  </span>
                ))}
              </div>
            </motion.div>
          )}

          {/* CARDS DE RESUMO (CLICÁVEIS PARA FILTRO RÁPIDO) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.02 }}
            className="grid grid-cols-2 lg:grid-cols-4 gap-3"
          >
            {[
              {
                key: "",
                label: "Total de Solicitações",
                value: resumo.total,
                icon: Ticket,
                accent: "text-zinc-700 dark:text-zinc-300",
                activeRing:
                  "border-zinc-900 dark:border-zinc-100 ring-1 ring-zinc-900/20 dark:ring-zinc-100/20",
              },
              {
                key: "em_andamento",
                label: "Em Aberto / Andamento",
                value: resumo.emAndamento,
                icon: Clock,
                accent: "text-amber-600 dark:text-amber-400",
                activeRing:
                  "border-amber-500/60 ring-1 ring-amber-500/30 bg-amber-500/5",
              },
              {
                key: "concluído",
                label: "Concluídas",
                value: resumo.concluidos,
                icon: CheckCircle2,
                accent: "text-emerald-600 dark:text-emerald-400",
                activeRing:
                  "border-emerald-500/60 ring-1 ring-emerald-500/30 bg-emerald-500/5",
              },
              {
                key: "cancelado",
                label: "Canceladas",
                value: resumo.cancelados,
                icon: Ban,
                accent: "text-red-600 dark:text-red-400",
                activeRing:
                  "border-red-500/60 ring-1 ring-red-500/30 bg-red-500/5",
              },
            ].map((card) => {
              const Icon = card.icon;
              const isSelected = filtroStatus === card.key;
              return (
                <button
                  key={card.label}
                  type="button"
                  onClick={() =>
                    setFiltroStatus((prev) =>
                      prev === card.key ? "" : card.key
                    )
                  }
                  className={cn(
                    "flex items-center justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer bg-white dark:bg-zinc-950 hover:border-zinc-300 dark:hover:border-zinc-700",
                    isSelected
                      ? card.activeRing
                      : "border-zinc-200/80 dark:border-zinc-800/80"
                  )}
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
                      {card.label}
                    </p>
                    <p className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                      {card.value}
                    </p>
                  </div>
                  <div
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900",
                      card.accent
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                </button>
              );
            })}
          </motion.div>

          {/* PAINEL DE FILTROS */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.04 }}
          >
            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-2xs">
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                    <Filter className="h-4 w-4 text-zinc-500" />
                    <span>Filtros</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                      <Input
                        type="search"
                        placeholder="Buscar por protocolo, título, cidade..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-8 h-8 text-xs"
                      />
                    </div>

                    {temFiltrosAtivos && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleLimparFiltros}
                        className="h-8 px-2.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Limpar
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-0">
                <div
                  className={cn(
                    "grid grid-cols-1 sm:grid-cols-2 gap-3",
                    timesVisiveis.length > 1
                      ? "lg:grid-cols-4"
                      : "lg:grid-cols-3"
                  )}
                >
                  {/* Filtro de Time (exibido apenas quando o usuário enxerga mais de 1 time) */}
                  {timesVisiveis.length > 1 && (
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-500">Time</Label>
                      <SearchableSelect
                        value={filtroTime}
                        onValueChange={(val) => setFiltroTime(val || "")}
                        options={opcoesTimes}
                        placeholder="Todos os times visíveis..."
                        searchPlaceholder="Buscar time..."
                        emptyMessage="Nenhum time encontrado."
                        clearOptionLabel="Todos os times visíveis"
                        clearOptionValue=""
                        allowClear
                        icon={Users}
                        className="h-9 text-xs"
                      />
                    </div>
                  )}

                  {/* Filtro de Categoria */}
                  <div className="space-y-1">
                    <Label className="text-[11px] text-zinc-500">
                      Tipo de Solicitação
                    </Label>
                    <SearchableSelect
                      value={filtroCategoria}
                      onValueChange={(val) => setFiltroCategoria(val || "")}
                      options={opcoesCategorias}
                      placeholder="Todos os tipos..."
                      searchPlaceholder="Buscar tipo..."
                      emptyMessage="Nenhum tipo encontrado."
                      clearOptionLabel="Todos os tipos"
                      clearOptionValue=""
                      allowClear
                      icon={ClipboardList}
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Filtro de Status */}
                  <div className="space-y-1">
                    <Label className="text-[11px] text-zinc-500">Status</Label>
                    <SearchableSelect
                      value={
                        filtroStatus === "em_andamento" ? "" : filtroStatus
                      }
                      onValueChange={(val) => setFiltroStatus(val || "")}
                      options={OPCOES_STATUS_CLIENTE}
                      placeholder="Todos os status..."
                      searchPlaceholder="Buscar status..."
                      emptyMessage="Nenhum status encontrado."
                      clearOptionLabel="Todos os status"
                      clearOptionValue=""
                      allowClear
                      icon={CheckCircle2}
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Filtro de Período */}
                  <div className="space-y-1">
                    <Label className="text-[11px] text-zinc-500">
                      Período (De - Para)
                    </Label>
                    <SingleMonthRangePicker
                      startDate={filtroDataInicio}
                      endDate={filtroDataFim}
                      onChangeRange={(ini, fim) => {
                        setFiltroDataInicio(ini);
                        setFiltroDataFim(fim);
                      }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* LISTAGEM DE SOLICITAÇÕES */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.06 }}
          >
            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Solicitações
                    </span>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                      Clique em uma solicitação para abrir os detalhes e o chat
                      de tratativas
                    </span>
                  </div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Encontradas: <strong>{totalEncontrados}</strong> &bull;
                    Página <strong>{safePage}</strong> de{" "}
                    <strong>{totalPages}</strong>
                  </span>
                </div>
              </CardHeader>

              <CardContent className="pt-0 space-y-4">
                {loading ? (
                  <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                    <Loader2 className="h-6 w-6 animate-spin" />
                    <span className="text-xs">
                      Carregando suas solicitações...
                    </span>
                  </div>
                ) : tickets.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800 px-4">
                    <Ticket className="h-8 w-8 text-zinc-400 mb-2" />
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Nenhuma solicitação encontrada
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
                      {temFiltrosAtivos
                        ? "Nenhuma solicitação corresponde aos filtros selecionados."
                        : "Você ainda não possui solicitações registradas. Clique em Nova Solicitação para abrir a primeira."}
                    </p>
                    {!temFiltrosAtivos && (
                      <Button
                        type="button"
                        size="sm"
                        asChild
                        className="mt-4"
                      >
                        <Link href="/tickets/cliente/nova">
                          <FilePlus2 className="h-3.5 w-3.5 mr-1.5" />
                          Abrir Nova Solicitação
                        </Link>
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-x-auto">
                      <Table>
                        <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                          <TableRow>
                            <TableHead className="whitespace-nowrap">
                              Protocolo
                            </TableHead>
                            <TableHead className="whitespace-nowrap">
                              Solicitação
                            </TableHead>
                            {mostrarColunaTime && (
                              <TableHead className="whitespace-nowrap">
                                Time
                              </TableHead>
                            )}
                            <TableHead className="whitespace-nowrap">
                              Localidade
                            </TableHead>
                            <TableHead className="whitespace-nowrap">
                              Atendimento
                            </TableHead>
                            <TableHead className="whitespace-nowrap">
                              Abertura
                            </TableHead>
                            <TableHead className="whitespace-nowrap">
                              Última Atualização
                            </TableHead>
                            <TableHead className="whitespace-nowrap">
                              Status
                            </TableHead>
                            <TableHead className="text-right whitespace-nowrap">
                              Tratativa
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedTickets.map((ticket) => (
                            <TableRow
                              key={ticket.id}
                              onClick={() => handleOpenTicket(ticket.id)}
                              className="cursor-pointer transition-colors hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60 group"
                            >
                              <TableCell className="align-middle whitespace-nowrap">
                                <div className="space-y-0.5">
                                  <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 block">
                                    {ticket.protocolo}
                                  </span>
                                  {ticket.qtdAnexos > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                                      <Paperclip className="h-2.5 w-2.5" />
                                      {ticket.qtdAnexos} anexo(s)
                                    </span>
                                  )}
                                </div>
                              </TableCell>

                              <TableCell className="align-middle">
                                <div className="space-y-0.5 max-w-xs">
                                  <p className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                    {ticket.titulo}
                                  </p>
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {ticket.solicitacaoNome}
                                    {ticket.criadoPorNome
                                      ? ` • Por ${ticket.criadoPorNome}`
                                      : ""}
                                  </p>
                                </div>
                              </TableCell>

                              {mostrarColunaTime && (
                                <TableCell className="align-middle whitespace-nowrap">
                                  {ticket.timeCliente ? (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                      <Users className="h-3 w-3 text-zinc-400" />
                                      {ticket.timeCliente}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-zinc-400">
                                      -
                                    </span>
                                  )}
                                </TableCell>
                              )}

                              <TableCell className="align-middle whitespace-nowrap">
                                <span className="text-xs text-zinc-700 dark:text-zinc-300">
                                  {ticket.cidadeUf &&
                                  ticket.cidadeUf !== "-" ? (
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin className="h-3 w-3 text-zinc-400 shrink-0" />
                                      <span>{ticket.cidadeUf}</span>
                                    </span>
                                  ) : (
                                    "-"
                                  )}
                                </span>
                              </TableCell>

                              <TableCell className="align-middle whitespace-nowrap">
                                {ticket.tratadoPorNome ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                                    <UserCheck className="h-3 w-3 text-emerald-500 shrink-0" />
                                    <span>{ticket.tratadoPorNome}</span>
                                  </span>
                                ) : (
                                  <span className="text-xs italic text-zinc-400 dark:text-zinc-500">
                                    Aguardando
                                  </span>
                                )}
                              </TableCell>

                              <TableCell className="align-middle whitespace-nowrap">
                                <span className="text-xs text-zinc-600 dark:text-zinc-400">
                                  {formatarDataHoraBr(ticket.dataAbertura)}
                                </span>
                              </TableCell>

                              <TableCell className="align-middle whitespace-nowrap">
                                <span className="text-xs text-zinc-600 dark:text-zinc-400">
                                  {ticket.ultimaAtualizacao
                                    ? formatarDataHoraBr(
                                        ticket.ultimaAtualizacao
                                      )
                                    : "-"}
                                </span>
                              </TableCell>

                              <TableCell className="align-middle whitespace-nowrap">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize whitespace-nowrap",
                                    getStatusBadgeClass(ticket.statusCliente)
                                  )}
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                  <span>{ticket.statusExibicao}</span>
                                </span>
                              </TableCell>

                              <TableCell className="align-middle text-right whitespace-nowrap">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenTicket(ticket.id);
                                  }}
                                  className="h-7 px-2.5 text-[11px] group-hover:border-emerald-500/50 group-hover:text-emerald-700 dark:group-hover:text-emerald-300"
                                >
                                  <MessageSquare className="h-3 w-3 mr-1 text-emerald-500" />
                                  Abrir Chat
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    {/* PAGINAÇÃO */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Mostrando{" "}
                        <strong>
                          {(safePage - 1) * PAGE_SIZE + 1} -{" "}
                          {Math.min(safePage * PAGE_SIZE, tickets.length)}
                        </strong>{" "}
                        de <strong>{tickets.length}</strong> solicitação(ões)
                      </span>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={safePage <= 1}
                          onClick={() =>
                            setCurrentPage((p) => Math.max(1, p - 1))
                          }
                          className="h-8 px-3 text-xs"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          Anterior
                        </Button>

                        <div className="flex items-center gap-1">
                          {Array.from(
                            { length: totalPages },
                            (_, i) => i + 1
                          ).map((pageNum) => (
                            <button
                              key={pageNum}
                              type="button"
                              onClick={() => setCurrentPage(pageNum)}
                              className={cn(
                                "flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-semibold transition-all cursor-pointer",
                                safePage === pageNum
                                  ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                              )}
                            >
                              {pageNum}
                            </button>
                          ))}
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={safePage >= totalPages}
                          onClick={() =>
                            setCurrentPage((p) => Math.min(totalPages, p + 1))
                          }
                          className="h-8 px-3 text-xs"
                        >
                          Próxima
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </>
      )}
    </div>
  );
}

export default function HistoricoSolicitacoesClientePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-zinc-500 dark:text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-xs">Carregando histórico de solicitações...</span>
        </div>
      }
    >
      <HistoricoSolicitacoesClienteContent />
    </Suspense>
  );
}
