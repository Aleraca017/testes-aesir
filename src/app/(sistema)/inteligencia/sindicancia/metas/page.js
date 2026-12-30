"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Ban,
  BarChart3,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  History,
  Loader2,
  MapPin,
  MessageSquarePlus,
  PauseCircle,
  PieChart,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Target,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  User,
  UserCheck,
  Users,
  X,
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
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  isCampoStatus,
  isCanceladoStatus,
  isFinalizadoStatus,
  isPendenteStatus,
  isSuspensoStatus,
} from "@/lib/sindicancia-tratar";
import {
  CRITICA_PENALIDADE_VALOR,
  ELOGIO_BONUS_VALOR,
  META_RECEBIMENTO_VALOR_BASE,
  META_SAUDE_ALVO_PCT,
  META_SAUDE_VALOR_BASE,
  buildSelectableMonths,
  formatMonthLabel,
  getCurrentBrtMonthKey,
  roundHalfDown,
  roundTwo,
  shiftMonthKey,
} from "@/lib/sindicancia-metas";

const API_METAS = "/api/inteligencia/sindicancia/metas";
const METAS_CACHE_KEY = "aesir_sindicancia_metas_cache_v2";
const METAS_CACHE_TTL_MS = 5 * 60 * 1000;
const METAS_MAX_CACHED_MONTHS = 4;
const PAGE_SIZE = 20;

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatBrl(value) {
  const num = Number(value);
  return brlFormatter.format(Number.isFinite(num) ? num : 0);
}

function formatSignedBrl(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return formatBrl(0);
  return num > 0 ? `+${formatBrl(num)}` : formatBrl(num);
}

