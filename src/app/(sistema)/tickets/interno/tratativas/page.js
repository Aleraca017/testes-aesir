"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Ticket,
  Search,
  RefreshCw,
  Loader2,
  Building,
  Users,
  ClipboardList,
  MapPin,
  Calendar,
  Eye,
  EyeOff,
  SlidersHorizontal,
  RotateCcw,
  ArrowRight,
  X,
  Filter,
  FileQuestion,
  UserCheck,
  UserX,
  CheckCircle2,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  Paperclip,
  ExternalLink,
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
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
import { resolveTicketStatusDisplay } from "@/lib/solicitacao-trilha";
import { normalizeTicketAnalistas } from "@/lib/ticket-analistas";

const DEFAULT_COLUMNS = [
  { id: "id", label: "ID", visible: true },
  { id: "cliente", label: "Cliente", visible: true },
  { id: "titulo", label: "Título", visible: true },
  { id: "cidadeUf", label: "Cidade - UF", visible: true },
  { id: "tratadoPor", label: "Tratado por", visible: true },
  { id: "dataAbertura", label: "Data de abertura", visible: true },
  { id: "ultimaAtualizacao", label: "Última atualização", visible: true },
  { id: "status", label: "Status", visible: true },
];

const COLUMNS_STORAGE_KEY = "aesir_tratativas_columns_v1";
const PAGE_SIZE = 10;
const MAX_DB_RETURN = 20;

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

function formatarStatusExibicao(ticket) {
  return resolveTicketStatusDisplay(ticket).label;
}

function getStatusBadgeStyle(ticket) {
  return resolveTicketStatusDisplay(ticket).className;
}

/**
 * Calendário De-Para de Uma Folha Só com Presets Rápidos (Radio)
 */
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
      const ymd = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ day: d, ymd });
    }
    return cells;
  }, [year, month]);

  const handleDayClick = (ymd) => {
    setPresetRadio("custom");
    if (!startDate || (startDate && endDate)) {
      onChangeRange(ymd, "");
    } else {
      if (ymd < startDate) {
        onChangeRange(ymd, startDate);
      } else {
        onChangeRange(startDate, ymd);
      }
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
            {/* Opções Rápidas em formato Radio */}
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
                      name="periodo-preset-radio"
                      checked={checked}
                      onChange={() => handleSelectPresetRadio(preset.id)}
                      className="h-3 w-3 accent-zinc-900 dark:accent-zinc-100"
                    />
                    <span className="truncate">{preset.label}</span>
                  </label>
                );
              })}
            </div>

            {/* Cabeçalho da Folha Única do Calendário */}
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

            {/* Grade de Dias da Semana (Folha Única) */}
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

            {/* Resumo De - Para no Rodapé do Calendário */}
            <div className="flex items-center justify-between border-t border-zinc-200/80 pt-2.5 text-[11px] dark:border-zinc-800">
              <div className="text-zinc-500 dark:text-zinc-400">
                {startDate ? (
                  <span>
                    De: <strong className="text-zinc-900 dark:text-zinc-100">{formatYmdBr(startDate)}</strong>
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

export default function TratativasTicketsInternoPage() {
  const router = useRouter();
  const { apiFetch } = useApiAuth();

  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState([]);
  const [totalEncontrados, setTotalEncontrados] = useState(0);
  const [usuarioContexto, setUsuarioContexto] = useState(null);

  // Paginação (10 itens por página, até 20 retornados do banco)
  const [currentPage, setCurrentPage] = useState(1);

  // Opções de filtros buscadas sob demanda
  const [clientesDiretoria, setClientesDiretoria] = useState([]);
  const [loadingClientesFiltro, setLoadingClientesFiltro] = useState(false);
  const [categoriasCatalogo, setCategoriasCatalogo] = useState([]);
  const [loadingCategoriasFiltro, setLoadingCategoriasFiltro] = useState(false);
  const [analistasCatalogo, setAnalistasCatalogo] = useState([]);
  const [loadingAnalistasFiltro, setLoadingAnalistasFiltro] = useState(false);

  // Estado dos Filtros (enviados para o banco de dados)
  const [searchQuery, setSearchQuery] = useState("");
  const [filtroClienteId, setFiltroClienteId] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [filtroCidade, setFiltroCidade] = useState("");
  const [filtroTratadoPor, setFiltroTratadoPor] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");

  // Configuração de Colunas (Ordem e Visibilidade + Drag and Drop)
  const [columns, setColumns] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(COLUMNS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length === DEFAULT_COLUMNS.length) {
            return parsed;
          }
        }
      } catch {
        // fallback padrão
      }
    }
    return DEFAULT_COLUMNS;
  });
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const columnsMenuRef = useRef(null);

  // Estado do Drag and Drop de colunas (tanto no cabeçalho da tabela quanto no menu de colunas)
  const [draggedColId, setDraggedColId] = useState(null);
  const [dragOverColId, setDragOverColId] = useState(null);

  // Modal de Detalhes do Ticket
  const [selectedTicket, setSelectedTicket] = useState(null);

  useEscapeToClose(Boolean(selectedTicket), () => setSelectedTicket(null));

  // Persiste colunas no localStorage
  useEffect(() => {
    try {
      localStorage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify(columns));
    } catch {
      // ignora erro de escrita
    }
  }, [columns]);

  // Fecha o menu de colunas ao clicar fora
  useEffect(() => {
    if (!columnsMenuOpen) return;
    const handleClickOutside = (e) => {
      if (
        columnsMenuRef.current &&
        !columnsMenuRef.current.contains(e.target)
      ) {
        setColumnsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [columnsMenuOpen]);

  // Monta query string com os filtros ativos para buscar diretamente no banco de dados (limite 20)
  const buildFilterQueryString = useCallback(
    (overrides = {}) => {
      const params = new URLSearchParams();
      params.set("limit", String(MAX_DB_RETURN));

      const cId = overrides.clienteId ?? filtroClienteId;
      const cat = overrides.categoria ?? filtroCategoria;
      const cid = overrides.cidade ?? filtroCidade;
      const trat = overrides.tratadoPor ?? filtroTratadoPor;
      const st = overrides.status ?? filtroStatus;
      const dtIni = overrides.dataInicio ?? filtroDataInicio;
      const dtFim = overrides.dataFim ?? filtroDataFim;
      const q = overrides.q ?? searchQuery;

      if (cId) params.set("clienteId", cId);
      if (cat) params.set("categoria", cat);
      if (cid) params.set("cidade", cid);
      if (trat) params.set("tratadoPor", trat);
      if (st) params.set("status", st);
      if (dtIni) params.set("dataInicio", dtIni);
      if (dtFim) params.set("dataFim", dtFim);
      if (q && q.trim()) params.set("q", q.trim());

      return params.toString();
    },
    [
      filtroClienteId,
      filtroCategoria,
      filtroCidade,
      filtroTratadoPor,
      filtroStatus,
      filtroDataInicio,
      filtroDataFim,
      searchQuery,
    ]
  );

  const buscarTicketsNoBanco = useCallback(
    async (queryString) => {
      setLoading(true);
      try {
        const response = await apiFetch(
          `/api/tickets/interno/tratativas?${queryString}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();

        if (!response.ok) {
          toast.error("Erro ao carregar solicitações", {
            description:
              data.error || "Não foi possível consultar a fila de tratativas.",
          });
          setLoading(false);
          return;
        }

        setTickets(data.tickets || []);
        setTotalEncontrados(data.totalEncontrados ?? (data.tickets || []).length);
        setUsuarioContexto(data.usuario || null);
        setCurrentPage(1);
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível carregar as solicitações do banco.",
        });
      } finally {
        setLoading(false);
      }
    },
    [apiFetch]
  );

  // Dispara a busca no banco sempre que qualquer filtro for alterado (com debounce leve na busca por texto)
  useEffect(() => {
    let isMounted = true;
    const qs = buildFilterQueryString();

    const timer = setTimeout(async () => {
      try {
        const response = await apiFetch(
          `/api/tickets/interno/tratativas?${qs}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar solicitações", {
            description:
              data.error || "Não foi possível consultar a fila de tratativas.",
          });
          setLoading(false);
          return;
        }

        setTickets(data.tickets || []);
        setTotalEncontrados(data.totalEncontrados ?? (data.tickets || []).length);
        setUsuarioContexto(data.usuario || null);
        setCurrentPage(1);
        setLoading(false);
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível carregar as solicitações do banco.",
          });
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [apiFetch, buildFilterQueryString]);

  // Busca clientes da tabela 'clientes' filtrados pela diretoria do usuário logado ao clicar no select
  const handleFetchClientesDiretoriaOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen) return;
      setLoadingClientesFiltro(true);
      try {
        const response = await apiFetch(
          "/api/tickets/interno/tratativas?scope=clientes",
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (response.ok) {
          setClientesDiretoria(data.clientes || []);
        }
      } catch {
        toast.error("Erro ao carregar clientes", {
          description:
            "Não foi possível buscar a lista de clientes da sua diretoria.",
        });
      } finally {
        setLoadingClientesFiltro(false);
      }
    },
    [apiFetch]
  );

  // Busca categorias sob demanda ao clicar no filtro de Categoria
  const handleFetchCategoriasOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen) return;
      setLoadingCategoriasFiltro(true);
      try {
        const response = await apiFetch(
          "/api/tickets/interno/tratativas?scope=categorias",
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (response.ok) {
          setCategoriasCatalogo(data.categorias || []);
        }
      } catch {
        // silencioso, mantém categorias derivadas dos tickets
      } finally {
        setLoadingCategoriasFiltro(false);
      }
    },
    [apiFetch]
  );

  // Busca analistas sob demanda ao clicar no filtro de Tratado por
  const handleFetchAnalistasOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen) return;
      setLoadingAnalistasFiltro(true);
      try {
        const response = await apiFetch(
          "/api/tickets/interno/tratativas?scope=analistas",
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (response.ok) {
          setAnalistasCatalogo(data.analistas || []);
        }
      } catch {
        // silencioso
      } finally {
        setLoadingAnalistasFiltro(false);
      }
    },
    [apiFetch]
  );

  // Reorganização de Colunas via Pegar e Soltar (Drag and Drop)
  const handleReorderColumnsById = useCallback((sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setColumns((prev) => {
      const sourceIndex = prev.findIndex((c) => c.id === sourceId);
      const targetIndex = prev.findIndex((c) => c.id === targetId);
      if (sourceIndex === -1 || targetIndex === -1) return prev;

      const updated = [...prev];
      const [moved] = updated.splice(sourceIndex, 1);
      updated.splice(targetIndex, 0, moved);
      return updated;
    });
  }, []);

  const handleDragStartCol = (e, colId) => {
    setDraggedColId(colId);
    e.dataTransfer.effectAllowed = "move";
    try {
      e.dataTransfer.setData("text/plain", colId);
    } catch {
      // ignora
    }
  };

  const handleDragOverCol = (e, colId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverColId !== colId) {
      setDragOverColId(colId);
    }
  };

  const handleDropCol = (e, targetColId) => {
    e.preventDefault();
    const sourceId =
      draggedColId || e.dataTransfer.getData("text/plain") || null;
    if (sourceId && targetColId && sourceId !== targetColId) {
      handleReorderColumnsById(sourceId, targetColId);
    }
    setDraggedColId(null);
    setDragOverColId(null);
  };

  const handleDragEndCol = () => {
    setDraggedColId(null);
    setDragOverColId(null);
  };

  const handleToggleColumnVisibility = (colId) => {
    setColumns((prev) => {
      const visibleCount = prev.filter((c) => c.visible).length;
      return prev.map((c) => {
        if (c.id !== colId) return c;
        if (c.visible && visibleCount <= 1) {
          toast.info("Mantenha ao menos uma coluna visível na tabela.");
          return c;
        }
        return { ...c, visible: !c.visible };
      });
    });
  };

  const handleResetColumns = () => {
    setColumns(DEFAULT_COLUMNS);
    toast.info("Colunas restauradas para o padrão.");
  };

  const visibleColumns = useMemo(
    () => columns.filter((c) => c.visible),
    [columns]
  );

  // Opções para os selects de filtro
  const opcoesFiltroCliente = useMemo(() => {
    return clientesDiretoria.map((c) => ({
      value: c.id,
      label: c.nome,
      color: c.corSistema,
      description: c.diretoriaResponsavelNome
        ? `Diretoria: ${c.diretoriaResponsavelNome}`
        : undefined,
    }));
  }, [clientesDiretoria]);

  const opcoesFiltroCategoria = useMemo(() => {
    const setCat = new Set();
    categoriasCatalogo.forEach((c) => {
      if (c.nome) setCat.add(c.nome);
    });
    tickets.forEach((t) => {
      const cat = (t.solicitacaoNome || t.categoria || "").trim();
      if (cat) setCat.add(cat);
    });
    if (filtroCategoria) setCat.add(filtroCategoria);

    return Array.from(setCat)
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((cat) => ({ value: cat, label: cat }));
  }, [categoriasCatalogo, tickets, filtroCategoria]);

  const opcoesFiltroCidades = useMemo(() => {
    const setCid = new Set();
    tickets.forEach((t) => {
      if (t.cidadeUf && t.cidadeUf !== "-") {
        setCid.add(t.cidadeUf);
      }
    });
    if (filtroCidade && filtroCidade !== "-") {
      setCid.add(filtroCidade);
    }
    const list = Array.from(setCid)
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((cid) => ({ value: cid, label: cid }));

    list.unshift({ value: "-", label: "-" });
    return list;
  }, [tickets, filtroCidade]);

  const opcoesFiltroTratadoPor = useMemo(() => {
    const setAnalistas = new Set();
    analistasCatalogo.forEach((a) => {
      if (a.nome) setAnalistas.add(a.nome);
    });
    tickets.forEach((t) => {
      normalizeTicketAnalistas(t).forEach((a) => {
        if (a.nome) setAnalistas.add(a.nome);
      });
    });
    if (filtroTratadoPor && filtroTratadoPor !== "__nenhum__") {
      setAnalistas.add(filtroTratadoPor);
    }

    const list = Array.from(setAnalistas)
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((nome) => ({ value: nome, label: nome }));

    return [
      {
        value: "__nenhum__",
        label: "Nenhum analista dedicado",
      },
      ...list,
    ];
  }, [analistasCatalogo, tickets, filtroTratadoPor]);

  const opcoesFiltroStatus = useMemo(() => {
    const setSt = new Set([
      "pendente",
      "em tratativa",
      "em andamento",
      "concluído",
    ]);
    tickets.forEach((t) => {
      const display = formatarStatusExibicao(t);
      if (display) setSt.add(display);
    });
    if (filtroStatus) setSt.add(filtroStatus);

    return Array.from(setSt)
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((st) => ({ value: st, label: st }));
  }, [tickets, filtroStatus]);

  const temFiltrosAtivos = Boolean(
    searchQuery.trim() ||
      filtroClienteId ||
      filtroCategoria ||
      filtroCidade ||
      filtroTratadoPor ||
      filtroStatus ||
      filtroDataInicio ||
      filtroDataFim
  );

  const handleLimparFiltros = () => {
    setSearchQuery("");
    setFiltroClienteId("");
    setFiltroCategoria("");
    setFiltroCidade("");
    setFiltroTratadoPor("");
    setFiltroStatus("");
    setFiltroDataInicio("");
    setFiltroDataFim("");
  };

  // Paginação: 10 solicitações por página (de até 20 retornadas do banco)
  const totalPages = Math.max(1, Math.ceil(tickets.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTickets = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return tickets.slice(start, start + PAGE_SIZE);
  }, [tickets, safePage]);

  // Renderiza o conteúdo de cada célula da tabela de acordo com o ID da coluna
  const renderCellContent = (colId, ticket) => {
    switch (colId) {
      case "id":
        return (
          <span
            className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100"
            title={ticket.id}
          >
            {ticket.id}
          </span>
        );

      case "cliente":
        return (
          <div className="flex flex-col items-start gap-0.5">
            <div className="inline-flex items-center gap-2 font-semibold text-xs text-zinc-900 dark:text-zinc-100">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white dark:ring-zinc-900"
                style={{ backgroundColor: ticket.clienteCor || "#3b82f6" }}
              />
              <span>{ticket.clienteNome || "—"}</span>
            </div>
            {ticket.timeCliente && (
              <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                Time: {ticket.timeCliente}
              </span>
            )}
          </div>
        );

      case "titulo":
        return (
          <div className="space-y-0.5 max-w-xs">
            <p className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
              {ticket.titulo || "Sem título informado"}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {ticket.solicitacaoNome}
            </p>
          </div>
        );

      case "cidadeUf":
        return (
          <span className="text-xs text-zinc-700 dark:text-zinc-300">
            {ticket.cidadeUf && ticket.cidadeUf !== "-" ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-zinc-400 shrink-0" />
                <span>{ticket.cidadeUf}</span>
              </span>
            ) : (
              "-"
            )}
          </span>
        );

      case "tratadoPor": {
        const analistas = normalizeTicketAnalistas(ticket);
        if (analistas.length === 0) {
          return (
            <span className="inline-flex items-center gap-1.5 text-xs italic text-zinc-400 dark:text-zinc-500">
              <UserX className="h-3 w-3 shrink-0" />
              <span>Nenhum analista dedicado</span>
            </span>
          );
        }
        const visiveis = analistas.slice(0, 2);
        const restantes = analistas.length - visiveis.length;
        const todosNomes = analistas.map((a) => a.nome).join(", ");
        return (
          <div
            className="flex flex-wrap items-center gap-1 max-w-[240px]"
            title={todosNomes}
          >
            {visiveis.map((a, idx) => (
              <span
                key={a.uid || `${a.nome}_${idx}`}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <UserCheck className="h-3 w-3 text-emerald-500 shrink-0" />
                <span className="truncate max-w-[140px]">{a.nome}</span>
              </span>
            ))}
            {restantes > 0 && (
              <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                +{restantes}
              </span>
            )}
          </div>
        );
      }

      case "dataAbertura":
        return (
          <span className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
            {formatarDataHoraBr(ticket.dataAbertura)}
          </span>
        );

      case "ultimaAtualizacao":
        return (
          <span className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
            {ticket.ultimaAtualizacao
              ? formatarDataHoraBr(ticket.ultimaAtualizacao)
              : "-"}
          </span>
        );

      case "status": {
        const statusLabel = formatarStatusExibicao(ticket);
        return (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize whitespace-nowrap",
              getStatusBadgeStyle(ticket)
            )}
          >
            <span>{statusLabel}</span>
          </span>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* CABEÇALHO DA PÁGINA */}
      <motion.div
        data-tour="tratativas-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Tickets</span>
            <span>&bull;</span>
            <span>Operação Interna</span>
            {usuarioContexto?.diretoriaNome && (
              <>
                <span>&bull;</span>
                <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-bold normal-case tracking-normal text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                  Diretoria: {usuarioContexto.diretoriaNome}
                </span>
              </>
            )}
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Ticket className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Fila de Tratativas de Solicitações
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Arraste as colunas para reorganizá-las, filtre diretamente no banco de dados e clique em um ticket para abrir seus detalhes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Menu Popover de Colunas (Pegar e Soltar + Ocultar/Exibir) */}
          <div
            ref={columnsMenuRef}
            data-tour="tratativas-colunas"
            className="relative"
          >
            <Button
              type="button"
              variant="outline"
              onClick={() => setColumnsMenuOpen((prev) => !prev)}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Colunas ({visibleColumns.length}/{columns.length})
            </Button>

            <AnimatePresence>
              {columnsMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border border-zinc-200 bg-white p-3.5 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-zinc-200/80 pb-2.5 dark:border-zinc-800">
                    <div>
                      <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        Configurar Colunas
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Segure e arraste para reordenar ou clique no olho para ocultar/exibir.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetColumns}
                      title="Restaurar padrão"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Padrão
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                    {columns.map((col) => {
                      const isDragging = draggedColId === col.id;
                      const isDragOver =
                        dragOverColId === col.id && draggedColId !== col.id;

                      return (
                        <div
                          key={col.id}
                          draggable
                          onDragStart={(e) => handleDragStartCol(e, col.id)}
                          onDragOver={(e) => handleDragOverCol(e, col.id)}
                          onDrop={(e) => handleDropCol(e, col.id)}
                          onDragEnd={handleDragEndCol}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition-all cursor-grab active:cursor-grabbing select-none",
                            isDragging && "opacity-45 scale-98",
                            isDragOver &&
                              "border-zinc-900 ring-1 ring-zinc-900 dark:border-zinc-100 dark:ring-zinc-100",
                            col.visible
                              ? "border-zinc-200 bg-zinc-50/70 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-100"
                              : "border-zinc-200/50 bg-zinc-100/40 text-zinc-400 dark:border-zinc-800/50 dark:bg-zinc-900/30 dark:text-zinc-500"
                          )}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                            <span className="truncate font-medium">
                              {col.label}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleColumnVisibility(col.id)}
                            title={
                              col.visible ? "Ocultar coluna" : "Exibir coluna"
                            }
                            className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            {col.visible ? (
                              <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => buscarTicketsNoBanco(buildFilterQueryString())}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* PAINEL DE FILTROS (CONSULTA DIRETA NO BANCO DE DADOS) */}
      <motion.div
        data-tour="tratativas-filtros"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.03 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-2xs">
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                <Filter className="h-4 w-4 text-zinc-500" />
                <span>Filtros de Busca no Banco</span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar por ID, título, cliente..."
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              {/* 1. Cliente (buscando da tabela de cliente filtrada pela diretoria do usuário logado) */}
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-500">Cliente</Label>
                <SearchableSelect
                  value={filtroClienteId}
                  onOpenChange={handleFetchClientesDiretoriaOnOpen}
                  loading={loadingClientesFiltro}
                  onValueChange={(val) => setFiltroClienteId(val || "")}
                  options={opcoesFiltroCliente}
                  placeholder="Selecione um cliente..."
                  searchPlaceholder="Buscar cliente da diretoria..."
                  emptyMessage="Nenhum cliente encontrado."
                  clearOptionLabel="Todos os clientes"
                  clearOptionValue=""
                  allowClear
                  icon={Building}
                  className="h-9 text-xs"
                />
              </div>

              {/* 2. Categoria */}
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-500">Categoria</Label>
                <SearchableSelect
                  value={filtroCategoria}
                  onOpenChange={handleFetchCategoriasOnOpen}
                  loading={loadingCategoriasFiltro}
                  onValueChange={(val) => setFiltroCategoria(val || "")}
                  options={opcoesFiltroCategoria}
                  placeholder="Todas as categorias..."
                  searchPlaceholder="Buscar categoria..."
                  emptyMessage="Nenhuma categoria encontrada."
                  clearOptionLabel="Todas as categorias"
                  clearOptionValue=""
                  allowClear
                  icon={ClipboardList}
                  className="h-9 text-xs"
                />
              </div>

              {/* 3. Cidades (se houver, se não '-') */}
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-500">Cidades</Label>
                <SearchableSelect
                  value={filtroCidade}
                  onValueChange={(val) => setFiltroCidade(val || "")}
                  options={opcoesFiltroCidades}
                  placeholder="Todas as cidades..."
                  searchPlaceholder="Buscar cidade - UF..."
                  emptyMessage="-"
                  clearOptionLabel="Todas as localidades"
                  clearOptionValue=""
                  allowClear
                  icon={MapPin}
                  className="h-9 text-xs"
                />
              </div>

              {/* 4. Tratado por */}
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-500">Tratado por</Label>
                <SearchableSelect
                  value={filtroTratadoPor}
                  onOpenChange={handleFetchAnalistasOnOpen}
                  loading={loadingAnalistasFiltro}
                  onValueChange={(val) => setFiltroTratadoPor(val || "")}
                  options={opcoesFiltroTratadoPor}
                  placeholder="Todos os analistas..."
                  searchPlaceholder="Buscar analista..."
                  emptyMessage="Nenhum analista encontrado."
                  clearOptionLabel="Qualquer atribuição"
                  clearOptionValue=""
                  allowClear
                  icon={Users}
                  className="h-9 text-xs"
                />
              </div>

              {/* 5. Status */}
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-500">Status</Label>
                <SearchableSelect
                  value={filtroStatus}
                  onValueChange={(val) => setFiltroStatus(val || "")}
                  options={opcoesFiltroStatus}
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

              {/* 6. Período (Calendário Radio De-Para de Uma Folha Só) */}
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

      {/* TABELA DE SOLICITAÇÕES ABERTAS (COM DRAG & DROP DE COLUNAS E PAGINAÇÃO 10 POR PÁGINA / LIMITE 20) */}
      <motion.div
        data-tour="tratativas-tabela"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.06 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Solicitações retornadas
                </span>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                  Arraste o topo das colunas para reordenar
                </span>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Retornadas: <strong>{tickets.length}</strong> (limite máx.{" "}
                {MAX_DB_RETURN}) &bull; Página <strong>{safePage}</strong> de{" "}
                <strong>{totalPages}</strong>
                {totalEncontrados > MAX_DB_RETURN && (
                  <span className="ml-1 text-[11px] text-zinc-400">
                    ({totalEncontrados} no total)
                  </span>
                )}
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0 space-y-4">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">
                  Consultando solicitações no banco de dados...
                </span>
              </div>
            ) : tickets.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <Ticket className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhuma solicitação encontrada
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {temFiltrosAtivos
                    ? "Nenhum registro no banco corresponde aos filtros selecionados."
                    : "Ainda não há solicitações abertas na fila de tratativas."}
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                      <TableRow>
                        {visibleColumns.map((col) => {
                          const isDragging = draggedColId === col.id;
                          const isDragOver =
                            dragOverColId === col.id && draggedColId !== col.id;

                          return (
                            <TableHead
                              key={col.id}
                              draggable
                              onDragStart={(e) => handleDragStartCol(e, col.id)}
                              onDragOver={(e) => handleDragOverCol(e, col.id)}
                              onDrop={(e) => handleDropCol(e, col.id)}
                              onDragEnd={handleDragEndCol}
                              title="Segure e arraste para mover esta coluna"
                              className={cn(
                                "whitespace-nowrap select-none cursor-grab active:cursor-grabbing transition-all",
                                isDragging && "opacity-40",
                                isDragOver &&
                                  "bg-zinc-200/90 dark:bg-zinc-800 border-x-2 border-zinc-900 dark:border-zinc-100"
                              )}
                            >
                              <div className="inline-flex items-center gap-1.5">
                                <GripVertical className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                <span>{col.label}</span>
                              </div>
                            </TableHead>
                          );
                        })}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedTickets.map((ticket) => (
                        <TableRow
                          key={ticket.id}
                          onClick={() => setSelectedTicket(ticket)}
                          className="cursor-pointer transition-colors hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60"
                        >
                          {visibleColumns.map((col) => (
                            <TableCell key={col.id} className="align-middle">
                              {renderCellContent(col.id, ticket)}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* CONTROLES DE PAGINAÇÃO (10 POR PÁGINA, MÁXIMO 20 DO BANCO) */}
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
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="h-8 px-3 text-xs"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Anterior
                    </Button>

                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                        (pageNum) => (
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
                        )
                      )}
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

      {/* MODAL DE DETALHES DA SOLICITAÇÃO COM BOTÃO "IR PARA TRATATIVAS" */}
      <AnimatePresence>
        {selectedTicket && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setSelectedTicket(null)}
              className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            />

            {/* Conteúdo do Modal */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            >
              {/* Cabeçalho do Modal */}
              <div className="flex items-start justify-between gap-4 border-b border-zinc-200/80 p-6 dark:border-zinc-800/80">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                      ID: {selectedTicket.id}
                    </span>
                    {selectedTicket.protocolo && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                        Protocolo: {selectedTicket.protocolo}
                      </span>
                    )}
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                        getStatusBadgeStyle(selectedTicket)
                      )}
                    >
                      {formatarStatusExibicao(selectedTicket)}
                    </span>
                  </div>

                  <h2 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                    {selectedTicket.titulo || "Solicitação sem título"}
                  </h2>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Categoria / Modelo:{" "}
                    <strong className="text-zinc-800 dark:text-zinc-200">
                      {selectedTicket.solicitacaoNome}
                    </strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  aria-label="Fechar modal"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Corpo Rolável com os Dados Detalhados */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Grade de Metadados */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-zinc-500 block">
                      Cliente
                    </span>
                    <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            selectedTicket.clienteCor || "#3b82f6",
                        }}
                      />
                      <span className="truncate">
                        {selectedTicket.clienteNome}
                      </span>
                    </div>
                    {selectedTicket.timeCliente && (
                      <span className="text-[10px] text-zinc-500 block">
                        Time: {selectedTicket.timeCliente}
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <span className="text-[11px] text-zinc-500 block">
                      Cidade - UF
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedTicket.cidadeUf || "-"}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-zinc-500 block">
                      Tratado por
                    </span>
                    {(() => {
                      const analistasModal =
                        normalizeTicketAnalistas(selectedTicket);
                      if (analistasModal.length === 0) {
                        return (
                          <span className="italic font-normal text-zinc-400">
                            Nenhum analista dedicado
                          </span>
                        );
                      }
                      return (
                        <div className="flex flex-wrap gap-1">
                          {analistasModal.map((a, idx) => (
                            <span
                              key={a.uid || `${a.nome}_${idx}`}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              <UserCheck className="h-3 w-3 text-emerald-500 shrink-0" />
                              <span>{a.nome}</span>
                            </span>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="space-y-0.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                    <span className="text-[11px] text-zinc-500 block">
                      Data de abertura
                    </span>
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {formatarDataHoraBr(selectedTicket.dataAbertura)}
                    </span>
                  </div>

                  <div className="space-y-0.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                    <span className="text-[11px] text-zinc-500 block">
                      Última atualização
                    </span>
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {selectedTicket.ultimaAtualizacao
                        ? formatarDataHoraBr(selectedTicket.ultimaAtualizacao)
                        : "-"}
                    </span>
                  </div>

                  <div className="space-y-0.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                    <span className="text-[11px] text-zinc-500 block">
                      SLA / UEN / Diretoria
                    </span>
                    <span className="font-medium text-zinc-900 dark:text-zinc-100 block">
                      SLA: {selectedTicket.slaHoras}h
                      {selectedTicket.uenNome
                        ? ` • ${selectedTicket.uenNome}`
                        : ""}
                    </span>
                    {selectedTicket.diretoriaNome && (
                      <span className="text-[10px] text-zinc-500 block">
                        {selectedTicket.diretoriaNome}
                      </span>
                    )}
                  </div>

                  <div className="col-span-1 sm:col-span-3 pt-2 border-t border-zinc-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] text-zinc-500">
                        Aberto pelo solicitante:{" "}
                      </span>
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        {selectedTicket.criadoPorNome ||
                          selectedTicket.criadoPorEmail ||
                          "—"}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Respostas Preenchidas na Abertura */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <FileQuestion className="h-3.5 w-3.5" />
                    <span>
                      Questionário Preenchido (
                      {selectedTicket.respostas?.length || 0})
                    </span>
                  </div>

                  {!selectedTicket.respostas ||
                  selectedTicket.respostas.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-400 dark:border-zinc-800">
                      Nenhuma pergunta adicional registrada nesta solicitação.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedTicket.respostas.map((item, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-1"
                        >
                          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                            {idx + 1}. {item.titulo}
                          </p>
                          {item.tipoResposta === "link" && item.resposta ? (
                            <a
                              href={item.resposta}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400 break-all"
                            >
                              {item.resposta}
                            </a>
                          ) : (
                            <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap">
                              {item.resposta || "-"}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Anexos do Ticket (Firebase Storage) */}
                {Array.isArray(selectedTicket.anexos) &&
                  selectedTicket.anexos.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <Paperclip className="h-3.5 w-3.5" />
                        <span>
                          Anexos Enviados ({selectedTicket.anexos.length})
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedTicket.anexos.map((anexo, idx) => (
                          <a
                            key={idx}
                            href={anexo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 text-xs font-medium text-zinc-800 hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-200 dark:hover:bg-zinc-900 transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Paperclip className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                              <span className="truncate">{anexo.nome}</span>
                            </div>
                            <ExternalLink className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
              </div>

              {/* Rodapé do Modal com Botão "Ir para tratativas" */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-zinc-200/80 bg-zinc-50/60 p-4 px-6 dark:border-zinc-800/80 dark:bg-zinc-900/40">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedTicket(null)}
                >
                  Fechar
                </Button>

                <Button
                  type="button"
                  onClick={() => {
                    const targetId = selectedTicket.id;
                    setSelectedTicket(null);
                    router.push(`/tickets/interno/tratativas/${targetId}`);
                  }}
                >
                  <span>Ir para tratativas</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