function formatBrDate(iso) {
  if (!iso) return "—";
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "—";
    return dt.toLocaleDateString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function formatBrDateTime(iso) {
  if (!iso) return "—";
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "—";
    return dt.toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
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

function formatOccurrenceDate(raw) {
  if (!raw || typeof raw !== "string") return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return raw;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

const CALENDAR_WEEK_DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CALENDAR_MONTHS_PT = [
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

function toIsoDateKey(year, monthIndex, day) {
  return `${String(year).padStart(4, "0")}-${String(monthIndex + 1).padStart(
    2,
    "0"
  )}-${String(day).padStart(2, "0")}`;
}

function parseIsoDateKey(raw) {
  if (typeof raw !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const monthIndex = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  const dt = new Date(year, monthIndex, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== monthIndex ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return { year, monthIndex, day };
}

function getCalendarInitialView(value, defaultMonthKey) {
  const parsedVal = parseIsoDateKey(value);
  if (parsedVal) {
    return { year: parsedVal.year, monthIndex: parsedVal.monthIndex };
  }
  if (typeof defaultMonthKey === "string") {
    const match = /^(\d{4})-(\d{2})$/.exec(defaultMonthKey.trim());
    if (match) {
      const y = Number.parseInt(match[1], 10);
      const m = Number.parseInt(match[2], 10) - 1;
      if (m >= 0 && m <= 11) {
        return { year: y, monthIndex: m };
      }
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

function FeedbackDatePicker({
  id,
  value,
  defaultMonthKey,
  onChange,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const initialView = getCalendarInitialView(value, defaultMonthKey);
  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.monthIndex);
  const containerRef = useRef(null);

  const hojeKey = useMemo(() => {
    const d = new Date();
    return toIsoDateKey(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);

  useEffect(() => {
    if (!open) return;
    function handleOutside(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
    };
  }, [open]);

  const cells = useMemo(() => {
    const firstWeekDay = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevLastDay = new Date(viewYear, viewMonth, 0).getDate();

    const list = [];
    for (let i = firstWeekDay - 1; i >= 0; i--) {
      const day = prevLastDay - i;
      const dt = new Date(viewYear, viewMonth - 1, day);
      list.push({
        isCurrentMonth: false,
        day,
        dateKey: toIsoDateKey(dt.getFullYear(), dt.getMonth(), day),
      });
    }

    for (let day = 1; day <= totalDays; day++) {
      list.push({
        isCurrentMonth: true,
        day,
        dateKey: toIsoDateKey(viewYear, viewMonth, day),
      });
    }

    const rem = list.length % 7;
    if (rem !== 0) {
      for (let i = 1; i <= 7 - rem; i++) {
        const dt = new Date(viewYear, viewMonth + 1, i);
        list.push({
          isCurrentMonth: false,
          day: i,
          dateKey: toIsoDateKey(dt.getFullYear(), dt.getMonth(), i),
        });
      }
    }

    return list;
  }, [viewYear, viewMonth]);

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      if (prev) return false;
      const nextView = getCalendarInitialView(value, defaultMonthKey);
      setViewYear(nextView.year);
      setViewMonth(nextView.monthIndex);
      return true;
    });
  };

  const navigateMonth = (delta) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleSelectDay = (dateKey) => {
    onChange?.(dateKey);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-expanded={open}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-900 shadow-2xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer",
          open && "ring-2 ring-red-500 border-red-500/40"
        )}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
          {value ? (
            <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {formatOccurrenceDate(value)}
            </span>
          ) : (
            <span className="text-zinc-400 dark:text-zinc-500">
              Selecionar data...
            </span>
          )}
        </span>

        <span className="flex items-center gap-1 shrink-0 text-zinc-400">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              title="Limpar data"
              onClick={(e) => {
                e.stopPropagation();
                onChange?.("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange?.("");
                }
              }}
              className="rounded p-0.5 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
            >
              <X className="h-3 w-3" />
            </span>
          )}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-150",
              open && "rotate-180 text-red-600 dark:text-red-400"
            )}
          />
        </span>
      </button>

      <AnimatePresence>
        {open && !disabled && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className="absolute left-0 top-full z-50 mt-1.5 w-[292px] max-w-[calc(100vw-3rem)] rounded-xl border border-zinc-200 bg-white/98 p-3 shadow-2xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/98 space-y-2.5"
          >
            {/* Atalhos rápidos */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleSelectDay(hojeKey)}
                  className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                >
                  Hoje
                </button>
                {defaultMonthKey && (
                  <button
                    type="button"
                    onClick={() => handleSelectDay(`${defaultMonthKey}-01`)}
                    className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                  >
                    1º dia do mês
                  </button>
                )}
              </div>

              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange?.("");
                    setOpen(false);
                  }}
                  className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 transition-colors cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>

            {/* Navegação de mês/ano */}
            <div className="flex items-center justify-between rounded-lg border border-zinc-200/80 bg-zinc-50/80 px-1.5 py-1 dark:border-zinc-800 dark:bg-zinc-900/70">
              <button
                type="button"
                onClick={() => navigateMonth(-1)}
                aria-label="Mês anterior"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-red-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {CALENDAR_MONTHS_PT[viewMonth]} de {viewYear}
              </span>
              <button
                type="button"
                onClick={() => navigateMonth(1)}
                aria-label="Próximo mês"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-red-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Dias da semana e grade */}
            <div className="space-y-1">
              <div className="grid grid-cols-7 gap-0.5 text-center">
                {CALENDAR_WEEK_DAYS.map((d) => (
                  <div
                    key={d}
                    className="py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500"
                  >
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-0.5">
                {cells.map((cell) => {
                  const isSelected = value === cell.dateKey;
                  const isToday = cell.dateKey === hojeKey;

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => handleSelectDay(cell.dateKey)}
                      className={cn(
                        "flex h-8 w-full items-center justify-center rounded-lg text-xs font-medium transition-colors cursor-pointer",
                        isSelected
                          ? "bg-red-600 text-white font-semibold shadow-xs hover:bg-red-700"
                          : cell.isCurrentMonth
                          ? "text-zinc-800 hover:bg-red-500/10 hover:text-red-700 dark:text-zinc-200 dark:hover:bg-red-500/15 dark:hover:text-red-300"
                          : "text-zinc-400 hover:bg-zinc-100 dark:text-zinc-600 dark:hover:bg-zinc-900",
                        isToday &&
                          !isSelected &&
                          "ring-1 ring-red-500/50 font-semibold"
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function getDisplayStatusLabel(item) {
  if (!item) return "—";
  if (isFinalizadoStatus(item.status)) {
    return item.entregueNoPrazo === false
      ? "Finalizado fora do prazo"
      : "Finalizado no prazo";
  }
  if (isCanceladoStatus(item.status)) return "Cancelado";
  if (isPendenteStatus(item.status)) return "PENDENTE";
  return (item.status || "PENDENTE").toUpperCase();
}

function getStatusBadgeClasses(item) {
  if (!item) return "";
  if (isFinalizadoStatus(item.status)) {
    return item.entregueNoPrazo === false
      ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (isCanceladoStatus(item.status)) {
    return "border-zinc-400/40 bg-zinc-500/10 text-zinc-700 dark:border-zinc-600 dark:text-zinc-300";
  }
  if (isSuspensoStatus(item.status)) {
    return "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300";
  }
  if (isCampoStatus(item.status)) {
    return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300";
  }
  if (isPendenteStatus(item.status)) {
    return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }
  return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300";
}

function getPrazoBadge(item) {
  if (!item) return { label: "—", cls: "text-zinc-500" };
  if (isCanceladoStatus(item.status)) {
    return {
      label: "Cancelada",
      cls: "text-zinc-500 dark:text-zinc-400",
    };
  }
  if (isFinalizadoStatus(item.status)) {
    return item.entregueNoPrazo === false
      ? {
          label: "Entregue fora do prazo",
          cls: "text-red-600 dark:text-red-400 font-semibold",
        }
      : {
          label: "Entregue no prazo",
          cls: "text-emerald-600 dark:text-emerald-400 font-semibold",
        };
  }
  if (isSuspensoStatus(item.status)) {
    const dias = item.diasSuspensaoAtual || 0;
    return {
      label: dias > 0 ? `Pausado (${dias}d)` : "Prazo pausado",
      cls: "text-purple-600 dark:text-purple-400",
    };
  }
  const rest = item.diasRestantes;
  if (typeof rest !== "number") {
    return { label: "—", cls: "text-zinc-500" };
  }
  if (rest < 0) {
    const abs = Math.abs(rest);
    return {
      label: `Atrasada ${abs} ${abs === 1 ? "dia" : "dias"}`,
      cls: "text-red-600 dark:text-red-400 font-semibold",
    };
  }
  if (rest === 0) {
    return {
      label: "Vence hoje",
      cls: "text-amber-600 dark:text-amber-400 font-semibold",
    };
  }
  return {
    label: `Restam ${rest} ${rest === 1 ? "dia" : "dias"}`,
    cls: "text-emerald-600 dark:text-emerald-400",
  };
}

function readMonthCache(monthKey) {
  if (typeof window === "undefined" || !monthKey) return null;
  try {
    const raw = sessionStorage.getItem(METAS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const entry = parsed[monthKey];
    if (
      !entry ||
      typeof entry !== "object" ||
      typeof entry.cachedAt !== "number" ||
      !entry.data
    ) {
      return null;
    }
    if (Date.now() - entry.cachedAt > METAS_CACHE_TTL_MS) {
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

function writeMonthCache(monthKey, data) {
  if (typeof window === "undefined" || !monthKey || !data) return;
  try {
    const raw = sessionStorage.getItem(METAS_CACHE_KEY);
    let store = {};
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        store = parsed;
      }
    }
    store[monthKey] = {
      cachedAt: Date.now(),
      data,
    };

    const keysByTime = Object.entries(store).sort(
      (a, b) => (b[1]?.cachedAt || 0) - (a[1]?.cachedAt || 0)
    );
    const trimmedStore = {};
    for (const [k, v] of keysByTime.slice(0, METAS_MAX_CACHED_MONTHS)) {
      trimmedStore[k] = v;
    }
    sessionStorage.setItem(METAS_CACHE_KEY, JSON.stringify(trimmedStore));
  } catch {
    // ignora erro de armazenamento
  }
}

function recalculateDataWithFeedbacks(prevData, nextFeedbacks) {
  if (!prevData) return prevData;
  let elogiosCount = 0;
  let criticasCount = 0;
  for (const fb of nextFeedbacks) {
    if (fb?.tipo === "elogio") elogiosCount += 1;
    else if (fb?.tipo === "critica") criticasCount += 1;
  }
  const valorElogios = roundTwo(elogiosCount * ELOGIO_BONUS_VALOR);
  const valorCriticas = roundTwo(criticasCount * CRITICA_PENALIDADE_VALOR);
  const saldo = roundTwo(valorElogios + valorCriticas);
  const valorRecebimento = Number(prevData?.recebimento?.valorApurado || 0);
  const valorSaude = Number(prevData?.entrega?.valorApurado || 0);
  const valorTotal = roundTwo(valorRecebimento + valorSaude + saldo);

  return {
    ...prevData,
    feedbacks: nextFeedbacks,
    feedbacksResumo: {
      ...prevData.feedbacksResumo,
      elogiosCount,
      criticasCount,
      valorElogios,
      valorCriticas,
      saldo,
    },
    consolidado: {
      ...prevData.consolidado,
      valorRecebimento,
      valorSaude,
      saldoElogiosCriticas: saldo,
      valorTotal,
    },
  };
}

export default function MetasSindicanciasPage() {
  const { apiFetch } = useApiAuth();

  const [mesAtual, setMesAtual] = useState(() => getCurrentBrtMonthKey());
  const [selectedMes, setSelectedMes] = useState(() => getCurrentBrtMonthKey());
  const [metasData, setMetasData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Abas do painel analítico ("analista" | "cliente")
  const [breakdownTab, setBreakdownTab] = useState("analista");

  // Filtros da tabela de casos fora de saúde
  const [foraSearch, setForaSearch] = useState("");

  // Filtros e paginação da visão geral do mês
  const [geralFilter, setGeralFilter] = useState("todos"); // "todos" | "saudavel" | "fora_prazo" | "em_aberto" | "suspensa" | "finalizada" | "cancelada"
  const [geralSearch, setGeralSearch] = useState("");
  const [geralAnalista, setGeralAnalista] = useState("");
  const [geralCliente, setGeralCliente] = useState("");
  const [geralPage, setGeralPage] = useState(1);

  // Sheet de detalhes da sindicância
  const [detailItem, setDetailItem] = useState(null);

  // Sheet de cadastro de Elogio / Crítica (permissão gerenciar_metas_sind)
  const [feedbackSheetOpen, setFeedbackSheetOpen] = useState(false);
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [deletingFeedbackId, setDeletingFeedbackId] = useState(null);
  const [fbForm, setFbForm] = useState({
    tipo: "elogio",
    dataOcorrencia: "",
    clienteNome: "",
    analistaNome: "",
    numeroSindicancia: "",
    descricao: "",
  });

  const requestSeqRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  const podeGerenciarMetas = Boolean(
    metasData?.minhasPermissoes?.gerenciar_metas_sind
  );

  const loadMonthMetas = useCallback(
    async (targetMes, { force = false, silent = false } = {}) => {
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      if (!force) {
        const cached = readMonthCache(targetMes);
        if (cached) {
          await Promise.resolve();
          if (requestSeqRef.current !== seq) return;
          setMetasData(cached);
          if (cached.mesAtual) setMesAtual(cached.mesAtual);
          setLoading(false);
          setRefreshing(false);
          return;
        }
      }

      if (silent) setRefreshing(true);
      else setLoading(true);

      try {
        const response = await apiFetch(
          `${API_METAS}?mes=${encodeURIComponent(targetMes)}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json().catch(() => ({}));
        if (requestSeqRef.current !== seq) return;

        if (!response.ok) {
          toast.error("Erro ao carregar metas", {
            description:
              data?.error ||
              "Não foi possível consultar as metas de sindicâncias.",
          });
          return;
        }

        setMetasData(data);
        if (data?.mesAtual) setMesAtual(data.mesAtual);
        writeMonthCache(targetMes, data);
      } catch {
        if (requestSeqRef.current === seq) {
          toast.error("Falha de conexão", {
            description: "Não foi possível comunicar com o servidor.",
          });
        }
      } finally {
        if (requestSeqRef.current === seq) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    let active = true;

    async function init() {
      await Promise.resolve();
      if (!active) return;
      await loadMonthMetas(selectedMes, { silent: hasLoadedOnceRef.current });
      hasLoadedOnceRef.current = true;
    }

    init();
    return () => {
      active = false;
    };
  }, [selectedMes, loadMonthMetas]);

  const handleSelectMonth = useCallback((nextMes) => {
    if (!nextMes) return;
    setSelectedMes(nextMes);
    setForaSearch("");
    setGeralFilter("todos");
    setGeralSearch("");
    setGeralAnalista("");
    setGeralCliente("");
    setGeralPage(1);
  }, []);

  const selectableMonths = useMemo(() => {
    const base = buildSelectableMonths(mesAtual, 24);
    if (!base.some((m) => m.key === selectedMes)) {
      base.push({
        key: selectedMes,
        label: formatMonthLabel(selectedMes),
        labelShort: formatMonthLabel(selectedMes, { short: true }),
        isCurrent: selectedMes === mesAtual,
      });
    }
    return base.map((m) => ({
      value: m.key,
      label: m.isCurrent ? `${m.label} (Atual)` : m.label,
      description: m.key,
      icon: Calendar,
    }));
  }, [mesAtual, selectedMes]);

  const prevMonthKey = useMemo(
    () => shiftMonthKey(selectedMes, -1),
    [selectedMes]
  );
  const nextMonthKey = useMemo(
    () => shiftMonthKey(selectedMes, 1),
    [selectedMes]
  );
  const canGoNextMonth = Boolean(nextMonthKey && nextMonthKey <= mesAtual);

  // Opções dinâmicas de Clientes e Analistas do mês para sugestão no formulário de feedback e filtros
  const clienteOptions = useMemo(() => {
    const set = new Set();
    for (const s of metasData?.sindicanciasMes || []) {
      if (s.nomeCliente && s.nomeCliente !== "Não informado") {
        set.add(s.nomeCliente);
      }
    }
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((nome) => ({ value: nome, label: nome }));
  }, [metasData?.sindicanciasMes]);

  const analistaOptions = useMemo(() => {
    const set = new Set();
    for (const s of metasData?.sindicanciasMes || []) {
      if (s.nomeAnalista) set.add(s.nomeAnalista);
    }
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((nome) => ({ value: nome, label: nome }));
  }, [metasData?.sindicanciasMes]);

  const foraSaudeFiltered = useMemo(() => {
    const list = metasData?.foraSaudeItens || [];
    const q = foraSearch.trim().toLocaleLowerCase("pt-BR");
    if (!q) return list;
    return list.filter((item) => {
      const text = [
        item.numeroSindicancia,
        item.nomeCliente,
        item.nomeAnalista,
        item.agenteNome,
        item.placa,
        item.nomeTipoSindicancia,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("pt-BR");
      return text.includes(q);
    });
  }, [metasData?.foraSaudeItens, foraSearch]);

  const geralFiltered = useMemo(() => {
    const list = metasData?.sindicanciasMes || [];
    const q = geralSearch.trim().toLocaleLowerCase("pt-BR");

    return list.filter((item) => {
      if (geralFilter === "saudavel" && item.saudeStatus !== "saudavel") {
        return false;
      }
      if (geralFilter === "fora_prazo" && item.saudeStatus !== "fora_prazo") {
        return false;
      }
      if (
        geralFilter === "em_aberto" &&
        (isFinalizadoStatus(item.status) ||
          isCanceladoStatus(item.status) ||
          isSuspensoStatus(item.status))
      ) {
        return false;
      }
      if (geralFilter === "suspensa" && !isSuspensoStatus(item.status)) {
        return false;
      }
      if (geralFilter === "finalizada" && !isFinalizadoStatus(item.status)) {
        return false;
      }
      if (geralFilter === "cancelada" && !isCanceladoStatus(item.status)) {
        return false;
      }

      if (geralAnalista) {
        const ana = item.nomeAnalista?.trim() || "Não atribuído";
        if (ana !== geralAnalista) return false;
      }

      if (geralCliente) {
        const cli = item.nomeCliente?.trim() || "Não informado";
        if (cli !== geralCliente) return false;
      }

      if (!q) return true;
      const hay = [
        item.numeroSindicancia,
        item.nomeCliente,
        item.nomeAnalista,
        item.agenteNome,
        item.placa,
        item.nomeTipoSindicancia,
        item.nomeTipoVeiculo,
        item.cidade,
        item.estado,
        getDisplayStatusLabel(item),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("pt-BR");
      return hay.includes(q);
    });
  }, [
    metasData?.sindicanciasMes,
    geralFilter,
    geralAnalista,
    geralCliente,
    geralSearch,
  ]);

  const geralTotalPages = Math.max(
    1,
    Math.ceil(geralFiltered.length / PAGE_SIZE)
  );
  const safeGeralPage = Math.min(geralPage, geralTotalPages);
  const geralPaginated = useMemo(() => {
    const start = (safeGeralPage - 1) * PAGE_SIZE;
    return geralFiltered.slice(start, start + PAGE_SIZE);
  }, [geralFiltered, safeGeralPage]);

  const openNewFeedbackSheet = useCallback(
    (defaultTipo = "elogio") => {
      if (!podeGerenciarMetas) return;
      const todayKey = getCurrentBrtMonthKey();
      let defaultDate = `${selectedMes}-01`;
      if (selectedMes === todayKey) {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, "0");
        defaultDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
          now.getDate()
        )}`;
      }
      setFbForm({
        tipo: defaultTipo,
        dataOcorrencia: defaultDate,
        clienteNome: "",
        analistaNome: "",
        numeroSindicancia: "",
        descricao: "",
      });
      setFeedbackSheetOpen(true);
    },
    [podeGerenciarMetas, selectedMes]
  );

  const handleSaveFeedback = async (e) => {
    e?.preventDefault?.();
    if (!podeGerenciarMetas) return;

    const descTrim = fbForm.descricao.trim();
    if (descTrim.length < 3) {
      toast.warning("Descrição obrigatória", {
        description: "Informe os detalhes do elogio ou crítica.",
      });
      return;
    }

    setSavingFeedback(true);
    try {
      const response = await apiFetch(API_METAS, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mes: selectedMes,
          tipo: fbForm.tipo,
          dataOcorrencia: fbForm.dataOcorrencia || "",
          clienteNome: fbForm.clienteNome.trim(),
          analistaNome: fbForm.analistaNome.trim(),
          numeroSindicancia: fbForm.numeroSindicancia.trim() || null,
          descricao: descTrim,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Não foi possível registrar", {
          description: data?.error || "Erro ao salvar lançamento.",
        });
        return;
      }

      const created = data?.feedback;
      if (created) {
        setMetasData((prev) => {
          const nextFeedbacks = [created, ...(prev?.feedbacks || [])];
          const updated = recalculateDataWithFeedbacks(prev, nextFeedbacks);
          writeMonthCache(selectedMes, updated);
          return updated;
        });
      }

      setFeedbackSheetOpen(false);
      toast.success(
        fbForm.tipo === "elogio"
          ? "Elogio registrado (+R$ 10,00)"
          : "Crítica registrada (-R$ 10,00)"
      );
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível comunicar com o servidor.",
      });
    } finally {
      setSavingFeedback(false);
    }
  };

  const handleDeleteFeedback = async (feedbackId) => {
    if (!podeGerenciarMetas || !feedbackId) return;

    setDeletingFeedbackId(feedbackId);
    try {
      const response = await apiFetch(
        `${API_METAS}?id=${encodeURIComponent(feedbackId)}`,
        {
          method: "DELETE",
        }
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Não foi possível excluir", {
          description: data?.error || "Erro ao remover lançamento.",
        });
        return;
      }

      setMetasData((prev) => {
        const nextFeedbacks = (prev?.feedbacks || []).filter(
          (f) => f.id !== feedbackId
        );
        const updated = recalculateDataWithFeedbacks(prev, nextFeedbacks);
        writeMonthCache(selectedMes, updated);
        return updated;
      });

      toast.success("Registro removido da meta");
    } catch {
      toast.error("Falha de conexão", {
        description: "Erro ao comunicar com o servidor.",
      });
    } finally {
      setDeletingFeedbackId(null);
    }
  };

  const recebimento = metasData?.recebimento || {};
  const entrega = metasData?.entrega || {};
  const feedbacksResumo = metasData?.feedbacksResumo || {};
  const consolidado = metasData?.consolidado || {};
  const serieMensal = useMemo(
    () => metasData?.serieMensal || [],
    [metasData?.serieMensal]
  );

  const maxChartVolume = useMemo(() => {
    const vals = serieMensal.map((s) => s.recebidas || 0);
    const metaQtd = Number(recebimento?.metaQuantidade || 0);
    return Math.max(1, ...vals, Math.ceil(metaQtd));
  }, [serieMensal, recebimento?.metaQuantidade]);

  const reversedDetailHistorico = useMemo(() => {
    if (!detailItem || !Array.isArray(detailItem.historico)) return [];
    return [...detailItem.historico].reverse();
  }, [detailItem]);

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1600px] mx-auto">
      {/* Cabeçalho */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="flex flex-col gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800 xl:flex-row xl:items-center xl:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-red-600/10 dark:bg-red-500/15 border border-red-500/25 flex items-center justify-center shrink-0">
            <Target className="h-5 w-5 text-red-600 dark:text-red-400" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Metas de Sindicâncias
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Apuração mensal por recebimento (média M-3 a M-1 + 7%), saúde de
              entrega (98% no prazo) e elogios/críticas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Seletor de Mês */}
          <div
            data-tour="sindicancia-metas-mes"
            className="flex items-center gap-1.5"
          >
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={!prevMonthKey || loading}
              onClick={() => prevMonthKey && handleSelectMonth(prevMonthKey)}
              title="Mês anterior"
              className="h-10 w-10 border-zinc-200 dark:border-zinc-800 hover:border-red-500/40"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <div className="w-56">
              <SearchableSelect
                value={selectedMes}
                onValueChange={handleSelectMonth}
                options={selectableMonths}
                placeholder="Selecione o mês..."
                searchPlaceholder="Buscar mês..."
                className="h-10 text-xs"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={!canGoNextMonth || loading}
              onClick={() =>
                canGoNextMonth && nextMonthKey && handleSelectMonth(nextMonthKey)
              }
              title="Próximo mês"
              className="h-10 w-10 border-zinc-200 dark:border-zinc-800 hover:border-red-500/40"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {selectedMes !== mesAtual && (
            <Button
              type="button"
              variant="outline"
              onClick={() => handleSelectMonth(mesAtual)}
              className="h-10 border-red-500/30 bg-red-500/5 text-red-600 hover:bg-red-500/10 dark:text-red-400"
            >
              Mês atual
            </Button>
          )}

          <Link href="/inteligencia/sindicancia/tratar">
            <Button
              type="button"
              variant="outline"
              className="h-10 border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Tratar Sindicâncias
            </Button>
          </Link>

          <Button
            type="button"
            variant="outline"
            disabled={loading || refreshing}
            onClick={() =>
              loadMonthMetas(selectedMes, { force: true, silent: true })
            }
            className="h-10 border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
          >
            <RefreshCw
              className={cn("h-4 w-4 mr-2", refreshing && "animate-spin")}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {loading && !metasData ? (
        <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90">
          <CardContent className="h-64 flex flex-col items-center justify-center gap-3 text-zinc-500 dark:text-zinc-400">
            <Loader2 className="h-7 w-7 animate-spin text-red-600 dark:text-red-400" />
            <p className="text-sm">
              Carregando metas e base M-3 a M de {formatMonthLabel(selectedMes)}...
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Card Consolidado + 3 Pilares Financeiros */}
          <div
            data-tour="sindicancia-metas-pilares"
            className="grid grid-cols-1 lg:grid-cols-12 gap-4"
          >
            {/* Consolidado do Mês */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="lg:col-span-4"
            >
              <Card className="h-full border-red-500/30 bg-gradient-to-br from-red-600/[0.07] via-white to-white dark:from-red-500/[0.14] dark:via-zinc-950 dark:to-zinc-900 shadow-sm flex flex-col justify-between">
                <CardHeader className="pb-2 pt-5 px-5 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-red-600/15 border border-red-500/30 flex items-center justify-center">
                      <Award className="h-4 w-4 text-red-600 dark:text-red-400" />
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-300">
                        Bônus Consolidado
                      </p>
                      <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {metasData?.mesLabel || formatMonthLabel(selectedMes)}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-zinc-900/5 dark:bg-zinc-100/10 text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-700">
                    Ref. 100%: {formatBrl(consolidado.valorBaseMeta100 ?? 100)}
                  </span>
                </CardHeader>

                <CardContent className="px-5 pb-5 pt-2 space-y-4">
                  <div>
                    <div className="text-3xl md:text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 font-mono">
                      {formatBrl(consolidado.valorTotal)}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      Cálculo proporcional livre em cada pilar (sem teto) +
                      ajustes de elogios e críticas.
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-600 dark:text-zinc-400">
                        1. Volume de recebimento
                      </span>
                      <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatBrl(consolidado.valorRecebimento)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-600 dark:text-zinc-400">
                        2. Saúde de entrega (98%)
                      </span>
                      <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatBrl(consolidado.valorSaude)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-600 dark:text-zinc-400">
                        3. Elogios e críticas
                      </span>
                      <span
                        className={cn(
                          "font-mono font-semibold",
                          (consolidado.saldoElogiosCriticas || 0) > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : (consolidado.saldoElogiosCriticas || 0) < 0
                            ? "text-red-600 dark:text-red-400"
                            : "text-zinc-700 dark:text-zinc-300"
                        )}
                      >
                        {formatSignedBrl(consolidado.saldoElogiosCriticas)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Pilar 1: Recebimento */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.04 }}
              className="lg:col-span-3"
            >
              <Card className="h-full border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm flex flex-col justify-between">
                <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                      <TrendingUp className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    </div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                      Recebimento
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Base {formatBrl(META_RECEBIMENTO_VALOR_BASE)}
                  </span>
                </CardHeader>

                <CardContent className="px-4 pb-4 pt-1 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl font-bold font-mono text-zinc-900 dark:text-zinc-50">
                      {formatBrl(recebimento.valorApurado)}
                    </span>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-xs font-bold font-mono border",
                        (recebimento.percentualAtingido || 0) >= 100
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      )}
                    >
                      {Number(recebimento.percentualAtingido || 0).toFixed(1)}%
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Recebido no mês:
                      </span>
                      <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                        {recebimento.recebidoMes ?? 0} /{" "}
                        {roundHalfDown(recebimento.metaQuantidade)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width: `${Math.min(
                            100,
                            Math.max(0, Number(recebimento.percentualAtingido || 0))
                          )}%`,
                        }}
                        transition={{ duration: 0.45 }}
                        className={cn(
                          "h-full rounded-full",
                          (recebimento.percentualAtingido || 0) >= 100
                            ? "bg-emerald-500"
                            : "bg-red-600"
                        )}
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2.5 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                      <span>Média M-3 a M-1:</span>
                      <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                        {Number(recebimento.mediaUltimos3Meses || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                      <span>Meta (+7%):</span>
                      <span className="font-mono font-semibold text-red-600 dark:text-red-400">
                        {roundHalfDown(recebimento.metaQuantidade)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 pt-1 border-t border-zinc-200/70 dark:border-zinc-800/70">
                      {(recebimento.mesesAnteriores || []).map((m) => (
                        <div
                          key={m.key}
                          className="text-center rounded bg-white dark:bg-zinc-900 px-1 py-1 border border-zinc-200/60 dark:border-zinc-800"
                        >
                          <div className="text-[10px] text-zinc-400">
                            {m.labelShort}
                          </div>
                          <div className="font-mono font-bold text-zinc-800 dark:text-zinc-200">
                            {m.quantidade}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Pilar 2: Saúde de Entrega */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.08 }}
              className="lg:col-span-3"
            >
              <Card className="h-full border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm flex flex-col justify-between">
                <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                      <PieChart className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    </div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                      Saúde de Entrega
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Alvo {META_SAUDE_ALVO_PCT}% = {formatBrl(META_SAUDE_VALOR_BASE)}
                  </span>
                </CardHeader>

                <CardContent className="px-4 pb-4 pt-1 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl font-bold font-mono text-zinc-900 dark:text-zinc-50">
                      {formatBrl(entrega.valorApurado)}
                    </span>
                    <Tooltip
                      content={`Percentual sobre a meta de ${META_SAUDE_ALVO_PCT}%: ${Number(
                        entrega.percentualMetaAtingido || 0
                      ).toFixed(2)}%`}
                    >
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-xs font-bold font-mono border cursor-default",
                          (entrega.saudePct || 0) >= META_SAUDE_ALVO_PCT
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : (entrega.saudePct || 0) >= 90
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                        )}
                      >
                        {Number(entrega.saudePct || 0).toFixed(2)}% saúde
                      </span>
                    </Tooltip>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Saudáveis / Válidas:
                      </span>
                      <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                        {entrega.saudaveisCount ?? 0} /{" "}
                        {entrega.validasCount ?? 0}
                      </span>
                    </div>
                    <div className="relative h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width: `${Math.min(
                            100,
                            Math.max(0, Number(entrega.saudePct || 0))
                          )}%`,
                        }}
                        transition={{ duration: 0.45 }}
                        className={cn(
                          "h-full rounded-full",
                          (entrega.saudePct || 0) >= META_SAUDE_ALVO_PCT
                            ? "bg-emerald-500"
                            : (entrega.saudePct || 0) >= 90
                            ? "bg-amber-500"
                            : "bg-red-600"
                        )}
                      />
                      {/* Marcador vertical na meta 98% */}
                      <div
                        style={{ left: "98%" }}
                        title="Meta: 98%"
                        className="absolute top-0 bottom-0 w-0.5 bg-zinc-900 dark:bg-white opacity-70"
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        No prazo (fin.):
                      </span>
                      <span className="font-mono font-semibold">
                        {entrega.finalizadasNoPrazoCount ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-blue-600 dark:text-blue-400">
                        Em dia (abertas):
                      </span>
                      <span className="font-mono font-semibold">
                        {entrega.emDiaAtivasCount ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-purple-600 dark:text-purple-400">
                        Suspensas:
                      </span>
                      <span className="font-mono font-semibold">
                        {entrega.suspensasCount ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-red-600 dark:text-red-400">
                        Fora saúde:
                      </span>
                      <span className="font-mono font-bold text-red-600 dark:text-red-400">
                        {entrega.foraSaudeCount ?? 0}
                      </span>
                    </div>
                    {(entrega.canceladasCount || 0) > 0 && (
                      <div className="col-span-2 pt-1 mt-0.5 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                        <span>Canceladas (excluídas da saúde):</span>
                        <span className="font-mono font-semibold">
                          {entrega.canceladasCount}
                        </span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Pilar 3: Elogios e Críticas */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.12 }}
              className="lg:col-span-2"
            >
              <Card className="h-full border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm flex flex-col justify-between">
                <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-1.5">
                    <div className="h-7 w-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                      <MessageSquarePlus className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    </div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                      Feedbacks
                    </span>
                  </div>
                </CardHeader>

                <CardContent className="px-4 pb-4 pt-1 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <div
                      className={cn(
                        "text-2xl font-bold font-mono",
                        (feedbacksResumo.saldo || 0) > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : (feedbacksResumo.saldo || 0) < 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-zinc-900 dark:text-zinc-50"
                      )}
                    >
                      {formatSignedBrl(feedbacksResumo.saldo)}
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      +R$ 10 elogio • -R$ 10 crítica
                    </p>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1.5">
                      <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium">
                        <ThumbsUp className="h-3.5 w-3.5" />
                        Elogios
                      </span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        {feedbacksResumo.elogiosCount ?? 0} (
                        {formatSignedBrl(feedbacksResumo.valorElogios)})
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-red-500/25 bg-red-500/5 px-2.5 py-1.5">
                      <span className="flex items-center gap-1.5 text-red-700 dark:text-red-300 font-medium">
                        <ThumbsDown className="h-3.5 w-3.5" />
                        Críticas
                      </span>
                      <span className="font-mono font-bold text-red-700 dark:text-red-300">
                        {feedbacksResumo.criticasCount ?? 0} (
                        {formatSignedBrl(feedbacksResumo.valorCriticas)})
                      </span>
                    </div>
                  </div>

                  {podeGerenciarMetas && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openNewFeedbackSheet("elogio")}
                      className="w-full h-8 text-xs bg-red-600 hover:bg-red-700 text-white"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1.5" />
                      Novo lançamento
                    </Button>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Linha Analítica: Evolução M-3..M + Saúde por Analista / Cliente */}
          <div
            data-tour="sindicancia-metas-analise"
            className="grid grid-cols-1 lg:grid-cols-12 gap-4"
          >
            {/* Evolução Recebimento M-3 até M */}
            <Card className="lg:col-span-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm">
              <CardHeader className="pb-2 pt-4 px-5 flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                    <BarChart3 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                  </div>
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                      Comparativo M-3 a M
                    </h2>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Volume recebido por mês frente à meta (+7%)
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25">
                  Meta: {roundHalfDown(recebimento.metaQuantidade)}
                </span>
              </CardHeader>

              <CardContent className="px-5 pb-5 pt-3">
                <div className="relative h-48 flex items-end justify-around gap-4 pt-6 pb-1 px-2 border-b border-zinc-200 dark:border-zinc-800">
                  {/* Linha horizontal da Meta (+7%) */}
                  {(recebimento.metaQuantidade || 0) > 0 && (
                    <div
                      style={{
                        bottom: `${Math.min(
                          100,
                          Math.max(
                            4,
                            (Number(recebimento.metaQuantidade || 0) /
                              maxChartVolume) *
                              100
                          )
                        )}%`,
                      }}
                      className="absolute left-0 right-0 border-t-2 border-dashed border-red-500/70 pointer-events-none z-10 flex justify-end"
                    >
                      <span className="-mt-5 px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold bg-red-600 text-white shadow-xs">
                        Alvo {roundHalfDown(recebimento.metaQuantidade)}
                      </span>
                    </div>
                  )}

                  {serieMensal.map((bar) => {
                    const heightPct =
                      bar.recebidas > 0
                        ? Math.max(
                            8,
                            Math.round((bar.recebidas / maxChartVolume) * 100)
                          )
                        : 2;
                    const hitMeta =
                      bar.isCurrentTarget &&
                      (recebimento.percentualAtingido || 0) >= 100;

                    return (
                      <div
                        key={bar.key}
                        className="flex-1 max-w-[84px] h-full flex flex-col items-center justify-end gap-1.5"
                      >
                        <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          {bar.recebidas}
                        </span>
                        <div className="w-full h-full flex items-end">
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: `${heightPct}%` }}
                            transition={{ duration: 0.45 }}
                            className={cn(
                              "w-full rounded-t-lg transition-colors",
                              bar.isCurrentTarget
                                ? hitMeta
                                  ? "bg-emerald-500 shadow-sm shadow-emerald-500/20"
                                  : "bg-red-600 shadow-sm shadow-red-600/20"
                                : "bg-zinc-300 dark:bg-zinc-700"
                            )}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-around gap-4 px-2 pt-2 text-[11px]">
                  {serieMensal.map((bar) => (
                    <div
                      key={`lbl-${bar.key}`}
                      className="flex-1 max-w-[84px] text-center"
                    >
                      <div
                        className={cn(
                          "font-semibold",
                          bar.isCurrentTarget
                            ? "text-red-600 dark:text-red-400"
                            : "text-zinc-600 dark:text-zinc-400"
                        )}
                      >
                        {bar.labelShort}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {bar.isCurrentTarget ? "Atual (M)" : `M${bar.offset}`}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Saúde por Analista e por Cliente */}
            <Card className="lg:col-span-7 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm flex flex-col">
              <CardHeader className="pb-2 pt-4 px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 space-y-0">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                    {breakdownTab === "analista" ? (
                      <Users className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    ) : (
                      <Building2 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                      Desempenho no Mês
                    </h2>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Clique em uma linha para filtrar a visão geral abaixo
                    </p>
                  </div>
                </div>

                <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 bg-zinc-100/70 dark:bg-zinc-950/60">
                  <button
                    type="button"
                    onClick={() => setBreakdownTab("analista")}
                    className={cn(
                      "px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                      breakdownTab === "analista"
                        ? "bg-white dark:bg-zinc-800 text-red-600 dark:text-red-400 shadow-2xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    Por Analista ({metasData?.porAnalista?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakdownTab("cliente")}
                    className={cn(
                      "px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                      breakdownTab === "cliente"
                        ? "bg-white dark:bg-zinc-800 text-red-600 dark:text-red-400 shadow-2xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    Por Cliente ({metasData?.porCliente?.length || 0})
                  </button>
                </div>
              </CardHeader>

              <CardContent className="px-5 pb-4 pt-2 flex-1">
                {(() => {
                  const rows =
                    breakdownTab === "analista"
                      ? metasData?.porAnalista || []
                      : metasData?.porCliente || [];

                  if (rows.length === 0) {
                    return (
                      <div className="h-44 flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
                        Nenhuma sindicância recebida em {metasData?.mesLabel}.
                      </div>
                    );
                  }

                  return (
                    <div className="max-h-56 overflow-y-auto pr-1 space-y-2 scrollbar-thin">
                      {rows.map((row) => {
                        const isActiveFilter =
                          breakdownTab === "analista"
                            ? geralAnalista === row.nome
                            : geralCliente === row.nome;

                        return (
                          <button
                            key={row.nome}
                            type="button"
                            onClick={() => {
                              if (breakdownTab === "analista") {
                                setGeralAnalista((prev) =>
                                  prev === row.nome ? "" : row.nome
                                );
                              } else {
                                setGeralCliente((prev) =>
                                  prev === row.nome ? "" : row.nome
                                );
                              }
                              setGeralPage(1);
                            }}
                            className={cn(
                              "w-full rounded-xl border p-2.5 text-left transition-all cursor-pointer",
                              isActiveFilter
                                ? "border-red-500/40 bg-red-500/10 ring-1 ring-red-500/30"
                                : "border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50"
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                {breakdownTab === "cliente" && (
                                  <span
                                    className="h-2.5 w-2.5 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: row.cor || "#ef4444",
                                    }}
                                  />
                                )}
                                <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                  {row.nome}
                                </span>
                                {breakdownTab === "cliente" &&
                                  typeof row.prazoDias === "number" && (
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                                      {row.prazoDias}d
                                    </span>
                                  )}
                              </div>

                              <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
                                <span className="text-zinc-500 dark:text-zinc-400">
                                  {row.saudaveis}/{row.validas} saudáveis
                                </span>
                                {row.foraSaude > 0 && (
                                  <span className="px-1.5 py-0.2 rounded bg-red-500/15 text-red-600 dark:text-red-400 font-bold">
                                    {row.foraSaude} fora
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    "px-2 py-0.5 rounded-full font-bold border",
                                    row.saudePct >= META_SAUDE_ALVO_PCT
                                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                      : row.saudePct >= 90
                                      ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                      : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                                  )}
                                >
                                  {row.saudePct.toFixed(1)}%
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          </div>

          {/* Seção 3: Histórico de Elogios e Críticas do Mês */}
          <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm">
            <CardHeader className="pb-3 pt-4 px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 space-y-0 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                  <MessageSquarePlus className="h-4 w-4 text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Elogios e Críticas ({metasData?.feedbacks?.length || 0})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Cada elogio soma R$ 10,00 e cada crítica desconta R$ 10,00 no
                    bônus de {metasData?.mesLabel}.
                  </p>
                </div>
              </div>

              {podeGerenciarMetas && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openNewFeedbackSheet("elogio")}
                    className="h-8 text-xs border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                  >
                    <ThumbsUp className="h-3.5 w-3.5 mr-1.5" />
                    + Elogio
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openNewFeedbackSheet("critica")}
                    className="h-8 text-xs border-red-500/30 text-red-700 hover:bg-red-500/10 dark:text-red-300"
                  >
                    <ThumbsDown className="h-3.5 w-3.5 mr-1.5" />
                    + Crítica
                  </Button>
                </div>
              )}
            </CardHeader>

            <CardContent className="p-4">
              {!metasData?.feedbacks || metasData.feedbacks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Nenhum elogio ou crítica registrado para{" "}
                  {metasData?.mesLabel}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  <AnimatePresence initial={false}>
                    {metasData.feedbacks.map((fb) => {
                      const isElogio = fb.tipo === "elogio";
                      return (
                        <motion.div
                          key={fb.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className={cn(
                            "rounded-xl border p-3.5 text-xs space-y-2 flex flex-col justify-between",
                            isElogio
                              ? "border-emerald-500/30 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.07]"
                              : "border-red-500/30 bg-red-500/[0.04] dark:bg-red-500/[0.07]"
                          )}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border",
                                  isElogio
                                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "border-red-500/30 bg-red-500/15 text-red-700 dark:text-red-300"
                                )}
                              >
                                {isElogio ? (
                                  <ThumbsUp className="h-3 w-3" />
                                ) : (
                                  <ThumbsDown className="h-3 w-3" />
                                )}
                                {isElogio ? "Elogio (+R$ 10)" : "Crítica (-R$ 10)"}
                              </span>

                              {podeGerenciarMetas && (
                                <button
                                  type="button"
                                  disabled={deletingFeedbackId === fb.id}
                                  onClick={() => handleDeleteFeedback(fb.id)}
                                  title="Remover lançamento"
                                  className="p-1 rounded-md text-zinc-400 hover:text-red-600 hover:bg-red-500/10 cursor-pointer disabled:opacity-40"
                                >
                                  {deletingFeedbackId === fb.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                            </div>

                            <p className="text-zinc-800 dark:text-zinc-200 leading-relaxed">
                              {fb.descricao}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {fb.numeroSindicancia && (
                                <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                                  #{fb.numeroSindicancia}
                                </span>
                              )}
                              {fb.clienteNome && <span>{fb.clienteNome}</span>}
                              {fb.analistaNome && (
                                <span>• {fb.analistaNome}</span>
                              )}
                            </div>
                            <span>
                              {fb.dataOcorrencia
                                ? formatOccurrenceDate(fb.dataOcorrencia)
                                : formatBrDate(fb.criadoEm)}{" "}
                              • {fb.criadoPorNome}
                            </span>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Seção 4: Sindicâncias Fora de Saúde de Prazos */}
          <Card
            data-tour="sindicancia-metas-fora-prazo"
            className="border-red-500/30 bg-white dark:bg-zinc-900/90 shadow-sm overflow-hidden"
          >
            <CardHeader className="pb-3 pt-4 px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-red-500/20 bg-red-500/[0.04] dark:bg-red-500/[0.07] space-y-0">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-red-600/15 border border-red-500/30 flex items-center justify-center shrink-0">
                  <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Fora de Saúde de Prazos
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold font-mono bg-red-600 text-white">
                      {metasData?.foraSaudeItens?.length || 0} caso(s)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Casos do mês em atraso ou entregues fora do prazo que
                    impactam a meta de 98%. Duplo clique na linha para detalhes.
                  </p>
                </div>
              </div>

              {(metasData?.foraSaudeItens?.length || 0) > 0 && (
                <div className="relative w-full sm:w-64">
                  <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={foraSearch}
                    onChange={(e) => setForaSearch(e.target.value)}
                    placeholder="Filtrar casos fora do prazo..."
                    className="h-8 pl-8 pr-7 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                  />
                  {foraSearch && (
                    <button
                      type="button"
                      onClick={() => setForaSearch("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </CardHeader>

            {foraSaudeFiltered.length === 0 ? (
              <CardContent className="p-6 text-center">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  {(metasData?.foraSaudeItens?.length || 0) === 0
                    ? "Nenhuma sindicância fora de saúde de prazos neste mês!"
                    : "Nenhum caso corresponde à busca informada."}
                </div>
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60">
                      <TableHead className="w-[150px] text-xs uppercase tracking-wider">
                        Nº Sindicância
                      </TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">
                        Cliente
                      </TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">
                        Analista / Agente
                      </TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">
                        Prazo / Limite
                      </TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">
                        Status
                      </TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">
                        Desvio
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {foraSaudeFiltered.map((item) => {
                      const statusLabel = getDisplayStatusLabel(item);
                      const statusCls = getStatusBadgeClasses(item);
                      const isFinFora =
                        item.motivoForaSaude === "finalizada_fora_prazo";

                      return (
                        <TableRow
                          key={`fora-${item.id}`}
                          onDoubleClick={() => setDetailItem(item)}
                          title="Dê um duplo clique para ver detalhes e histórico"
                          className="border-b border-zinc-100 dark:border-zinc-800/80 bg-red-500/[0.02] hover:bg-red-500/[0.07] dark:hover:bg-red-500/[0.1] cursor-pointer transition-colors"
                        >
                          <TableCell className="align-middle">
                            <div className="font-mono font-bold text-sm text-zinc-900 dark:text-zinc-100">
                              #{item.numeroSindicancia ?? "—"}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {formatBrDate(item.dataSindicancia)}
                              {item.placa ? ` • ${item.placa}` : ""}
                            </div>
                          </TableCell>

                          <TableCell className="align-middle max-w-[240px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    item.clienteCor || "#ef4444",
                                }}
                              />
                              <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                {item.nomeCliente || "—"}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 pl-4 truncate">
                              {item.nomeTipoSindicancia || "—"}
                            </div>
                          </TableCell>

                          <TableCell className="align-middle max-w-[210px]">
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                              {item.nomeAnalista || "Não atribuído"}
                            </div>
                            {item.agenteNome && (
                              <div className="text-[11px] text-blue-600 dark:text-blue-400 truncate">
                                {item.agenteNome}
                              </div>
                            )}
                          </TableCell>

                          <TableCell className="align-middle whitespace-nowrap text-xs">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {item.prazoDias}d
                              {item.diasSuspensosTotal > 0
                                ? ` (+${item.diasSuspensosTotal}d susp.)`
                                : ""}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Limite: {formatBrDate(item.dataLimite)}
                            </div>
                          </TableCell>

                          <TableCell className="align-middle whitespace-nowrap">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border",
                                statusCls
                              )}
                            >
                              {statusLabel}
                            </span>
                          </TableCell>

                          <TableCell className="align-middle whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              {isFinFora
                                ? item.diasDesvio > 0
                                  ? `Entregue +${item.diasDesvio}d fora`
                                  : "Entregue fora do prazo"
                                : `Atrasada ${item.diasDesvio}d`}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>

          {/* Seção 5: Visão Geral das Sindicâncias do Mês Selecionado */}
          <Card
            data-tour="sindicancia-metas-visao-geral"
            className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm overflow-hidden"
          >
            <CardHeader className="pb-3 pt-4 px-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 space-y-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Visão Geral do Mês — {metasData?.mesLabel} (
                    {metasData?.sindicanciasMes?.length || 0} recebidas)
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Todas as sindicâncias abertas no mês selecionado. Duplo
                    clique na linha para ver histórico e prazos.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-44">
                    <SearchableSelect
                      value={geralAnalista}
                      onValueChange={(val) => {
                        setGeralAnalista(val || "");
                        setGeralPage(1);
                      }}
                      options={analistaOptions}
                      clearOptionLabel="Todos os analistas"
                      clearOptionValue=""
                      allowClear
                      placeholder="Analista..."
                      searchPlaceholder="Buscar analista..."
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="w-44">
                    <SearchableSelect
                      value={geralCliente}
                      onValueChange={(val) => {
                        setGeralCliente(val || "");
                        setGeralPage(1);
                      }}
                      options={clienteOptions}
                      clearOptionLabel="Todos os clientes"
                      clearOptionValue=""
                      allowClear
                      placeholder="Cliente..."
                      searchPlaceholder="Buscar cliente..."
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="relative w-full sm:w-56">
                    <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <Input
                      value={geralSearch}
                      onChange={(e) => {
                        setGeralSearch(e.target.value);
                        setGeralPage(1);
                      }}
                      placeholder="Buscar nº, placa, serviço..."
                      className="h-8 pl-8 pr-7 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                    />
                    {geralSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setGeralSearch("");
                          setGeralPage(1);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {(geralFilter !== "todos" ||
                    geralSearch ||
                    geralAnalista ||
                    geralCliente) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setGeralFilter("todos");
                        setGeralSearch("");
                        setGeralAnalista("");
                        setGeralCliente("");
                        setGeralPage(1);
                      }}
                      className="h-8 px-2.5 text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400"
                    >
                      <RotateCcw className="h-3.5 w-3.5 mr-1" />
                      Limpar
                    </Button>
                  )}
                </div>
              </div>

              {/* Pílulas de filtro de situação */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "todos", label: "Todas" },
                  { id: "saudavel", label: "Saudáveis" },
                  { id: "fora_prazo", label: "Fora de Saúde" },
                  { id: "em_aberto", label: "Em aberto" },
                  { id: "suspensa", label: "Suspensas" },
                  { id: "finalizada", label: "Finalizadas" },
                  { id: "cancelada", label: "Canceladas" },
                ].map((tab) => {
                  const active = geralFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setGeralFilter(tab.id);
                        setGeralPage(1);
                      }}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer",
                        active
                          ? "border-red-600 bg-red-600 text-white"
                          : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-red-500/40"
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </CardHeader>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60">
                    <TableHead className="w-[155px] text-xs uppercase tracking-wider">
                      Nº Sindicância
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">
                      Cliente
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">
                      Serviço / Tipo
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">
                      Analista / Agente
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">
                      Prazo
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">
                      Status
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">
                      Saúde
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {geralPaginated.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-36 text-center text-xs text-zinc-500 dark:text-zinc-400"
                      >
                        Nenhuma sindicância encontrada para os filtros atuais neste
                        mês.
                      </TableCell>
                    </TableRow>
                  ) : (
                    geralPaginated.map((item) => {
                      const statusLabel = getDisplayStatusLabel(item);
                      const statusCls = getStatusBadgeClasses(item);
                      const prazoBadge = getPrazoBadge(item);
                      const isCanc = isCanceladoStatus(item.status);
                      const isFora = item.saudeStatus === "fora_prazo";

                      return (
                        <TableRow
                          key={`geral-${item.id}`}
                          onDoubleClick={() => setDetailItem(item)}
                          title="Dê um duplo clique para ver detalhes e histórico"
                          className={cn(
                            "border-b border-zinc-100 dark:border-zinc-800/80 cursor-pointer transition-colors",
                            isFora
                              ? "bg-red-500/[0.03] hover:bg-red-500/[0.08]"
                              : "hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                          )}
                        >
                          <TableCell className="align-middle">
                            <div className="font-mono font-bold text-sm text-zinc-900 dark:text-zinc-100">
                              #{item.numeroSindicancia ?? "—"}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {formatBrDate(item.dataSindicancia)}
                              {item.placa ? ` • ${item.placa}` : ""}
                            </div>
                          </TableCell>

                          <TableCell className="align-middle max-w-[240px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    item.clienteCor || "#ef4444",
                                }}
                              />
                              <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                {item.nomeCliente || "—"}
                              </span>
                            </div>
                            {(item.cidade || item.estado) && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 pl-4 truncate">
                                {item.cidade || "—"}/{item.estado || "—"}
                              </div>
                            )}
                          </TableCell>

                          <TableCell className="align-middle max-w-[200px]">
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                              {item.nomeTipoSindicancia || "—"}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {item.nomeTipoVeiculo || "—"}
                            </div>
                          </TableCell>

                          <TableCell className="align-middle max-w-[200px]">
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                              {item.nomeAnalista || "Não atribuído"}
                            </div>
                            {item.agenteNome && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 truncate max-w-full">
                                <UserCheck className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {item.agenteNome}
                                </span>
                              </div>
                            )}
                          </TableCell>

                          <TableCell className="align-middle whitespace-nowrap text-xs">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {item.prazoDias}d
                              {item.diasSuspensosTotal > 0 && (
                                <span className="ml-1 text-[10px] text-purple-600 dark:text-purple-400">
                                  (+{item.diasSuspensosTotal}d susp.)
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {isCanc ? (
                                <span className={prazoBadge.cls}>
                                  Cancelada
                                </span>
                              ) : (
                                <>
                                  {formatBrDate(item.dataLimite)} •{" "}
                                  <span className={prazoBadge.cls}>
                                    {prazoBadge.label}
                                  </span>
                                </>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="align-middle whitespace-nowrap">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border",
                                statusCls
                              )}
                            >
                              {isCanc && <Ban className="h-3.5 w-3.5" />}
                              {isSuspensoStatus(item.status) && (
                                <PauseCircle className="h-3.5 w-3.5" />
                              )}
                              {statusLabel}
                            </span>
                          </TableCell>

                          <TableCell className="align-middle whitespace-nowrap">
                            {isCanc ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400">
                                Excluída
                              </span>
                            ) : isFora ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300">
                                <AlertTriangle className="h-3 w-3" />
                                Fora de saúde
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                Saudável
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {geralFiltered.length > 0 && (
              <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  Exibindo{" "}
                  <strong>
                    {(safeGeralPage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safeGeralPage * PAGE_SIZE, geralFiltered.length)}
                  </strong>{" "}
                  de <strong>{geralFiltered.length}</strong> sindicância(s)
                  <span className="hidden sm:inline text-zinc-400">
                    {" "}
                    • Duplo clique na linha para detalhes
                  </span>
                </span>

                {geralFiltered.length > PAGE_SIZE && (
                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safeGeralPage <= 1}
                      onClick={() => setGeralPage((p) => Math.max(1, p - 1))}
                      className="h-8 px-2.5 border-zinc-200 dark:border-zinc-800"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="px-2 font-medium text-zinc-700 dark:text-zinc-300">
                      Página {safeGeralPage} de {geralTotalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safeGeralPage >= geralTotalPages}
                      onClick={() =>
                        setGeralPage((p) => Math.min(geralTotalPages, p + 1))
                      }
                      className="h-8 px-2.5 border-zinc-200 dark:border-zinc-800"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Sheet de Lançamento de Elogio ou Crítica */}
      <Sheet open={feedbackSheetOpen} onOpenChange={setFeedbackSheetOpen}>
        <SheetContent
          onClose={() => !savingFeedback && setFeedbackSheetOpen(false)}
          className="w-full sm:max-w-lg overflow-y-auto bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800"
        >
          <form onSubmit={handleSaveFeedback} className="space-y-5">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2 text-zinc-900 dark:text-zinc-50">
                <MessageSquarePlus className="h-5 w-5 text-red-600 dark:text-red-400" />
                Lançar Elogio ou Crítica
              </SheetTitle>
              <SheetDescription>
                Mês de referência:{" "}
                <strong>{formatMonthLabel(selectedMes)}</strong>. Elogios somam
                +R$ 10,00 e críticas subtraem -R$ 10,00.
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={savingFeedback}
                  onClick={() =>
                    setFbForm((prev) => ({ ...prev, tipo: "elogio" }))
                  }
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold transition-all cursor-pointer",
                    fbForm.tipo === "elogio"
                      ? "border-emerald-600 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/30"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  )}
                >
                  <ThumbsUp className="h-4 w-4" />
                  Elogio (+R$ 10,00)
                </button>

                <button
                  type="button"
                  disabled={savingFeedback}
                  onClick={() =>
                    setFbForm((prev) => ({ ...prev, tipo: "critica" }))
                  }
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold transition-all cursor-pointer",
                    fbForm.tipo === "critica"
                      ? "border-red-600 bg-red-500/15 text-red-700 dark:text-red-300 ring-2 ring-red-500/30"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  )}
                >
                  <ThumbsDown className="h-4 w-4" />
                  Crítica (-R$ 10,00)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label
                    htmlFor="fb-data"
                    className="text-xs text-zinc-600 dark:text-zinc-400"
                  >
                    Data da ocorrência (opcional)
                  </Label>
                  <FeedbackDatePicker
                    id="fb-data"
                    value={fbForm.dataOcorrencia}
                    defaultMonthKey={selectedMes}
                    disabled={savingFeedback}
                    onChange={(nextDate) =>
                      setFbForm((prev) => ({
                        ...prev,
                        dataOcorrencia: nextDate,
                      }))
                    }
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="fb-num"
                    className="text-xs text-zinc-600 dark:text-zinc-400"
                  >
                    Nº Sindicância (opcional)
                  </Label>
                  <Input
                    id="fb-num"
                    value={fbForm.numeroSindicancia}
                    disabled={savingFeedback}
                    onChange={(e) =>
                      setFbForm((prev) => ({
                        ...prev,
                        numeroSindicancia: e.target.value.replace(/\D/g, ""),
                      }))
                    }
                    placeholder="Ex.: 12345"
                    className="h-9 text-xs font-mono bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label
                    htmlFor="fb-cliente"
                    className="text-xs text-zinc-600 dark:text-zinc-400"
                  >
                    Cliente (opcional)
                  </Label>
                  <Input
                    id="fb-cliente"
                    value={fbForm.clienteNome}
                    disabled={savingFeedback}
                    onChange={(e) =>
                      setFbForm((prev) => ({
                        ...prev,
                        clienteNome: e.target.value,
                      }))
                    }
                    placeholder="Nome do cliente"
                    list="metas-clientes-list"
                    className="h-9 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                  />
                  <datalist id="metas-clientes-list">
                    {clienteOptions.map((opt) => (
                      <option key={opt.value} value={opt.value} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="fb-analista"
                    className="text-xs text-zinc-600 dark:text-zinc-400"
                  >
                    Analista (opcional)
                  </Label>
                  <Input
                    id="fb-analista"
                    value={fbForm.analistaNome}
                    disabled={savingFeedback}
                    onChange={(e) =>
                      setFbForm((prev) => ({
                        ...prev,
                        analistaNome: e.target.value,
                      }))
                    }
                    placeholder="Nome do analista"
                    list="metas-analistas-list"
                    className="h-9 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                  />
                  <datalist id="metas-analistas-list">
                    {analistaOptions.map((opt) => (
                      <option key={opt.value} value={opt.value} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="fb-desc"
                  className="text-xs text-zinc-600 dark:text-zinc-400"
                >
                  Descrição / Motivo *
                </Label>
                <textarea
                  id="fb-desc"
                  rows={4}
                  required
                  disabled={savingFeedback}
                  value={fbForm.descricao}
                  onChange={(e) =>
                    setFbForm((prev) => ({
                      ...prev,
                      descricao: e.target.value,
                    }))
                  }
                  placeholder="Descreva o elogio recebido ou o motivo da crítica..."
                  className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <SheetFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingFeedback}
                onClick={() => setFeedbackSheetOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={savingFeedback}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {savingFeedback ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Confirmar lançamento
                  </>
                )}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Sheet Somente Leitura de Detalhes e Histórico da Sindicância */}
      <Sheet
        open={Boolean(detailItem)}
        onOpenChange={(open) => {
          if (!open) setDetailItem(null);
        }}
      >
        <SheetContent
          onClose={() => setDetailItem(null)}
          className="w-full sm:max-w-2xl overflow-y-auto bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800"
        >
          {detailItem && (
            <>
              <div className="space-y-5">
                <SheetHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <SheetTitle className="flex items-center gap-2 text-zinc-900 dark:text-zinc-50">
                      <Target className="h-5 w-5 text-red-600 dark:text-red-400" />
                      Sindicância #{detailItem.numeroSindicancia ?? "—"}
                    </SheetTitle>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                        getStatusBadgeClasses(detailItem)
                      )}
                    >
                      {getDisplayStatusLabel(detailItem)}
                    </span>
                  </div>
                  <SheetDescription>
                    {detailItem.nomeCliente} • Aberta em{" "}
                    {formatBrDateTime(detailItem.dataSindicancia)}
                  </SheetDescription>
                </SheetHeader>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      Prazo Base
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                      {detailItem.prazoDias} dias
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      Suspensão
                    </span>
                    <span className="font-semibold text-purple-600 dark:text-purple-400 mt-0.5 block">
                      {detailItem.diasSuspensosTotal} dia(s)
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      Limite Ajustado
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                      {isCanceladoStatus(detailItem.status)
                        ? formatBrDate(detailItem.dataCancelamento)
                        : formatBrDate(detailItem.dataLimite)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      Situação
                    </span>
                    <span
                      className={cn(
                        "font-semibold mt-0.5 block",
                        getPrazoBadge(detailItem).cls
                      )}
                    >
                      {getPrazoBadge(detailItem).label}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs space-y-2 bg-zinc-50/40 dark:bg-zinc-900/30">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <p className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                      <Car className="h-3.5 w-3.5 text-red-500 shrink-0" />
                      <span>
                        <strong>Serviço/Tipo:</strong>{" "}
                        {detailItem.nomeTipoSindicancia || "—"} (
                        {detailItem.nomeTipoVeiculo || "—"})
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                      <User className="h-3.5 w-3.5 text-red-500 shrink-0" />
                      <span>
                        <strong>Analista:</strong>{" "}
                        {detailItem.nomeAnalista || "Não atribuído"}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                      <MapPin className="h-3.5 w-3.5 text-red-500 shrink-0" />
                      <span>
                        <strong>Local / Placa:</strong>{" "}
                        {detailItem.cidade || "—"}/{detailItem.estado || "—"}{" "}
                        {detailItem.placa ? `• ${detailItem.placa}` : ""}
                      </span>
                    </p>
                    {detailItem.agenteNome && (
                      <p className="flex items-center gap-1.5 text-blue-700 dark:text-blue-300">
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          <strong>Agente em Campo:</strong>{" "}
                          {detailItem.agenteNome}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                    <History className="h-4 w-4 text-red-600 dark:text-red-400" />
                    Histórico ({reversedDetailHistorico.length})
                  </h3>

                  {reversedDetailHistorico.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-5 text-center text-xs text-zinc-500">
                      Sem movimentações registradas.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {reversedDetailHistorico.map((entry, idx) => (
                        <div
                          key={`${entry.data || "nd"}-${entry.status}-${idx}`}
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-3 text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {entry.tipoAlteracao === "edicao_dados"
                                ? "Edição de dados"
                                : entry.status || "—"}
                              {typeof entry.entregueNoPrazo === "boolean" &&
                              isFinalizadoStatus(entry.status)
                                ? entry.entregueNoPrazo
                                  ? " (no prazo)"
                                  : " (fora do prazo)"
                                : ""}{" "}
                              • por {entry.alteradoPor || "Sistema"}
                            </span>
                            <span className="text-[11px] text-zinc-400">
                              {formatBrDateTime(entry.data)}
                            </span>
                          </div>
                          {entry.agenteNome && (
                            <p className="text-[11px] text-blue-600 dark:text-blue-400">
                              Agente: {entry.agenteNome}
                            </p>
                          )}
                          {entry.observacao && (
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                              Obs.: {entry.observacao}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <SheetFooter className="gap-2 sm:gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDetailItem(null)}
                >
                  Fechar
                </Button>
                <Link href="/inteligencia/sindicancia/tratar">
                  <Button
                    type="button"
                    className="bg-red-600 hover:bg-red-700 text-white"
                  >
                    Abrir Tratativas
                    <ArrowRight className="h-4 w-4 ml-1.5" />
                  </Button>
                </Link>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
