"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  Ban,
  BarChart3,
  Building2,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSearchCorner,
  Filter,
  History,
  Loader2,
  Lock,
  MapPin,
  PauseCircle,
  Pencil,
  PieChart,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCheck,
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
import { PagamentosPanel } from "@/components/pagamentos/pagamentos-panel";
import { PAGAMENTO_ORIGENS } from "@/lib/pagamentos";
import { cn } from "@/lib/utils";
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  SINDICANCIA_SEQUENCIA_FIXA,
  STATUS_CANCELADO,
  STATUS_SUSPENSO,
  calculateSindicanciaPrazo,
  getAllowedTransitions,
  isCampoStatus,
  isCanceladoStatus,
  isFinalizadoStatus,
  isPendenteStatus,
  isSuspensoStatus,
  isTerminalStatus,
  normalizeStatusKey,
} from "@/lib/sindicancia-tratar";

const API_ENDPOINT = "/api/inteligencia/sindicancia/tratar";
const API_STREAM_ENDPOINT = "/api/inteligencia/sindicancia/tratar/stream";
const PAGE_SIZE = 20;
const INITIAL_DB_LIMIT = 40;
const MORE_DB_LIMIT = 20;
const TRATAR_UI_STORAGE_KEY = "aesir_sindicancia_tratar_ui_v1";
const TRATAR_DATA_CACHE_KEY = "aesir_sindicancia_tratar_data_v1";
const DATA_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_SSE_LOOKBACK_FOR_FULL_SYNC_MS = 12 * 60 * 1000;
const SSE_STALE_WATCHDOG_MS = 50 * 1000;
const NAO_ATRIBUIDO_VALUE = "__nao_atribuido__";
const SEM_AGENTE_VALUE = "__sem_agente__";
const NAO_INFORMADO_VALUE = "__nao_informado__";

function readStoredUiState() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(TRATAR_UI_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredUiState(state) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TRATAR_UI_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignora erro de armazenamento
  }
}

function readStoredDataCache() {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(TRATAR_DATA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.sindicancias) ||
      typeof parsed.cachedAt !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.cachedAt > DATA_CACHE_TTL_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredDataCache(payload) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      TRATAR_DATA_CACHE_KEY,
      JSON.stringify({
        sindicancias: payload.sindicancias,
        hasMore: Boolean(payload.hasMore),
        nextCursorId: payload.nextCursorId || null,
        minhasPermissoes:
          payload.minhasPermissoes &&
          typeof payload.minhasPermissoes === "object"
            ? payload.minhasPermissoes
            : undefined,
        lastSyncMs:
          typeof payload.lastSyncMs === "number" && payload.lastSyncMs > 0
            ? payload.lastSyncMs
            : Date.now(),
        cachedAt: Date.now(),
      })
    );
  } catch {
    // ignora erro de cota
  }
}

function mergeDistinctStrings(...lists) {
  const seen = new Set();
  const result = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      if (typeof raw !== "string") continue;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const key = trimmed.toLocaleLowerCase("pt-BR");
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result.sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function getDefaultTransitionOption(item, allowAnyOrder) {
  if (!item) return "";
  if (isTerminalStatus(item.status)) return "";
  const allowed = getAllowedTransitions({
    currentStatus: item.status,
    statusAntesSuspensao: item.statusAntesSuspensao,
    allowAnyOrder,
  });
  return (
    allowed.allowedStatuses.find((o) => o.kind === "advance")?.status ||
    allowed.allowedStatuses[0]?.status ||
    ""
  );
}

function getTratativaActionInfo(item, transitions, targetStatus) {
  if (!item || !targetStatus) {
    return {
      verb: "Selecione uma ação",
      short: "Selecione",
      hint: "Escolha uma etapa do fluxo ou uma ação abaixo.",
      tone: "neutral",
    };
  }
  if (isCanceladoStatus(targetStatus)) {
    return {
      verb: "Cancelar sindicância",
      short: "Cancelar sindicância",
      hint: "Encerra a tratativa sem contar prazo de entrega.",
      tone: "cancel",
    };
  }
  if (isSuspensoStatus(targetStatus)) {
    return {
      verb: "Suspender sindicância",
      short: "Suspender sindicância",
      hint: "O prazo fica pausado até a sindicância ser retomada.",
      tone: "suspend",
    };
  }
  if (isFinalizadoStatus(targetStatus)) {
    return {
      verb: "Finalizar sindicância",
      short: "Finalizar sindicância",
      hint: "Encerra a tratativa e registra se foi dentro do prazo.",
      tone: "finish",
    };
  }
  if (transitions?.isCurrentTerminal) {
    return {
      verb: `Reabrir em ${targetStatus}`,
      short: `Reabrir em ${targetStatus}`,
      hint: "A sindicância voltará a ficar em andamento.",
      tone: "default",
    };
  }
  const match = transitions?.allowedStatuses?.find(
    (opt) => normalizeStatusKey(opt.status) === normalizeStatusKey(targetStatus)
  );
  if (match?.kind === "resume") {
    return {
      verb: `Retomar em ${targetStatus}`,
      short: `Retomar em ${targetStatus}`,
      hint: "O prazo volta a contar a partir de agora.",
      tone: "default",
    };
  }
  if (isCampoStatus(targetStatus)) {
    return {
      verb: "Enviar para campo",
      short: "Enviar para campo",
      hint: "Escolha o agente de campo responsável.",
      tone: "default",
    };
  }
  return {
    verb: `Mover para ${targetStatus}`,
    short: `Mover para ${targetStatus}`,
    hint: "A mudança será registrada no histórico.",
    tone: "default",
  };
}

const UF_SELECT_OPTIONS = BRASIL_UFS.map((u) => ({
  value: u.value,
  label: u.label,
}));

function ComboboxSuggestionInput({
  id,
  value,
  onChange,
  suggestions = [],
  placeholder = "",
  disabled = false,
  loading = false,
  emptyText = "Nenhuma sugestão encontrada.",
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const filtered = useMemo(() => {
    const term = (value || "").trim().toLocaleLowerCase("pt-BR");
    if (!term) return suggestions;
    return suggestions.filter((opt) =>
      opt.toLocaleLowerCase("pt-BR").includes(term)
    );
  }, [suggestions, value]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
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

  return (
    <div ref={wrapRef} className="relative">
      <Input
        id={id}
        value={value}
        disabled={disabled}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        className="h-9 pr-14 text-xs bg-white dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
      />
      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
        {value && !disabled && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Limpar campo"
            className="p-1 rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          aria-label="Mostrar sugestões"
          className="p-1 rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer disabled:opacity-40"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {open && !disabled && (
        <div className="absolute left-0 top-full z-40 mt-1 w-full max-h-44 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-950">
          {filtered.length === 0 ? (
            <p className="px-2.5 py-2 text-[11px] text-zinc-500 dark:text-zinc-400">
              {emptyText}
            </p>
          ) : (
            filtered.map((opt) => {
              const selected =
                opt.toLocaleLowerCase("pt-BR") ===
                (value || "").trim().toLocaleLowerCase("pt-BR");
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer",
                    selected
                      ? "bg-red-500/10 text-red-700 dark:text-red-300 font-semibold"
                      : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  )}
                >
                  <span className="truncate">{opt}</span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

function mergeIncomingSindicancia(prevItem, updated) {
  if (!prevItem) return updated;
  if (!updated.prazoPersonalizado && prevItem.prazoPersonalizado) {
    const recalculated = calculateSindicanciaPrazo({
      dataAbertura: updated.dataSindicancia,
      prazoDias: prevItem.prazoDias,
      historico: updated.historico,
      diasSuspensosStored: updated.diasSuspensos,
      suspensoEm: updated.suspensoEm,
      currentStatus: updated.status,
      dataFinalizacao: updated.dataFinalizacao,
      entregueNoPrazoStored: updated.entregueNoPrazo,
    });
    return {
      ...updated,
      clienteCor: updated.clienteCor || prevItem.clienteCor,
      prazoDias: prevItem.prazoDias,
      prazoPersonalizado: true,
      dataLimiteBase: recalculated.dataLimiteBaseIso,
      dataLimite: recalculated.dataLimiteIso,
      diasRestantes: recalculated.diasRestantes,
    };
  }
  return {
    ...updated,
    clienteCor: updated.clienteCor || prevItem.clienteCor,
  };
}

function getDateMillisDesc(iso) {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

const STATUS_FILTER_OPTIONS = [
  { value: "PENDENTE", label: "PENDENTE" },
  { value: "EM ANÁLISE", label: "EM ANÁLISE" },
  { value: "CAMPO", label: "CAMPO" },
  { value: "RELATÓRIO", label: "RELATÓRIO" },
  { value: "SUSPENSO", label: "SUSPENSO" },
  { value: "FINALIZADO_NO_PRAZO", label: "Finalizado no prazo" },
  { value: "FINALIZADO_FORA_PRAZO", label: "Finalizado fora do prazo" },
  { value: "CANCELADO", label: "Cancelado" },
];

const PRAZO_FILTER_OPTIONS = [
  { value: "em_dia", label: "Em dia / No prazo" },
  { value: "vence_hoje", label: "Vence hoje" },
  { value: "atrasado", label: "Atrasada / Fora do prazo" },
  { value: "pausado", label: "Prazo pausado (suspensa)" },
  { value: "cancelado", label: "Encerrada (cancelada)" },
];

const SORT_OPTIONS = [
  { value: "data_desc", label: "Data (mais recentes)" },
  { value: "data_asc", label: "Data (mais antigas)" },
  { value: "num_desc", label: "Nº (maior → menor)" },
  { value: "num_asc", label: "Nº (menor → maior)" },
  { value: "prazo_asc", label: "Menor prazo restante" },
];

function getItemStatusFilterKey(item) {
  if (isFinalizadoStatus(item?.status)) {
    return item?.entregueNoPrazo === false
      ? "FINALIZADO_FORA_PRAZO"
      : "FINALIZADO_NO_PRAZO";
  }
  if (isCanceladoStatus(item?.status)) return "CANCELADO";
  const key = normalizeStatusKey(item?.status || "PENDENTE");
  if (key === "EM ANALISE") return "EM ANÁLISE";
  if (key === "RELATORIO") return "RELATÓRIO";
  return key || "PENDENTE";
}

function getItemPrazoFilterKey(item) {
  if (isCanceladoStatus(item?.status)) return "cancelado";
  if (isSuspensoStatus(item?.status)) return "pausado";
  if (isFinalizadoStatus(item?.status)) {
    return item?.entregueNoPrazo === false ? "atrasado" : "em_dia";
  }
  if (typeof item?.diasRestantes !== "number") return "em_dia";
  if (item.diasRestantes < 0) return "atrasado";
  if (item.diasRestantes === 0) return "vence_hoje";
  return "em_dia";
}

function HeaderFilterPopover({
  label,
  active = false,
  activeCount = 0,
  widthClass = "w-72",
  popoverWidth = 288,
  children,
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const effectiveW = Math.min(popoverWidth, window.innerWidth - 24);
    const clampedLeft = Math.min(
      Math.max(rect.left, 12),
      Math.max(12, window.innerWidth - effectiveW - 12)
    );
    return {
      top: rect.bottom + 6,
      left: clampedLeft,
    };
  }, [popoverWidth]);

  const handleToggle = () => {
    setOpen((prev) => {
      if (prev) return false;
      const nextCoords = computeCoords();
      if (nextCoords) setCoords(nextCoords);
      return true;
    });
  };

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(e) {
      if (
        triggerRef.current?.contains(e.target) ||
        popoverRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") setOpen(false);
    }

    function handlePositionUpdate() {
      const nextCoords = computeCoords();
      if (nextCoords) setCoords(nextCoords);
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handlePositionUpdate, true);
    window.addEventListener("resize", handlePositionUpdate);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handlePositionUpdate, true);
      window.removeEventListener("resize", handlePositionUpdate);
    };
  }, [open, computeCoords]);

  return (
    <div className="inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        className={cn(
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-1 -ml-1.5 text-left text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer",
          active
            ? "bg-red-500/12 text-red-700 dark:text-red-300"
            : open
            ? "bg-zinc-200/70 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
            : "text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100"
        )}
      >
        <span>{label}</span>
        <Filter
          className={cn(
            "h-3 w-3 shrink-0",
            active
              ? "text-red-600 dark:text-red-400 fill-red-600/20 dark:fill-red-400/20"
              : "opacity-60"
          )}
        />
        {activeCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold bg-red-600 text-white normal-case tracking-normal">
            {activeCount}
          </span>
        )}
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                }}
                className={cn(
                  "z-50 max-w-[calc(100vw-24px)] rounded-xl border border-zinc-200 bg-white/98 p-3 text-zinc-950 shadow-2xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/98 dark:text-zinc-50",
                  widthClass
                )}
              >
                {typeof children === "function"
                  ? children({ close: () => setOpen(false) })
                  : children}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

function ChecklistColumnBody({
  title,
  options,
  selectedValues,
  onToggleValue,
  onClear,
  searchable = false,
  searchPlaceholder = "Buscar...",
  extraTopContent = null,
}) {
  const [query, setQuery] = useState("");

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("pt-BR");
    if (!q) return options;
    return options.filter((opt) =>
      opt.label.toLocaleLowerCase("pt-BR").includes(q)
    );
  }, [options, query]);

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  return (
    <div className="space-y-2.5 min-w-0">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
          {title}
        </span>
        {selectedValues.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400 shrink-0 cursor-pointer"
          >
            Limpar ({selectedValues.length})
          </button>
        )}
      </div>

      {extraTopContent}

      {searchable && (
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-red-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
        {filteredOptions.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Nenhuma opção encontrada.
          </div>
        ) : (
          filteredOptions.map((opt) => {
            const checked = selectedSet.has(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onToggleValue(opt.value)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                  checked
                    ? "bg-red-500/10 text-red-700 dark:text-red-300 font-medium"
                    : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "h-3.5 w-3.5 rounded border flex items-center justify-center shrink-0 transition-colors",
                      checked
                        ? "bg-red-600 border-red-600 text-white"
                        : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    )}
                  >
                    {checked && <Check className="h-2.5 w-2.5" />}
                  </span>
                  {opt.color && (
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                  )}
                  <span className="truncate">{opt.label}</span>
                </div>
                {typeof opt.count === "number" && (
                  <span className="text-[11px] text-zinc-400 shrink-0">
                    {opt.count}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function CheckboxHeaderFilterContent({ onClose, ...rest }) {
  return (
    <div className="space-y-2.5">
      <ChecklistColumnBody {...rest} />
      <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 flex justify-end">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onClose}
          className="h-7 px-2.5 text-xs"
        >
          Fechar
        </Button>
      </div>
    </div>
  );
}

function DualCheckboxHeaderFilterContent({ left, right, onClearAll, onClose }) {
  const totalSelected =
    (left.selectedValues?.length || 0) + (right.selectedValues?.length || 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-100 dark:divide-zinc-800/80">
        <div className="min-w-0">
          <ChecklistColumnBody {...left} />
        </div>
        <div className="pt-3 sm:pt-0 sm:pl-4 min-w-0">
          <ChecklistColumnBody {...right} />
        </div>
      </div>

      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
        {totalSelected > 0 ? (
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400 cursor-pointer"
          >
            Limpar ambos ({totalSelected})
          </button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onClose}
          className="h-7 px-2.5 text-xs"
        >
          Fechar
        </Button>
      </div>
    </div>
  );
}

function formatBrDate(iso) {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatBrDateTime(iso) {
  if (!iso) return "—";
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
}

function getDisplayStatusLabel(item) {
  if (!item) return "—";
  if (isFinalizadoStatus(item.status)) {
    if (item.entregueNoPrazo === true) return "Finalizado no prazo";
    if (item.entregueNoPrazo === false) return "Finalizado fora do prazo";
    return "Finalizado";
  }
  if (isCanceladoStatus(item.status)) {
    return "Cancelado";
  }
  return item.status || "pendente";
}

function getStatusBadgeClasses(item) {
  if (!item) return "";
  if (isFinalizadoStatus(item.status)) {
    return item.entregueNoPrazo === false
      ? "border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300"
      : "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
  }
  if (isCanceladoStatus(item.status)) {
    return "border-zinc-400/40 bg-zinc-500/10 text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-300";
  }
  if (isSuspensoStatus(item.status)) {
    return "border-purple-500/35 bg-purple-500/12 text-purple-700 dark:text-purple-300 hover:bg-purple-500/20";
  }
  if (isCampoStatus(item.status)) {
    return "border-blue-500/35 bg-blue-500/12 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20";
  }
  if (isPendenteStatus(item.status)) {
    return "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20";
  }
  return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/20";
}

function getPrazoBadge(item) {
  if (!item) return { label: "—", cls: "" };
  if (isCanceladoStatus(item.status)) {
    return {
      label: "Encerrada (cancelada)",
      cls: "text-zinc-500 dark:text-zinc-400",
    };
  }
  if (isFinalizadoStatus(item.status)) {
    if (item.entregueNoPrazo === true) {
      return {
        label: "Entregue no prazo",
        cls: "text-emerald-600 dark:text-emerald-400",
      };
    }
    return {
      label: "Entregue fora do prazo",
      cls: "text-red-600 dark:text-red-400",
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

export default function TratarSindicanciasPage() {
  const { apiFetch } = useApiAuth();

  const [sindicancias, setSindicancias] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [hasMore, setHasMore] = useState(false);
  const [nextCursorId, setNextCursorId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sseEnabled, setSseEnabled] = useState(false);
  const [sseStatus, setSseStatus] = useState("connecting");
  const [recentRealtimeIds, setRecentRealtimeIds] = useState(() => new Set());
  const hasHydratedRef = useRef(false);
  const lastSyncMsRef = useRef(0);
  const hasMoreRef = useRef(false);
  const nextCursorIdRef = useRef(null);
  const sindicanciasRef = useRef([]);
  const sindicanciasCountRef = useRef(0);
  const minhasPermissoesRef = useRef({});
  const selfUpdatedVersionsRef = useRef(new Map());
  const highlightTimersRef = useRef(new Map());

  const podeAlterarStatusLivre = Boolean(minhasPermissoes?.alterar_status_sind);
  const podeEditarDados = Boolean(minhasPermissoes?.editar_dados_sind);

  const [searchTerm, setSearchTerm] = useState("");
  const [numeroFilter, setNumeroFilter] = useState("");
  const [clienteFilter, setClienteFilter] = useState([]);
  const [tipoFilter, setTipoFilter] = useState([]);
  const [tipoVeiculoFilter, setTipoVeiculoFilter] = useState([]);
  const [analistaFilter, setAnalistaFilter] = useState([]);
  const [agenteFilter, setAgenteFilter] = useState([]);
  const [prazoFilter, setPrazoFilter] = useState([]);
  const [statusFilter, setStatusFilter] = useState([]);
  const [sortBy, setSortBy] = useState("data_desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [showDashboards, setShowDashboards] = useState(true);

  // Agentes (carregamento sob demanda ao selecionar CAMPO)
  const [agentes, setAgentes] = useState([]);
  const [agentesLoaded, setAgentesLoaded] = useState(false);
  const [loadingAgentes, setLoadingAgentes] = useState(false);

  // Pareceres do SCI2 (carregamento sob demanda ao abrir modal de finalização)
  const [pareceres, setPareceres] = useState([]);
  const [pareceresLoaded, setPareceresLoaded] = useState(false);
  const [loadingPareceres, setLoadingPareceres] = useState(false);
  const [finalizarModalOpen, setFinalizarModalOpen] = useState(false);
  const [selectedParecerId, setSelectedParecerId] = useState("");

  // Opções sob demanda para edição de dados (editar_dados_sind)
  const [opcoesEdicao, setOpcoesEdicao] = useState({
    tiposServico: [],
    tiposVeiculo: [],
    analistas: [],
  });
  const [opcoesLoaded, setOpcoesLoaded] = useState(false);
  const [loadingOpcoes, setLoadingOpcoes] = useState(false);

  // Sheet de tratativa e edição de dados
  const [activeItemId, setActiveItemId] = useState(null);
  const [selectedNextStatus, setSelectedNextStatus] = useState("");
  const [selectedAgenteId, setSelectedAgenteId] = useState("");
  const [observacao, setObservacao] = useState("");
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [sheetReferenceMs, setSheetReferenceMs] = useState(0);
  const [editingDados, setEditingDados] = useState(false);
  const [savingDados, setSavingDados] = useState(false);
  const [editDadosForm, setEditDadosForm] = useState({
    nomeTipoSindicancia: "",
    nomeTipoVeiculo: "",
    nomeAnalista: "",
    cidade: "",
    estado: "",
    placa: "",
    agenteId: "",
  });
  const activeItemIdRef = useRef(null);
  const selectedNextStatusRef = useRef("");

  useEffect(() => {
    hasMoreRef.current = hasMore;
    nextCursorIdRef.current = nextCursorId;
    sindicanciasRef.current = sindicancias;
    sindicanciasCountRef.current = sindicancias.length;
    minhasPermissoesRef.current = minhasPermissoes;
  }, [hasMore, nextCursorId, sindicancias, minhasPermissoes]);

  useEffect(() => {
    activeItemIdRef.current = activeItemId;
    selectedNextStatusRef.current = selectedNextStatus;
  }, [activeItemId, selectedNextStatus]);

  useEffect(() => {
    const timers = highlightTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const markRowsAsRecentlyUpdated = useCallback((ids) => {
    if (!Array.isArray(ids) || ids.length === 0) return;
    setRecentRealtimeIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
    for (const id of ids) {
      const existingTimer = highlightTimersRef.current.get(id);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        highlightTimersRef.current.delete(id);
        setRecentRealtimeIds((prev) => {
          if (!prev.has(id)) return prev;
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }, 4500);
      highlightTimersRef.current.set(id, timer);
    }
  }, []);

  const fetchTratativas = useCallback(
    async ({ silent = false, limit = INITIAL_DB_LIMIT } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);

      try {
        const safeLimit = Math.max(INITIAL_DB_LIMIT, limit);
        const response = await apiFetch(`${API_ENDPOINT}?limit=${safeLimit}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao carregar sindicâncias", {
            description:
              data?.error || "Não foi possível obter a lista de tratativas.",
          });
          return;
        }

        const list = Array.isArray(data?.sindicancias) ? data.sindicancias : [];
        const nextMore = Boolean(data?.hasMore);
        const nextCursor = data?.nextCursorId || null;
        const nextPermissoes =
          data?.minhasPermissoes && typeof data.minhasPermissoes === "object"
            ? data.minhasPermissoes
            : minhasPermissoesRef.current;
        const syncMs =
          typeof data?.serverNowMs === "number" && data.serverNowMs > 0
            ? data.serverNowMs
            : Date.now();

        lastSyncMsRef.current = syncMs;
        sindicanciasRef.current = list;
        hasMoreRef.current = nextMore;
        nextCursorIdRef.current = nextCursor;
        minhasPermissoesRef.current = nextPermissoes;
        setSindicancias(list);
        setHasMore(nextMore);
        setNextCursorId(nextCursor);
        setMinhasPermissoes(nextPermissoes);
        writeStoredDataCache({
          sindicancias: list,
          hasMore: nextMore,
          nextCursorId: nextCursor,
          minhasPermissoes: nextPermissoes,
          lastSyncMs: syncMs,
        });
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível comunicar com o servidor.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiFetch]
  );

  const handleLoadMore = useCallback(async () => {
    if (!hasMore || !nextCursorId || loadingMore || refreshing) return;

    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        cursorId: nextCursorId,
        limit: String(MORE_DB_LIMIT),
      });
      const response = await apiFetch(`${API_ENDPOINT}?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Erro ao buscar mais casos", {
          description:
            data?.error || "Não foi possível carregar mais sindicâncias.",
        });
        return;
      }

      const incoming = Array.isArray(data?.sindicancias)
        ? data.sindicancias
        : [];
      const nextMore = Boolean(data?.hasMore);
      const nextCursor = data?.nextCursorId || null;
      const syncMs = lastSyncMsRef.current || Date.now();

      setSindicancias((prev) => {
        const merged = [...prev];
        const existingIds = new Set(prev.map((item) => item.id));
        for (const item of incoming) {
          if (!existingIds.has(item.id)) {
            existingIds.add(item.id);
            merged.push(item);
          }
        }
        writeStoredDataCache({
          sindicancias: merged,
          hasMore: nextMore,
          nextCursorId: nextCursor,
          minhasPermissoes: minhasPermissoesRef.current,
          lastSyncMs: syncMs,
        });
        return merged;
      });
      setHasMore(nextMore);
      setNextCursorId(nextCursor);

      if (incoming.length > 0) {
        toast.success(`+${incoming.length} caso(s) carregado(s)`, {
          description: nextMore
            ? "Existem mais registros disponíveis no banco."
            : "Todos os registros disponíveis já foram carregados.",
        });
      } else {
        toast.info("Sem novos registros", {
          description: "Não há mais sindicâncias para carregar.",
        });
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível buscar mais casos no servidor.",
      });
    } finally {
      setLoadingMore(false);
    }
  }, [apiFetch, hasMore, nextCursorId, loadingMore, refreshing]);

  useEffect(() => {
    let isMounted = true;

    async function initialLoad() {
      // Microtask antes de restaurar cache garante ausência de setState síncrono no effect
      await Promise.resolve();
      if (!isMounted) return;

      const uiCached = readStoredUiState();
      if (uiCached) {
        const f = uiCached.filters || {};
        if (typeof f.searchTerm === "string") setSearchTerm(f.searchTerm);
        if (typeof f.numeroFilter === "string") setNumeroFilter(f.numeroFilter);
        if (Array.isArray(f.clienteFilter)) setClienteFilter(f.clienteFilter);
        if (Array.isArray(f.tipoFilter)) setTipoFilter(f.tipoFilter);
        if (Array.isArray(f.tipoVeiculoFilter)) {
          setTipoVeiculoFilter(f.tipoVeiculoFilter);
        }
        if (Array.isArray(f.analistaFilter)) {
          setAnalistaFilter(f.analistaFilter);
        }
        if (Array.isArray(f.agenteFilter)) setAgenteFilter(f.agenteFilter);
        if (Array.isArray(f.prazoFilter)) setPrazoFilter(f.prazoFilter);
        if (Array.isArray(f.statusFilter)) setStatusFilter(f.statusFilter);
        if (typeof f.sortBy === "string") setSortBy(f.sortBy);
        if (Number.isInteger(uiCached.currentPage) && uiCached.currentPage >= 1) {
          setCurrentPage(uiCached.currentPage);
        }
        if (typeof uiCached.showDashboards === "boolean") {
          setShowDashboards(uiCached.showDashboards);
        }
      }

      const dataCached = readStoredDataCache();
      if (dataCached) {
        lastSyncMsRef.current =
          typeof dataCached.lastSyncMs === "number" && dataCached.lastSyncMs > 0
            ? dataCached.lastSyncMs
            : dataCached.cachedAt;
        const cachedPerms =
          dataCached.minhasPermissoes &&
          typeof dataCached.minhasPermissoes === "object"
            ? dataCached.minhasPermissoes
            : {};
        sindicanciasRef.current = dataCached.sindicancias;
        hasMoreRef.current = Boolean(dataCached.hasMore);
        nextCursorIdRef.current = dataCached.nextCursorId || null;
        minhasPermissoesRef.current = cachedPerms;
        setSindicancias(dataCached.sindicancias);
        setHasMore(Boolean(dataCached.hasMore));
        setNextCursorId(dataCached.nextCursorId || null);
        setMinhasPermissoes(cachedPerms);
        setLoading(false);
        hasHydratedRef.current = true;
        setSseEnabled(true);
        return;
      }

      const targetLimit = Math.max(
        INITIAL_DB_LIMIT,
        Number.isInteger(uiCached?.loadedCount) ? uiCached.loadedCount : 0
      );

      try {
        const response = await apiFetch(
          `${API_ENDPOINT}?limit=${targetLimit}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json().catch(() => ({}));
        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar sindicâncias", {
            description:
              data?.error || "Não foi possível obter a lista de tratativas.",
          });
          lastSyncMsRef.current = Date.now() - 2000;
          return;
        }

        const list = Array.isArray(data?.sindicancias) ? data.sindicancias : [];
        const nextMore = Boolean(data?.hasMore);
        const nextCursor = data?.nextCursorId || null;
        const nextPermissoes =
          data?.minhasPermissoes && typeof data.minhasPermissoes === "object"
            ? data.minhasPermissoes
            : {};
        const syncMs =
          typeof data?.serverNowMs === "number" && data.serverNowMs > 0
            ? data.serverNowMs
            : Date.now();

        lastSyncMsRef.current = syncMs;
        sindicanciasRef.current = list;
        hasMoreRef.current = nextMore;
        nextCursorIdRef.current = nextCursor;
        minhasPermissoesRef.current = nextPermissoes;
        setSindicancias(list);
        setHasMore(nextMore);
        setNextCursorId(nextCursor);
        setMinhasPermissoes(nextPermissoes);
        writeStoredDataCache({
          sindicancias: list,
          hasMore: nextMore,
          nextCursorId: nextCursor,
          minhasPermissoes: nextPermissoes,
          lastSyncMs: syncMs,
        });
      } catch {
        if (isMounted) {
          lastSyncMsRef.current = Date.now() - 2000;
          toast.error("Falha de conexão", {
            description: "Não foi possível comunicar com o servidor.",
          });
        }
      } finally {
        if (isMounted) {
          hasHydratedRef.current = true;
          setLoading(false);
          setSseEnabled(true);
        }
      }
    }

    initialLoad();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  // Conexão SSE contínua para múltiplos analistas (rotação limpa antes do limite de 3600s do Cloud Run + reconexão com cursor)
  useEffect(() => {
    if (!sseEnabled) return undefined;

    let isUnmounted = false;
    let currentAbort = null;
    let reconnectTimer = null;
    let watchdogTimer = null;
    let backoffAttempt = 0;
    let lastActivityAt = Date.now();

    const clearReconnectTimer = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = ({ immediate = false, resetBackoff = false } = {}) => {
      if (isUnmounted) return;
      clearReconnectTimer();
      if (resetBackoff) {
        backoffAttempt = 0;
      }

      const delayMs = immediate
        ? 400 + Math.floor(Math.random() * 800)
        : Math.min(30000, 1500 * 2 ** backoffAttempt) +
          Math.floor(Math.random() * 1000);

      if (!immediate && backoffAttempt < 5) {
        backoffAttempt += 1;
      }

      reconnectTimer = setTimeout(() => {
        connectStream();
      }, delayMs);
    };

    const applyRealtimeUpserts = (incomingItems) => {
      if (!Array.isArray(incomingItems) || incomingItems.length === 0) return;

      const prev = sindicanciasRef.current || [];
      const prevMap = new Map(prev.map((item) => [item.id, item]));
      const nextMap = new Map(prevMap);
      const changedOtherIds = [];
      const changedOtherDescriptions = [];
      let updatedOpenItem = null;
      let oldestLoadedMs = Number.MAX_SAFE_INTEGER;

      for (const existing of prev) {
        const ms = getDateMillisDesc(existing.dataSindicancia);
        if (ms > 0 && ms < oldestLoadedMs) {
          oldestLoadedMs = ms;
        }
      }
      if (prev.length === 0 || oldestLoadedMs === Number.MAX_SAFE_INTEGER) {
        oldestLoadedMs = 0;
      }

      let mutated = false;
      let insertedNew = false;

      for (const incoming of incomingItems) {
        if (!incoming?.id) continue;
        const prevItem = prevMap.get(incoming.id);

        if (!prevItem) {
          const incomingMs = getDateMillisDesc(incoming.dataSindicancia);
          if (
            !hasMoreRef.current ||
            prev.length === 0 ||
            incomingMs >= oldestLoadedMs
          ) {
            nextMap.set(incoming.id, incoming);
            insertedNew = true;
            mutated = true;
            changedOtherIds.push(incoming.id);
            changedOtherDescriptions.push(
              `Nova sindicância #${incoming.numeroSindicancia ?? "—"}`
            );
          }
          continue;
        }

        const sameVersion =
          prevItem.atualizadoEm &&
          incoming.atualizadoEm &&
          prevItem.atualizadoEm === incoming.atualizadoEm &&
          normalizeStatusKey(prevItem.status) ===
            normalizeStatusKey(incoming.status) &&
          (prevItem.historico?.length || 0) ===
            (incoming.historico?.length || 0);

        if (sameVersion) continue;

        const mergedItem = mergeIncomingSindicancia(prevItem, incoming);
        nextMap.set(incoming.id, mergedItem);
        mutated = true;

        const selfVersion = selfUpdatedVersionsRef.current.get(incoming.id);
        const isSelfUpdate =
          Boolean(selfVersion) &&
          Boolean(incoming.atualizadoEm) &&
          selfVersion === incoming.atualizadoEm;

        if (isSelfUpdate) {
          selfUpdatedVersionsRef.current.delete(incoming.id);
        } else {
          changedOtherIds.push(incoming.id);
          const lastEntry =
            Array.isArray(mergedItem.historico) &&
            mergedItem.historico.length > 0
              ? mergedItem.historico[mergedItem.historico.length - 1]
              : null;
          const actor = lastEntry?.alteradoPor
            ? ` por ${lastEntry.alteradoPor}`
            : "";
          changedOtherDescriptions.push(
            `#${mergedItem.numeroSindicancia ?? "—"} → ${getDisplayStatusLabel(
              mergedItem
            )}${actor}`
          );

          if (incoming.id === activeItemIdRef.current) {
            updatedOpenItem = mergedItem;
          }
        }
      }

      if (!mutated) return;

      const nextList = insertedNew
        ? Array.from(nextMap.values()).sort(
            (a, b) =>
              getDateMillisDesc(b.dataSindicancia) -
              getDateMillisDesc(a.dataSindicancia)
          )
        : prev.map((item) => nextMap.get(item.id) || item);

      sindicanciasRef.current = nextList;
      setSindicancias(nextList);
      writeStoredDataCache({
        sindicancias: nextList,
        hasMore: hasMoreRef.current,
        nextCursorId: nextCursorIdRef.current,
        minhasPermissoes: minhasPermissoesRef.current,
        lastSyncMs: lastSyncMsRef.current || Date.now(),
      });

      if (changedOtherIds.length > 0) {
        markRowsAsRecentlyUpdated(changedOtherIds);
        toast.info(
          changedOtherIds.length === 1
            ? "Sindicância atualizada em tempo real"
            : `${changedOtherIds.length} sindicâncias atualizadas`,
          {
            description:
              changedOtherDescriptions.slice(0, 2).join(" • ") +
              (changedOtherDescriptions.length > 2
                ? ` (+${changedOtherDescriptions.length - 2})`
                : ""),
          }
        );
      }

      if (updatedOpenItem) {
        const allowFree = Boolean(
          minhasPermissoesRef.current?.alterar_status_sind
        );
        const nextAllowed = getAllowedTransitions({
          currentStatus: updatedOpenItem.status,
          statusAntesSuspensao: updatedOpenItem.statusAntesSuspensao,
          allowAnyOrder: allowFree,
        });
        const currentSelectedKey = normalizeStatusKey(
          selectedNextStatusRef.current
        );
        const stillValid = nextAllowed.allowedStatuses.some(
          (opt) => normalizeStatusKey(opt.status) === currentSelectedKey
        );
        if (!stillValid) {
          setSelectedNextStatus(
            getDefaultTransitionOption(updatedOpenItem, allowFree)
          );
        }
        setSelectedAgenteId(updatedOpenItem.agenteId || "");
        setSheetReferenceMs(Date.now());
      }
    };

    const applyRealtimeRemoved = (removedIds) => {
      if (!Array.isArray(removedIds) || removedIds.length === 0) return;
      const removedSet = new Set(removedIds);
      const prev = sindicanciasRef.current || [];
      if (!prev.some((item) => removedSet.has(item.id))) return;

      const nextList = prev.filter((item) => !removedSet.has(item.id));
      sindicanciasRef.current = nextList;
      setSindicancias(nextList);
      writeStoredDataCache({
        sindicancias: nextList,
        hasMore: hasMoreRef.current,
        nextCursorId: nextCursorIdRef.current,
        minhasPermissoes: minhasPermissoesRef.current,
        lastSyncMs: lastSyncMsRef.current || Date.now(),
      });
    };

    async function connectStream() {
      if (isUnmounted) return;
      clearReconnectTimer();

      if (currentAbort) {
        currentAbort.abort();
      }
      const abortController = new AbortController();
      currentAbort = abortController;
      lastActivityAt = Date.now();

      try {
        // Se ficou offline ou com o computador suspenso além da janela de delta, faz ressincronização completa
        const anchorMs = lastSyncMsRef.current || Date.now() - 2000;
        if (Date.now() - anchorMs > MAX_SSE_LOOKBACK_FOR_FULL_SYNC_MS) {
          await fetchTratativas({
            silent: true,
            limit: Math.max(INITIAL_DB_LIMIT, sindicanciasCountRef.current),
          });
          if (isUnmounted || abortController.signal.aborted) return;
        }

        const sinceQueryMs = Math.max(
          0,
          (lastSyncMsRef.current || Date.now()) - 1500
        );
        const params = new URLSearchParams({
          sinceMs: String(sinceQueryMs),
        });

        const response = await apiFetch(
          `${API_STREAM_ENDPOINT}?${params.toString()}`,
          {
            method: "GET",
            headers: {
              Accept: "text/event-stream",
            },
            signal: abortController.signal,
          }
        );

        if (isUnmounted || abortController.signal.aborted) return;

        if (response.status === 401 || response.status === 403) {
          setSseStatus("unauthorized");
          return;
        }

        if (!response.ok || !response.body) {
          setSseStatus("reconnecting");
          scheduleReconnect();
          return;
        }

        backoffAttempt = 0;
        lastActivityAt = Date.now();
        setSseStatus("connected");

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let serverRequestedRotation = false;

        while (!isUnmounted && !abortController.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;

          lastActivityAt = Date.now();
          buffer += decoder
            .decode(value, { stream: true })
            .replace(/\r\n/g, "\n");

          const rawBlocks = buffer.split("\n\n");
          buffer = rawBlocks.pop() || "";

          for (const block of rawBlocks) {
            if (!block.trim()) continue;

            const lines = block.split("\n");
            let eventType = "message";
            let dataPayload = "";

            for (const line of lines) {
              if (line.startsWith("event:")) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataPayload += line.slice(5).trim();
              }
            }

            if (eventType === "connected") {
              backoffAttempt = 0;
              setSseStatus("connected");
              if (dataPayload) {
                try {
                  const parsed = JSON.parse(dataPayload);
                  if (
                    typeof parsed.serverTimeMs === "number" &&
                    parsed.serverTimeMs > 0
                  ) {
                    lastSyncMsRef.current = Math.max(
                      lastSyncMsRef.current,
                      parsed.serverTimeMs
                    );
                  }
                  if (
                    parsed.minhasPermissoes &&
                    typeof parsed.minhasPermissoes === "object"
                  ) {
                    minhasPermissoesRef.current = parsed.minhasPermissoes;
                    setMinhasPermissoes(parsed.minhasPermissoes);
                    writeStoredDataCache({
                      sindicancias: sindicanciasRef.current,
                      hasMore: hasMoreRef.current,
                      nextCursorId: nextCursorIdRef.current,
                      minhasPermissoes: parsed.minhasPermissoes,
                      lastSyncMs: lastSyncMsRef.current || Date.now(),
                    });
                  }
                } catch {
                  // ignora
                }
              }
            } else if (eventType === "reconnect") {
              // Rotação limpa enviada pelo servidor antes de atingir 3600s no Cloud Run
              serverRequestedRotation = true;
              try {
                await reader.cancel();
              } catch {
                // ignora
              }
              break;
            } else if (eventType === "error") {
              setSseStatus("reconnecting");
              try {
                await reader.cancel();
              } catch {
                // ignora
              }
              break;
            } else if (eventType === "upsert" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                const maxUpdated =
                  typeof parsed.maxUpdatedMs === "number"
                    ? parsed.maxUpdatedMs
                    : 0;
                const srvTime =
                  typeof parsed.serverTimeMs === "number"
                    ? parsed.serverTimeMs
                    : 0;
                lastSyncMsRef.current = Math.max(
                  lastSyncMsRef.current,
                  maxUpdated,
                  srvTime
                );
                if (Array.isArray(parsed.sindicancias)) {
                  applyRealtimeUpserts(parsed.sindicancias);
                }
              } catch {
                // ignora chunk malformado
              }
            } else if (eventType === "removed" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                if (typeof parsed.serverTimeMs === "number") {
                  lastSyncMsRef.current = Math.max(
                    lastSyncMsRef.current,
                    parsed.serverTimeMs
                  );
                }
                if (Array.isArray(parsed.ids)) {
                  applyRealtimeRemoved(parsed.ids);
                }
              } catch {
                // ignora chunk malformado
              }
            }
          }

          if (serverRequestedRotation) break;
        }

        if (!isUnmounted && !abortController.signal.aborted) {
          if (serverRequestedRotation) {
            scheduleReconnect({ immediate: true, resetBackoff: true });
          } else {
            setSseStatus("reconnecting");
            scheduleReconnect();
          }
        }
      } catch (err) {
        if (err?.name === "AbortError" || isUnmounted) return;
        setSseStatus("reconnecting");
        scheduleReconnect();
      }
    }

    const initialTimer = setTimeout(() => {
      connectStream();
    }, 0);

    // Watchdog: se ficar 50s sem receber sequer o keepalive de 20s (ex.: hibernação), força nova conexão
    watchdogTimer = setInterval(() => {
      if (isUnmounted) return;
      if (Date.now() - lastActivityAt > SSE_STALE_WATCHDOG_MS) {
        setSseStatus("reconnecting");
        connectStream();
      }
    }, 15000);

    const handleOnline = () => {
      if (isUnmounted) return;
      backoffAttempt = 0;
      setSseStatus("reconnecting");
      connectStream();
    };

    window.addEventListener("online", handleOnline);

    return () => {
      isUnmounted = true;
      clearTimeout(initialTimer);
      clearReconnectTimer();
      if (watchdogTimer) clearInterval(watchdogTimer);
      window.removeEventListener("online", handleOnline);
      if (currentAbort) currentAbort.abort();
    };
  }, [sseEnabled, apiFetch, fetchTratativas, markRowsAsRecentlyUpdated]);

  // Persiste filtros, ordenação, página atual e quantidade carregada para não perder o estado ao navegar
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    writeStoredUiState({
      filters: {
        searchTerm,
        numeroFilter,
        clienteFilter,
        tipoFilter,
        tipoVeiculoFilter,
        analistaFilter,
        agenteFilter,
        prazoFilter,
        statusFilter,
        sortBy,
      },
      currentPage,
      showDashboards,
      loadedCount: Math.max(INITIAL_DB_LIMIT, sindicancias.length),
    });
  }, [
    searchTerm,
    numeroFilter,
    clienteFilter,
    tipoFilter,
    tipoVeiculoFilter,
    analistaFilter,
    agenteFilter,
    prazoFilter,
    statusFilter,
    sortBy,
    currentPage,
    showDashboards,
    sindicancias.length,
  ]);

  const loadPareceresIfNeeded = useCallback(
    async ({ force = false } = {}) => {
      if (loadingPareceres) return;
      if (pareceresLoaded && !force) return;

      setLoadingPareceres(true);
      try {
        const response = await apiFetch(`${API_ENDPOINT}?scope=pareceres`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao carregar pareceres", {
            description:
              data?.error ||
              "Não foi possível consultar a lista de pareceres no SCI2.",
          });
          return;
        }

        setPareceres(Array.isArray(data?.pareceres) ? data.pareceres : []);
        setPareceresLoaded(true);
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível consultar os pareceres no servidor.",
        });
      } finally {
        setLoadingPareceres(false);
      }
    },
    [apiFetch, loadingPareceres, pareceresLoaded]
  );

  const loadAgentesIfNeeded = useCallback(
    async ({ force = false } = {}) => {
      if (loadingAgentes) return;
      if (agentesLoaded && !force) return;

      setLoadingAgentes(true);
      try {
        const response = await apiFetch(`${API_ENDPOINT}?scope=agentes`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao carregar agentes", {
            description:
              data?.error ||
              "Não foi possível consultar a lista de agentes disponíveis.",
          });
          return;
        }

        setAgentes(Array.isArray(data?.agentes) ? data.agentes : []);
        setAgentesLoaded(true);
      } catch {
        toast.error("Falha de conexão", {
          description: "Erro ao buscar os agentes no servidor.",
        });
      } finally {
        setLoadingAgentes(false);
      }
    },
    [apiFetch, agentesLoaded, loadingAgentes]
  );

  const loadOpcoesIfNeeded = useCallback(
    async ({ force = false } = {}) => {
      if (!podeEditarDados || loadingOpcoes) return;
      if (opcoesLoaded && !force) return;

      setLoadingOpcoes(true);
      try {
        const response = await apiFetch(`${API_ENDPOINT}?scope=opcoes`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao carregar opções de edição", {
            description:
              data?.error ||
              "Não foi possível consultar as opções configuradas.",
          });
          return;
        }

        setOpcoesEdicao({
          tiposServico: Array.isArray(data?.tiposServico)
            ? data.tiposServico
            : [],
          tiposVeiculo: Array.isArray(data?.tiposVeiculo)
            ? data.tiposVeiculo
            : [],
          analistas: Array.isArray(data?.analistas) ? data.analistas : [],
        });
        setOpcoesLoaded(true);
      } catch {
        toast.error("Falha de conexão", {
          description: "Erro ao consultar opções de edição.",
        });
      } finally {
        setLoadingOpcoes(false);
      }
    },
    [apiFetch, podeEditarDados, loadingOpcoes, opcoesLoaded]
  );

  const activeItem = useMemo(
    () => sindicancias.find((s) => s.id === activeItemId) || null,
    [sindicancias, activeItemId]
  );

  const openTratativaSheet = useCallback(
    (item) => {
      if (!item) return;
      const nowMs = Date.now();
      const defaultOption = getDefaultTransitionOption(
        item,
        podeAlterarStatusLivre
      );

      setActiveItemId(item.id);
      setSheetReferenceMs(nowMs);
      setSelectedNextStatus(defaultOption);
      setSelectedAgenteId(item.agenteId || "");
      setObservacao("");
      setEditingDados(false);
      setEditDadosForm({
        nomeTipoSindicancia: item.nomeTipoSindicancia || "",
        nomeTipoVeiculo: item.nomeTipoVeiculo || "",
        nomeAnalista: item.nomeAnalista || "",
        cidade: item.cidade || "",
        estado: item.estado || "",
        placa: item.placa || "",
        agenteId: item.agenteId || "",
      });

      if (isCampoStatus(defaultOption)) {
        loadAgentesIfNeeded();
      }
    },
    [loadAgentesIfNeeded, podeAlterarStatusLivre]
  );

  const closeTratativaSheet = useCallback(() => {
    if (savingUpdate || savingDados) return;
    setActiveItemId(null);
    setSelectedNextStatus("");
    setSelectedAgenteId("");
    setObservacao("");
    setEditingDados(false);
  }, [savingUpdate, savingDados]);

  const handleOpenEditDados = useCallback(() => {
    if (!podeEditarDados || !activeItem) return;
    setEditDadosForm({
      nomeTipoSindicancia: activeItem.nomeTipoSindicancia || "",
      nomeTipoVeiculo: activeItem.nomeTipoVeiculo || "",
      nomeAnalista: activeItem.nomeAnalista || "",
      cidade: activeItem.cidade || "",
      estado: activeItem.estado || "",
      placa: activeItem.placa || "",
      agenteId: activeItem.agenteId || "",
    });
    setEditingDados(true);
    loadOpcoesIfNeeded();
    loadAgentesIfNeeded();
  }, [podeEditarDados, activeItem, loadOpcoesIfNeeded, loadAgentesIfNeeded]);

  const handleSelectStatusOption = useCallback(
    (statusValue) => {
      setSelectedNextStatus(statusValue);
      if (isCampoStatus(statusValue)) {
        loadAgentesIfNeeded();
      }
    },
    [loadAgentesIfNeeded]
  );

  const activeTransitions = useMemo(() => {
    if (!activeItem) return null;
    return getAllowedTransitions({
      currentStatus: activeItem.status,
      statusAntesSuspensao: activeItem.statusAntesSuspensao,
      allowAnyOrder: podeAlterarStatusLivre,
    });
  }, [activeItem, podeAlterarStatusLivre]);

  const servicoSuggestions = useMemo(
    () =>
      mergeDistinctStrings(
        opcoesEdicao.tiposServico,
        sindicancias.map((s) => s.nomeTipoSindicancia)
      ),
    [opcoesEdicao.tiposServico, sindicancias]
  );

  const veiculoSuggestions = useMemo(
    () =>
      mergeDistinctStrings(
        opcoesEdicao.tiposVeiculo,
        sindicancias.map((s) => s.nomeTipoVeiculo)
      ),
    [opcoesEdicao.tiposVeiculo, sindicancias]
  );

  const analistaSuggestions = useMemo(
    () =>
      mergeDistinctStrings(
        opcoesEdicao.analistas,
        sindicancias.map((s) => s.nomeAnalista)
      ),
    [opcoesEdicao.analistas, sindicancias]
  );

  const finalizacaoPreview = useMemo(() => {
    if (!activeItem || !isFinalizadoStatus(selectedNextStatus)) return null;
    const calc = calculateSindicanciaPrazo({
      dataAbertura: activeItem.dataSindicancia,
      prazoDias: activeItem.prazoDias,
      historico: activeItem.historico,
      diasSuspensosStored: activeItem.diasSuspensos,
      suspensoEm: activeItem.suspensoEm,
      currentStatus: activeItem.status,
      referenceMs: sheetReferenceMs || undefined,
    });
    const entregueNoPrazo =
      typeof calc.entregueNoPrazo === "boolean"
        ? calc.entregueNoPrazo
        : typeof calc.diasRestantes === "number"
        ? calc.diasRestantes >= 0
        : false;

    return {
      ...calc,
      entregueNoPrazo,
    };
  }, [activeItem, selectedNextStatus, sheetReferenceMs]);

  const agenteSelectOptions = useMemo(() => {
    const itemUf = (activeItem?.estado || "").trim().toUpperCase();
    const sorted = [...agentes].sort((a, b) => {
      const aMatch = itemUf && a.uf === itemUf ? 0 : 1;
      const bMatch = itemUf && b.uf === itemUf ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });

    return sorted.map((ag) => {
      const parts = [];
      if (ag.cidade || ag.uf) {
        parts.push(`${ag.cidade || "—"}/${ag.uf || "—"}`);
      }
      if (ag.nomeGrupo) parts.push(ag.nomeGrupo);
      if (itemUf && ag.uf === itemUf) parts.push("Mesma UF");

      return {
        value: ag.id,
        label: ag.nome,
        description: parts.join(" • ") || "Agente de campo",
        icon: UserCheck,
      };
    });
  }, [agentes, activeItem]);

  const parecerSelectOptions = useMemo(
    () =>
      pareceres.map((p) => ({
        value: String(p.value),
        label: p.label,
        description: `Parecer #${p.value}`,
      })),
    [pareceres]
  );

  const selectedParecerObj = useMemo(
    () =>
      pareceres.find((p) => String(p.value) === String(selectedParecerId)) ||
      null,
    [pareceres, selectedParecerId]
  );

  const handleOpenFinalizarModal = useCallback(() => {
    if (!activeItem || !isFinalizadoStatus(selectedNextStatus)) return;
    setSelectedParecerId("");
    setFinalizarModalOpen(true);
    loadPareceresIfNeeded();
  }, [activeItem, selectedNextStatus, loadPareceresIfNeeded]);

  const handleCloseFinalizarModal = useCallback(() => {
    if (savingUpdate) return;
    setFinalizarModalOpen(false);
    setSelectedParecerId("");
  }, [savingUpdate]);

  const handleConfirmStatusUpdate = async ({
    ismId: overrideIsmId = null,
    parecerLabel: overrideParecerLabel = "",
  } = {}) => {
    if (!activeItem || !selectedNextStatus) return;

    if (isFinalizadoStatus(selectedNextStatus) && overrideIsmId === null) {
      handleOpenFinalizarModal();
      return;
    }

    if (isCampoStatus(selectedNextStatus) && !selectedAgenteId) {
      toast.warning("Agente obrigatório", {
        description:
          "Selecione o agente de campo responsável antes de atualizar para CAMPO.",
      });
      return;
    }

    setSavingUpdate(true);
    try {
      const response = await apiFetch(API_ENDPOINT, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeItem.id,
          novoStatus: selectedNextStatus,
          expectedStatus: activeItem.status,
          ...(activeItem.atualizadoEm
            ? { expectedUpdatedAt: activeItem.atualizadoEm }
            : {}),
          ...(isCampoStatus(selectedNextStatus)
            ? { agenteId: selectedAgenteId }
            : {}),
          ...(isFinalizadoStatus(selectedNextStatus) && overrideIsmId !== null
            ? {
                ismId: overrideIsmId,
                ...(overrideParecerLabel
                  ? { parecerLabel: overrideParecerLabel }
                  : {}),
              }
            : {}),
          ...(observacao.trim() ? { observacao: observacao.trim() } : {}),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 409 && data?.sindicancia) {
          const synced = data.sindicancia;
          setSindicancias((prev) => {
            const nextList = prev.map((item) =>
              item.id === synced.id
                ? mergeIncomingSindicancia(item, synced)
                : item
            );
            writeStoredDataCache({
              sindicancias: nextList,
              hasMore,
              nextCursorId,
              lastSyncMs: Date.now(),
            });
            return nextList;
          });

          const syncedDefault = getDefaultTransitionOption(
            synced,
            podeAlterarStatusLivre
          );
          setSheetReferenceMs(Date.now());
          setSelectedNextStatus(syncedDefault);
          setSelectedAgenteId(synced.agenteId || "");
          markRowsAsRecentlyUpdated([synced.id]);

          toast.warning("Conflito de edição detectado", {
            description: data?.error,
          });
          return;
        }

        toast.error("Não foi possível atualizar", {
          description:
            data?.error || "Erro ao registrar a atualização de status.",
        });
        return;
      }

      const updated = data?.sindicancia;
      if (updated) {
        if (updated.atualizadoEm) {
          selfUpdatedVersionsRef.current.set(updated.id, updated.atualizadoEm);
        }

        setSindicancias((prev) => {
          const nextList = prev.map((item) =>
            item.id === updated.id
              ? mergeIncomingSindicancia(item, updated)
              : item
          );
          sindicanciasRef.current = nextList;
          writeStoredDataCache({
            sindicancias: nextList,
            hasMore,
            nextCursorId,
            minhasPermissoes,
            lastSyncMs: Date.now(),
          });
          return nextList;
        });

        const nextDefault = getDefaultTransitionOption(
          updated,
          podeAlterarStatusLivre
        );

        setSheetReferenceMs(Date.now());
        setSelectedNextStatus(nextDefault);
        setSelectedAgenteId(updated.agenteId || "");
        setObservacao("");
        setFinalizarModalOpen(false);
        setSelectedParecerId("");

        if (isCampoStatus(nextDefault)) {
          loadAgentesIfNeeded();
        }
      }

      toast.success("Andamento atualizado", {
        description: isFinalizadoStatus(updated?.status)
          ? `Sindicância #${activeItem.numeroSindicancia} marcada como "${getDisplayStatusLabel(
              updated
            )}".`
          : isCanceladoStatus(updated?.status)
          ? `Sindicância #${activeItem.numeroSindicancia} cancelada.`
          : `Status alterado para ${updated?.status || selectedNextStatus}.`,
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Erro ao enviar a atualização para o servidor.",
      });
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleSaveDadosEdit = async () => {
    if (!activeItem || !podeEditarDados) return;

    setSavingDados(true);
    try {
      const response = await apiFetch(API_ENDPOINT, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit_dados",
          id: activeItem.id,
          ...(activeItem.atualizadoEm
            ? { expectedUpdatedAt: activeItem.atualizadoEm }
            : {}),
          nomeTipoSindicancia: editDadosForm.nomeTipoSindicancia.trim(),
          nomeTipoVeiculo: editDadosForm.nomeTipoVeiculo.trim(),
          nomeAnalista: editDadosForm.nomeAnalista.trim(),
          cidade: editDadosForm.cidade.trim(),
          estado: editDadosForm.estado.trim().toUpperCase(),
          placa: editDadosForm.placa.trim().toUpperCase(),
          agenteId: editDadosForm.agenteId || "",
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 409 && data?.sindicancia) {
          const synced = data.sindicancia;
          setSindicancias((prev) => {
            const nextList = prev.map((item) =>
              item.id === synced.id
                ? mergeIncomingSindicancia(item, synced)
                : item
            );
            sindicanciasRef.current = nextList;
            writeStoredDataCache({
              sindicancias: nextList,
              hasMore,
              nextCursorId,
              minhasPermissoes,
              lastSyncMs: Date.now(),
            });
            return nextList;
          });
          setEditDadosForm({
            nomeTipoSindicancia: synced.nomeTipoSindicancia || "",
            nomeTipoVeiculo: synced.nomeTipoVeiculo || "",
            nomeAnalista: synced.nomeAnalista || "",
            cidade: synced.cidade || "",
            estado: synced.estado || "",
            placa: synced.placa || "",
            agenteId: synced.agenteId || "",
          });
          setSelectedAgenteId(synced.agenteId || "");
          markRowsAsRecentlyUpdated([synced.id]);
          toast.warning("Conflito de edição detectado", {
            description: data?.error,
          });
          return;
        }

        toast.error("Não foi possível salvar os dados", {
          description:
            data?.error || "Erro ao atualizar as informações da sindicância.",
        });
        return;
      }

      const updated = data?.sindicancia;
      if (updated) {
        if (updated.atualizadoEm) {
          selfUpdatedVersionsRef.current.set(updated.id, updated.atualizadoEm);
        }

        setSindicancias((prev) => {
          const nextList = prev.map((item) =>
            item.id === updated.id
              ? mergeIncomingSindicancia(item, updated)
              : item
          );
          sindicanciasRef.current = nextList;
          writeStoredDataCache({
            sindicancias: nextList,
            hasMore,
            nextCursorId,
            minhasPermissoes,
            lastSyncMs: Date.now(),
          });
          return nextList;
        });
        setSelectedAgenteId(updated.agenteId || "");
      }

      setEditingDados(false);
      if (data?.unchanged) {
        toast.info("Nenhuma alteração detectada");
      } else {
        toast.success("Dados da sindicância atualizados", {
          description: `As informações da sindicância #${
            activeItem.numeroSindicancia ?? "—"
          } foram salvas.`,
        });
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Erro ao enviar a edição de dados para o servidor.",
      });
    } finally {
      setSavingDados(false);
    }
  };

  const toggleArrayFilter = useCallback((setter, val) => {
    setter((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
    setCurrentPage(1);
  }, []);

  const clearAllFilters = useCallback(() => {
    setSearchTerm("");
    setNumeroFilter("");
    setClienteFilter([]);
    setTipoFilter([]);
    setTipoVeiculoFilter([]);
    setAnalistaFilter([]);
    setAgenteFilter([]);
    setPrazoFilter([]);
    setStatusFilter([]);
    setSortBy("data_desc");
    setCurrentPage(1);
  }, []);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      numeroFilter.trim() ||
      clienteFilter.length > 0 ||
      tipoFilter.length > 0 ||
      tipoVeiculoFilter.length > 0 ||
      analistaFilter.length > 0 ||
      agenteFilter.length > 0 ||
      prazoFilter.length > 0 ||
      statusFilter.length > 0 ||
      sortBy !== "data_desc"
  );

  const clienteOptions = useMemo(() => {
    const map = new Map();
    for (const s of sindicancias) {
      const val = s.nomeCliente?.trim() || NAO_INFORMADO_VALUE;
      const label =
        val === NAO_INFORMADO_VALUE ? "Não informado" : s.nomeCliente.trim();
      const prev = map.get(val) || {
        value: val,
        label,
        color: s.clienteCor || undefined,
        count: 0,
      };
      prev.count += 1;
      if (!prev.color && s.clienteCor) prev.color = s.clienteCor;
      map.set(val, prev);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [sindicancias]);

  const tipoOptions = useMemo(() => {
    const map = new Map();
    for (const s of sindicancias) {
      const raw = s.nomeTipoSindicancia?.trim() || "";
      const val = raw || NAO_INFORMADO_VALUE;
      const label = raw || "Não informado";
      const prev = map.get(val) || { value: val, label, count: 0 };
      prev.count += 1;
      map.set(val, prev);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [sindicancias]);

  const tipoVeiculoOptions = useMemo(() => {
    const map = new Map();
    for (const s of sindicancias) {
      const raw = s.nomeTipoVeiculo?.trim() || "";
      const val = raw || NAO_INFORMADO_VALUE;
      const label = raw || "Não informado";
      const prev = map.get(val) || { value: val, label, count: 0 };
      prev.count += 1;
      map.set(val, prev);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [sindicancias]);

  const analistaOptions = useMemo(() => {
    const map = new Map();
    for (const s of sindicancias) {
      const raw = s.nomeAnalista?.trim() || "";
      const val = raw || NAO_ATRIBUIDO_VALUE;
      const label = raw || "Não atribuído";
      const prev = map.get(val) || { value: val, label, count: 0 };
      prev.count += 1;
      map.set(val, prev);
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.value === NAO_ATRIBUIDO_VALUE) return -1;
      if (b.value === NAO_ATRIBUIDO_VALUE) return 1;
      return a.label.localeCompare(b.label, "pt-BR");
    });
  }, [sindicancias]);

  const agenteFilterOptions = useMemo(() => {
    const map = new Map();
    for (const s of sindicancias) {
      const raw = s.agenteNome?.trim() || "";
      const val = raw || SEM_AGENTE_VALUE;
      const label = raw || "Sem agente";
      const prev = map.get(val) || { value: val, label, count: 0 };
      prev.count += 1;
      map.set(val, prev);
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.value === SEM_AGENTE_VALUE) return -1;
      if (b.value === SEM_AGENTE_VALUE) return 1;
      return a.label.localeCompare(b.label, "pt-BR");
    });
  }, [sindicancias]);

  const prazoOptionsWithCounts = useMemo(() => {
    const counts = new Map();
    for (const s of sindicancias) {
      const key = getItemPrazoFilterKey(s);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return PRAZO_FILTER_OPTIONS.map((opt) => ({
      ...opt,
      count: counts.get(opt.value) || 0,
    }));
  }, [sindicancias]);

  const statusOptionsWithCounts = useMemo(() => {
    const counts = new Map();
    for (const s of sindicancias) {
      const key = getItemStatusFilterKey(s);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return STATUS_FILTER_OPTIONS.map((opt) => ({
      ...opt,
      count: counts.get(opt.value) || 0,
    }));
  }, [sindicancias]);

  const metrics = useMemo(() => {
    let total = sindicancias.length;
    let emAndamento = 0;
    let emDiaAtivas = 0;
    let suspensos = 0;
    let finalizados = 0;
    let finalizadosNoPrazo = 0;
    let finalizadosFora = 0;
    let cancelados = 0;
    let atrasadosAtivos = 0;

    const etapaCounts = {
      PENDENTE: 0,
      "EM ANÁLISE": 0,
      CAMPO: 0,
      "RELATÓRIO": 0,
      SUSPENSO: 0,
      FINALIZADO: 0,
      CANCELADO: 0,
    };

    const clientMap = new Map();

    for (const item of sindicancias) {
      const fin = isFinalizadoStatus(item.status);
      const canc = isCanceladoStatus(item.status);
      const susp = isSuspensoStatus(item.status);

      if (fin) {
        finalizados += 1;
        etapaCounts.FINALIZADO += 1;
        if (item.entregueNoPrazo === true) finalizadosNoPrazo += 1;
        else if (item.entregueNoPrazo === false) finalizadosFora += 1;
      } else if (canc) {
        cancelados += 1;
        etapaCounts.CANCELADO += 1;
      } else if (susp) {
        suspensos += 1;
        etapaCounts.SUSPENSO += 1;
      } else {
        emAndamento += 1;
        if (typeof item.diasRestantes === "number" && item.diasRestantes < 0) {
          atrasadosAtivos += 1;
        } else {
          emDiaAtivas += 1;
        }
        const stKey = getItemStatusFilterKey(item);
        if (Object.prototype.hasOwnProperty.call(etapaCounts, stKey)) {
          etapaCounts[stKey] += 1;
        } else {
          etapaCounts.PENDENTE += 1;
        }
      }

      const cliVal = item.nomeCliente?.trim() || NAO_INFORMADO_VALUE;
      const cliLabel =
        cliVal === NAO_INFORMADO_VALUE ? "Não informado" : cliVal;
      const cliEntry = clientMap.get(cliVal) || {
        value: cliVal,
        label: cliLabel,
        cor: item.clienteCor || "#ef4444",
        total: 0,
        noPrazo: 0,
        emDia: 0,
        atrasoOuFora: 0,
        cancelado: 0,
      };
      cliEntry.total += 1;
      if (!cliEntry.cor && item.clienteCor) cliEntry.cor = item.clienteCor;
      if (fin) {
        if (item.entregueNoPrazo === false) cliEntry.atrasoOuFora += 1;
        else cliEntry.noPrazo += 1;
      } else if (canc) {
        cliEntry.cancelado += 1;
      } else if (
        !susp &&
        typeof item.diasRestantes === "number" &&
        item.diasRestantes < 0
      ) {
        cliEntry.atrasoOuFora += 1;
      } else {
        cliEntry.emDia += 1;
      }
      clientMap.set(cliVal, cliEntry);
    }

    const topClientes = Array.from(clientMap.values())
      .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "pt-BR"))
      .slice(0, 5);

    const maxClienteTotal = topClientes[0]?.total || 1;

    const totalForaOuAtraso = finalizadosFora + atrasadosAtivos;
    const slaPct =
      finalizados > 0
        ? Math.round((finalizadosNoPrazo / finalizados) * 100)
        : emAndamento > 0
        ? Math.round((emDiaAtivas / emAndamento) * 100)
        : 0;
    const slaSubtitle = finalizados > 0 ? "SLA entregue" : "em dia";

    const donutRadius = 40;
    const donutCircumference = 2 * Math.PI * donutRadius;
    const donutRawSegments = [
      {
        id: "no_prazo",
        label: "Finalizado no prazo",
        value: finalizadosNoPrazo,
        color: "#10b981",
        dotClass: "bg-emerald-500",
        filterType: "status",
        filterVal: "FINALIZADO_NO_PRAZO",
      },
      {
        id: "em_dia",
        label: "Em andamento (em dia)",
        value: emDiaAtivas,
        color: "#3b82f6",
        dotClass: "bg-blue-500",
        filterType: "prazo",
        filterVal: "em_dia",
      },
      {
        id: "suspensos",
        label: "Suspensas",
        value: suspensos,
        color: "#a855f7",
        dotClass: "bg-purple-500",
        filterType: "status",
        filterVal: "SUSPENSO",
      },
      {
        id: "atraso_fora",
        label: "Atraso / Fora do prazo",
        value: totalForaOuAtraso,
        color: "#ef4444",
        dotClass: "bg-red-500",
        filterType: "prazo",
        filterVal: "atrasado",
      },
      {
        id: "cancelados",
        label: "Canceladas",
        value: cancelados,
        color: "#71717a",
        dotClass: "bg-zinc-500",
        filterType: "status",
        filterVal: "CANCELADO",
      },
    ];

    let accumulatedOffset = 0;
    const donutSegments = donutRawSegments.map((seg) => {
      const length =
        total > 0 ? (seg.value / total) * donutCircumference : 0;
      const offset = -accumulatedOffset;
      accumulatedOffset += length;
      return {
        ...seg,
        length,
        offset,
        pct: total > 0 ? Math.round((seg.value / total) * 100) : 0,
      };
    });

    const stageBars = [
      {
        key: "PENDENTE",
        label: "PENDENTE",
        count: etapaCounts.PENDENTE,
        barClass: "bg-amber-500",
        filterKeys: ["PENDENTE"],
      },
      {
        key: "EM ANÁLISE",
        label: "EM ANÁLISE",
        count: etapaCounts["EM ANÁLISE"],
        barClass: "bg-red-500",
        filterKeys: ["EM ANÁLISE"],
      },
      {
        key: "CAMPO",
        label: "CAMPO",
        count: etapaCounts.CAMPO,
        barClass: "bg-blue-500",
        filterKeys: ["CAMPO"],
      },
      {
        key: "RELATÓRIO",
        label: "RELATÓRIO",
        count: etapaCounts["RELATÓRIO"],
        barClass: "bg-rose-500",
        filterKeys: ["RELATÓRIO"],
      },
      {
        key: "SUSPENSO",
        label: "SUSPENSO",
        count: etapaCounts.SUSPENSO,
        barClass: "bg-purple-500",
        filterKeys: ["SUSPENSO"],
      },
      {
        key: "FINALIZADO",
        label: "FINALIZADO",
        count: etapaCounts.FINALIZADO,
        barClass: "bg-emerald-500",
        filterKeys: ["FINALIZADO_NO_PRAZO", "FINALIZADO_FORA_PRAZO"],
      },
      ...(etapaCounts.CANCELADO > 0
        ? [
            {
              key: "CANCELADO",
              label: "CANCELADO",
              count: etapaCounts.CANCELADO,
              barClass: "bg-zinc-500",
              filterKeys: ["CANCELADO"],
            },
          ]
        : []),
    ];

    const maxStageCount = Math.max(...stageBars.map((b) => b.count), 1);

    return {
      total,
      emAndamento,
      emDiaAtivas,
      suspensos,
      finalizados,
      finalizadosNoPrazo,
      finalizadosFora,
      cancelados,
      atrasadosAtivos,
      totalForaOuAtraso,
      slaPct,
      slaSubtitle,
      donutRadius,
      donutCircumference,
      donutSegments,
      stageBars,
      maxStageCount,
      topClientes,
      maxClienteTotal,
    };
  }, [sindicancias]);

  const filteredList = useMemo(() => {
    const qGlobal = searchTerm.trim().toLocaleLowerCase("pt-BR");
    const qNum = numeroFilter.trim().toLocaleLowerCase("pt-BR");
    const cliSet = new Set(clienteFilter);
    const tipoSet = new Set(tipoFilter);
    const veicSet = new Set(tipoVeiculoFilter);
    const analistaSet = new Set(analistaFilter);
    const agenteSet = new Set(agenteFilter);
    const prazoSet = new Set(prazoFilter);
    const statusSet = new Set(statusFilter);

    const filtered = sindicancias.filter((item) => {
      if (qNum) {
        const numMatch = String(item.numeroSindicancia ?? "")
          .toLocaleLowerCase("pt-BR")
          .includes(qNum);
        const placaMatch = (item.placa || "")
          .toLocaleLowerCase("pt-BR")
          .includes(qNum);
        if (!numMatch && !placaMatch) return false;
      }

      if (cliSet.size > 0) {
        const val = item.nomeCliente?.trim() || NAO_INFORMADO_VALUE;
        if (!cliSet.has(val)) return false;
      }

      if (tipoSet.size > 0) {
        const val = item.nomeTipoSindicancia?.trim() || NAO_INFORMADO_VALUE;
        if (!tipoSet.has(val)) return false;
      }

      if (veicSet.size > 0) {
        const val = item.nomeTipoVeiculo?.trim() || NAO_INFORMADO_VALUE;
        if (!veicSet.has(val)) return false;
      }

      if (analistaSet.size > 0) {
        const val = item.nomeAnalista?.trim() || NAO_ATRIBUIDO_VALUE;
        if (!analistaSet.has(val)) return false;
      }

      if (agenteSet.size > 0) {
        const val = item.agenteNome?.trim() || SEM_AGENTE_VALUE;
        if (!agenteSet.has(val)) return false;
      }

      if (prazoSet.size > 0) {
        if (!prazoSet.has(getItemPrazoFilterKey(item))) return false;
      }

      if (statusSet.size > 0) {
        if (!statusSet.has(getItemStatusFilterKey(item))) return false;
      }

      if (!qGlobal) return true;
      const haystack = [
        item.numeroSindicancia,
        item.nomeCliente,
        item.nomeTipoSindicancia,
        item.nomeTipoVeiculo,
        item.nomeModalidade,
        item.nomeAnalista,
        item.agenteNome,
        item.placa,
        item.cidade,
        item.estado,
        getDisplayStatusLabel(item),
      ]
        .filter((v) => v !== null && v !== undefined)
        .join(" ")
        .toLocaleLowerCase("pt-BR");

      return haystack.includes(qGlobal);
    });

    const sorted = [...filtered];
    if (sortBy === "data_asc") {
      sorted.sort((a, b) => {
        const tA = a.dataSindicancia ? new Date(a.dataSindicancia).getTime() : 0;
        const tB = b.dataSindicancia ? new Date(b.dataSindicancia).getTime() : 0;
        return tA - tB;
      });
    } else if (sortBy === "num_desc") {
      sorted.sort(
        (a, b) => (b.numeroSindicancia || 0) - (a.numeroSindicancia || 0)
      );
    } else if (sortBy === "num_asc") {
      sorted.sort(
        (a, b) => (a.numeroSindicancia || 0) - (b.numeroSindicancia || 0)
      );
    } else if (sortBy === "prazo_asc") {
      const rankItem = (item) => {
        if (isCanceladoStatus(item.status)) return [3, 0];
        if (isFinalizadoStatus(item.status)) return [2, 0];
        if (isSuspensoStatus(item.status)) return [1, 0];
        return [
          0,
          typeof item.diasRestantes === "number"
            ? item.diasRestantes
            : Number.MAX_SAFE_INTEGER,
        ];
      };
      sorted.sort((a, b) => {
        const [gA, vA] = rankItem(a);
        const [gB, vB] = rankItem(b);
        if (gA !== gB) return gA - gB;
        return vA - vB;
      });
    }

    return sorted;
  }, [
    sindicancias,
    searchTerm,
    numeroFilter,
    clienteFilter,
    tipoFilter,
    tipoVeiculoFilter,
    analistaFilter,
    agenteFilter,
    prazoFilter,
    statusFilter,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredList.slice(start, start + PAGE_SIZE);
  }, [filteredList, safePage]);

  const reversedHistorico = useMemo(() => {
    if (!activeItem || !Array.isArray(activeItem.historico)) return [];
    return [...activeItem.historico].reverse();
  }, [activeItem]);

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1600px] mx-auto">
      {/* Cabeçalho */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="flex flex-col gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-red-600/10 dark:bg-red-500/15 border border-red-500/25 flex items-center justify-center shrink-0">
            <FileSearchCorner className="h-5 w-5 text-red-600 dark:text-red-400" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Tratativas de Sindicâncias
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Controle o andamento das sindicâncias, atribua agentes em campo quando necessário, gerencie suspensões/cancelamentos e acompanhe prazos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          
            <div
              className={cn(
                "inline-flex items-center gap-2 h-9 px-3 rounded-md border text-xs font-medium select-none",
                sseStatus === "connected"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : sseStatus === "reconnecting"
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : sseStatus === "unauthorized"
                  ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                  : "border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300"
              )}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full shrink-0",
                  sseStatus === "connected"
                    ? "bg-emerald-500 animate-pulse"
                    : sseStatus === "reconnecting"
                    ? "bg-amber-500 animate-ping"
                    : sseStatus === "unauthorized"
                    ? "bg-red-500"
                    : "bg-zinc-400 animate-pulse"
                )}
              />
              <span>
                {sseStatus === "connected"
                  ? "Tempo real"
                  : sseStatus === "reconnecting"
                  ? "Reconectando..."
                  : sseStatus === "unauthorized"
                  ? "Sessão expirada"
                  : "Conectando..."}
              </span>
            </div>
          

          <Button
            type="button"
            variant="outline"
            onClick={() => setShowDashboards((v) => !v)}
            className={cn(
              "border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400",
              showDashboards &&
                "border-red-500/30 bg-red-500/5 text-red-600 dark:text-red-400"
            )}
          >
            <BarChart3 className="h-4 w-4 mr-2" />
            Dashboards
          </Button>

          

          <Button
            type="button"
            variant="outline"
            onClick={() =>
              fetchTratativas({
                silent: true,
                limit: Math.max(INITIAL_DB_LIMIT, sindicancias.length),
              })
            }
            disabled={loading || refreshing || loadingMore}
            className="border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
          >
            <RefreshCw
              className={cn("h-4 w-4 mr-2", refreshing && "animate-spin")}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Dashboards de Visão Geral */}
      <AnimatePresence initial={false}>
        {showDashboards && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-4"
          >
            {/* Dashboard 1: Saúde dos Prazos (Donut + Legenda Clicável) */}
            <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/85 shadow-2xs flex flex-col">
              <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                    <PieChart className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                  </div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                    Saúde dos Prazos
                  </h2>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {metrics.total} total
                </span>
              </CardHeader>

              <CardContent className="p-4 pt-2 flex-1 flex flex-col sm:flex-row items-center gap-4">
                <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
                  <svg
                    viewBox="0 0 100 100"
                    className="h-28 w-28 -rotate-90"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r={metrics.donutRadius}
                      fill="transparent"
                      stroke="currentColor"
                      strokeWidth="12"
                      className="text-zinc-100 dark:text-zinc-800"
                    />
                    {metrics.total > 0 &&
                      metrics.donutSegments.map((seg) => {
                        if (seg.value <= 0) return null;
                        return (
                          <circle
                            key={seg.id}
                            cx="50"
                            cy="50"
                            r={metrics.donutRadius}
                            fill="transparent"
                            stroke={seg.color}
                            strokeWidth="12"
                            strokeDasharray={`${seg.length} ${metrics.donutCircumference}`}
                            strokeDashoffset={seg.offset}
                            className="transition-all duration-500"
                          />
                        );
                      })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-none">
                      {metrics.slaPct}%
                    </span>
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1">
                      {metrics.slaSubtitle}
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-1">
                  {metrics.donutSegments.map((seg) => {
                    const isActive =
                      seg.filterType === "status"
                        ? statusFilter.includes(seg.filterVal)
                        : prazoFilter.includes(seg.filterVal);

                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => {
                          if (seg.filterType === "status") {
                            toggleArrayFilter(setStatusFilter, seg.filterVal);
                          } else {
                            toggleArrayFilter(setPrazoFilter, seg.filterVal);
                          }
                        }}
                        className={cn(
                          "w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors cursor-pointer",
                          isActive
                            ? "bg-red-500/10 text-red-700 dark:text-red-300 font-semibold ring-1 ring-red-500/30"
                            : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={cn(
                              "h-2 w-2 rounded-full shrink-0",
                              seg.dotClass
                            )}
                          />
                          <span className="truncate text-[11px]">
                            {seg.label}
                          </span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold shrink-0">
                          {seg.value}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Dashboard 2: Andamento por Etapa (Barras Horizontais Animadas) */}
            <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/85 shadow-2xs flex flex-col">
              <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                    <BarChart3 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                  </div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                    Distribuição por Etapa
                  </h2>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                  {metrics.emAndamento + metrics.suspensos} em aberto
                </span>
              </CardHeader>

              <CardContent className="p-4 pt-2 flex-1 flex flex-col justify-center space-y-2">
                {metrics.stageBars.map((bar) => {
                  const pctWidth =
                    bar.count > 0
                      ? Math.max(4, Math.round((bar.count / metrics.maxStageCount) * 100))
                      : 0;
                  const pctTotal =
                    metrics.total > 0
                      ? Math.round((bar.count / metrics.total) * 100)
                      : 0;
                  const isActive = bar.filterKeys.every((k) =>
                    statusFilter.includes(k)
                  );

                  return (
                    <button
                      key={bar.key}
                      type="button"
                      onClick={() => {
                        setStatusFilter((prev) => {
                          const allIn = bar.filterKeys.every((k) =>
                            prev.includes(k)
                          );
                          if (allIn) {
                            return prev.filter(
                              (k) => !bar.filterKeys.includes(k)
                            );
                          }
                          return Array.from(
                            new Set([...prev, ...bar.filterKeys])
                          );
                        });
                        setCurrentPage(1);
                      }}
                      className={cn(
                        "w-full text-left rounded-lg px-2 py-1 transition-colors cursor-pointer",
                        isActive
                          ? "bg-red-500/10 ring-1 ring-red-500/30"
                          : "hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50"
                      )}
                    >
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">
                          {bar.label}
                        </span>
                        <span className="font-mono text-zinc-600 dark:text-zinc-400">
                          <strong className="text-zinc-900 dark:text-zinc-100">
                            {bar.count}
                          </strong>{" "}
                          ({pctTotal}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pctWidth}%` }}
                          transition={{ duration: 0.4 }}
                          className={cn("h-full rounded-full", bar.barClass)}
                        />
                      </div>
                    </button>
                  );
                })}
              </CardContent>
            </Card>

            {/* Dashboard 3: Principais Clientes (Barras Empilhadas por Cliente) */}
            <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/85 shadow-2xs flex flex-col">
              <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                    <Building2 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                  </div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                    Principais Clientes
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    No prazo
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-blue-500" />
                    Em dia
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-red-500" />
                    Atraso
                  </span>
                </div>
              </CardHeader>

              <CardContent className="p-4 pt-2 flex-1 flex flex-col justify-center">
                {metrics.topClientes.length === 0 ? (
                  <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Sem dados de clientes para exibir.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {metrics.topClientes.map((cli) => {
                      const isActive = clienteFilter.includes(cli.value);
                      const scaleDenom = metrics.maxClienteTotal;
                      const wNoPrazo = (cli.noPrazo / scaleDenom) * 100;
                      const wEmDia = (cli.emDia / scaleDenom) * 100;
                      const wAtraso = (cli.atrasoOuFora / scaleDenom) * 100;
                      const wCancelado = (cli.cancelado / scaleDenom) * 100;

                      return (
                        <button
                          key={cli.value}
                          type="button"
                          onClick={() =>
                            toggleArrayFilter(setClienteFilter, cli.value)
                          }
                          className={cn(
                            "w-full text-left rounded-lg px-2 py-1 transition-colors cursor-pointer",
                            isActive
                              ? "bg-red-500/10 ring-1 ring-red-500/30"
                              : "hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: cli.cor }}
                              />
                              <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                                {cli.label}
                              </span>
                            </span>
                            <span className="font-mono text-zinc-600 dark:text-zinc-400 shrink-0">
                              {cli.atrasoOuFora > 0 && (
                                <span className="text-red-600 dark:text-red-400 font-semibold mr-1.5">
                                  {cli.atrasoOuFora} atraso
                                </span>
                              )}
                              <strong className="text-zinc-900 dark:text-zinc-100">
                                {cli.total}
                              </strong>
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex">
                            {wNoPrazo > 0 && (
                              <div
                                style={{ width: `${wNoPrazo}%` }}
                                className="h-full bg-emerald-500 transition-all duration-300"
                              />
                            )}
                            {wEmDia > 0 && (
                              <div
                                style={{ width: `${wEmDia}%` }}
                                className="h-full bg-blue-500 transition-all duration-300"
                              />
                            )}
                            {wAtraso > 0 && (
                              <div
                                style={{ width: `${wAtraso}%` }}
                                className="h-full bg-red-500 transition-all duration-300"
                              />
                            )}
                            {wCancelado > 0 && (
                              <div
                                style={{ width: `${wCancelado}%` }}
                                className="h-full bg-zinc-400 dark:bg-zinc-600 transition-all duration-300"
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tabela Principal com Filtros nos Headers */}
      <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm overflow-hidden">
        {/* Barra compacta: Fluxo, Busca Rápida e Chips de Filtros Ativos */}
        <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 space-y-2.5">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span className="font-medium text-zinc-700 dark:text-zinc-300 mr-0.5">
                Fluxo:
              </span>
              {SINDICANCIA_SEQUENCIA_FIXA.map((step, idx) => (
                <React.Fragment key={step}>
                  {idx > 0 && <ArrowRight className="h-3 w-3 text-zinc-400" />}
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-md border font-medium",
                      isCampoStatus(step)
                        ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                        : isFinalizadoStatus(step)
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300"
                    )}
                  >
                    {idx + 1}. {step}
                    {isCampoStatus(step) ? " (opcional)" : ""}
                  </span>
                </React.Fragment>
              ))}
              <span className="mx-0.5 text-zinc-300 dark:text-zinc-700">•</span>
              <span className="px-2 py-0.5 rounded-md border border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300 font-medium">
                {STATUS_SUSPENSO}
              </span>
              <span className="px-2 py-0.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                {STATUS_CANCELADO}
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
                  className="h-8 pl-8 pr-7 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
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
                  className="h-8 px-2.5 text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400 shrink-0"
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
                Filtros ativos ({filteredList.length} de {sindicancias.length}):
              </span>

              {numeroFilter.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setNumeroFilter("");
                    setCurrentPage(1);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 cursor-pointer hover:bg-red-500/20"
                >
                  <span>Nº/Placa: {numeroFilter}</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {clienteFilter.map((val) => (
                <button
                  key={`chip-cli-${val}`}
                  type="button"
                  onClick={() => toggleArrayFilter(setClienteFilter, val)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 cursor-pointer hover:bg-red-500/20"
                >
                  <span>
                    Cliente:{" "}
                    {val === NAO_INFORMADO_VALUE ? "Não informado" : val}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              ))}

              {tipoFilter.map((val) => (
                <button
                  key={`chip-tipo-${val}`}
                  type="button"
                  onClick={() => toggleArrayFilter(setTipoFilter, val)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 cursor-pointer hover:bg-red-500/20"
                >
                  <span>
                    Serviço:{" "}
                    {val === NAO_INFORMADO_VALUE ? "Não informado" : val}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              ))}

              {tipoVeiculoFilter.map((val) => (
                <button
                  key={`chip-veic-${val}`}
                  type="button"
                  onClick={() => toggleArrayFilter(setTipoVeiculoFilter, val)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 cursor-pointer hover:bg-red-500/20"
                >
                  <span>
                    Veículo:{" "}
                    {val === NAO_INFORMADO_VALUE ? "Não informado" : val}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              ))}

              {analistaFilter.map((val) => (
                <button
                  key={`chip-ana-${val}`}
                  type="button"
                  onClick={() => toggleArrayFilter(setAnalistaFilter, val)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 cursor-pointer hover:bg-red-500/20"
                >
                  <span>
                    Analista:{" "}
                    {val === NAO_ATRIBUIDO_VALUE ? "Não atribuído" : val}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              ))}

              {agenteFilter.map((val) => (
                <button
                  key={`chip-ag-${val}`}
                  type="button"
                  onClick={() => toggleArrayFilter(setAgenteFilter, val)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 cursor-pointer hover:bg-red-500/20"
                >
                  <span>
                    Agente: {val === SEM_AGENTE_VALUE ? "Sem agente" : val}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              ))}

              {prazoFilter.map((val) => {
                const label =
                  PRAZO_FILTER_OPTIONS.find((o) => o.value === val)?.label ||
                  val;
                return (
                  <button
                    key={`chip-prazo-${val}`}
                    type="button"
                    onClick={() => toggleArrayFilter(setPrazoFilter, val)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 cursor-pointer hover:bg-red-500/20"
                  >
                    <span>Prazo: {label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {statusFilter.map((val) => {
                const label =
                  STATUS_FILTER_OPTIONS.find((o) => o.value === val)?.label ||
                  val;
                return (
                  <button
                    key={`chip-st-${val}`}
                    type="button"
                    onClick={() => toggleArrayFilter(setStatusFilter, val)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 cursor-pointer hover:bg-red-500/20"
                  >
                    <span>Status: {label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {sortBy !== "data_desc" && (
                <button
                  type="button"
                  onClick={() => setSortBy("data_desc")}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                >
                  <ArrowDownUp className="h-3 w-3" />
                  <span>
                    {SORT_OPTIONS.find((o) => o.value === sortBy)?.label}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60">
                <TableHead className="w-[160px]">
                  <HeaderFilterPopover
                    label="Nº Sindicância"
                    active={
                      Boolean(numeroFilter.trim()) ||
                      (sortBy !== "data_desc" && sortBy !== "prazo_asc")
                    }
                  >
                    {({ close }) => (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800/80 pb-1.5">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Filtrar Nº / Placa
                          </span>
                          {(numeroFilter || sortBy !== "data_desc") && (
                            <button
                              type="button"
                              onClick={() => {
                                setNumeroFilter("");
                                setSortBy("data_desc");
                                setCurrentPage(1);
                              }}
                              className="text-[11px] text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                            >
                              Limpar
                            </button>
                          )}
                        </div>

                        <div className="relative">
                          <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={numeroFilter}
                            onChange={(e) => {
                              setNumeroFilter(e.target.value);
                              setCurrentPage(1);
                            }}
                            placeholder="Digite nº ou placa..."
                            className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-7 text-xs focus:outline-none focus:ring-1 focus:ring-red-500"
                          />
                          {numeroFilter && (
                            <button
                              type="button"
                              onClick={() => {
                                setNumeroFilter("");
                                setCurrentPage(1);
                              }}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        <div className="space-y-1">
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                            Ordenação
                          </span>
                          {SORT_OPTIONS.filter(
                            (opt) => opt.value !== "prazo_asc"
                          ).map((opt) => (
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
                                  ? "bg-red-500/10 text-red-700 dark:text-red-300 font-semibold"
                                  : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                              )}
                            >
                              <span>{opt.label}</span>
                              {sortBy === opt.value && (
                                <Check className="h-3.5 w-3.5" />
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
                    label="Cliente"
                    active={clienteFilter.length > 0}
                    activeCount={clienteFilter.length}
                    widthClass="w-80"
                    popoverWidth={320}
                  >
                    {({ close }) => (
                      <CheckboxHeaderFilterContent
                        title="Filtrar por Cliente"
                        options={clienteOptions}
                        selectedValues={clienteFilter}
                        onToggleValue={(val) =>
                          toggleArrayFilter(setClienteFilter, val)
                        }
                        onClear={() => {
                          setClienteFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                        searchable
                        searchPlaceholder="Buscar cliente..."
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    label="Serviço / Tipo"
                    active={tipoFilter.length > 0 || tipoVeiculoFilter.length > 0}
                    activeCount={tipoFilter.length + tipoVeiculoFilter.length}
                    widthClass="w-[540px]"
                    popoverWidth={540}
                  >
                    {({ close }) => (
                      <DualCheckboxHeaderFilterContent
                        left={{
                          title: "Serviço / Tipo",
                          options: tipoOptions,
                          selectedValues: tipoFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setTipoFilter, val),
                          onClear: () => {
                            setTipoFilter([]);
                            setCurrentPage(1);
                          },
                          searchable: true,
                          searchPlaceholder: "Buscar serviço/tipo...",
                        }}
                        right={{
                          title: "Tipo de Veículo",
                          options: tipoVeiculoOptions,
                          selectedValues: tipoVeiculoFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setTipoVeiculoFilter, val),
                          onClear: () => {
                            setTipoVeiculoFilter([]);
                            setCurrentPage(1);
                          },
                          searchable: true,
                          searchPlaceholder: "Buscar veículo...",
                        }}
                        onClearAll={() => {
                          setTipoFilter([]);
                          setTipoVeiculoFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    label="Analista"
                    active={analistaFilter.length > 0 || agenteFilter.length > 0}
                    activeCount={analistaFilter.length + agenteFilter.length}
                    widthClass="w-[540px]"
                    popoverWidth={540}
                  >
                    {({ close }) => (
                      <DualCheckboxHeaderFilterContent
                        left={{
                          title: "Analista",
                          options: analistaOptions,
                          selectedValues: analistaFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setAnalistaFilter, val),
                          onClear: () => {
                            setAnalistaFilter([]);
                            setCurrentPage(1);
                          },
                          searchable: true,
                          searchPlaceholder: "Buscar analista...",
                        }}
                        right={{
                          title: "Agente de Campo",
                          options: agenteFilterOptions,
                          selectedValues: agenteFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setAgenteFilter, val),
                          onClear: () => {
                            setAgenteFilter([]);
                            setCurrentPage(1);
                          },
                          searchable: true,
                          searchPlaceholder: "Buscar agente...",
                        }}
                        onClearAll={() => {
                          setAnalistaFilter([]);
                          setAgenteFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    label="Prazo"
                    active={prazoFilter.length > 0 || sortBy === "prazo_asc"}
                    activeCount={prazoFilter.length}
                  >
                    {({ close }) => (
                      <CheckboxHeaderFilterContent
                        title="Filtrar por Prazo"
                        options={prazoOptionsWithCounts}
                        selectedValues={prazoFilter}
                        onToggleValue={(val) =>
                          toggleArrayFilter(setPrazoFilter, val)
                        }
                        onClear={() => {
                          setPrazoFilter([]);
                          if (sortBy === "prazo_asc") setSortBy("data_desc");
                          setCurrentPage(1);
                        }}
                        onClose={close}
                        extraTopContent={
                          <button
                            type="button"
                            onClick={() => {
                              setSortBy((prev) =>
                                prev === "prazo_asc" ? "data_desc" : "prazo_asc"
                              );
                              setCurrentPage(1);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition-colors cursor-pointer",
                              sortBy === "prazo_asc"
                                ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 font-semibold"
                                : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                            )}
                          >
                            <span className="flex items-center gap-1.5">
                              <ArrowDownUp className="h-3.5 w-3.5" />
                              Ordenar por menor prazo
                            </span>
                            {sortBy === "prazo_asc" && (
                              <Check className="h-3.5 w-3.5" />
                            )}
                          </button>
                        }
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    label="Status"
                    active={statusFilter.length > 0}
                    activeCount={statusFilter.length}
                  >
                    {({ close }) => (
                      <CheckboxHeaderFilterContent
                        title="Filtrar por Status"
                        options={statusOptionsWithCounts}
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400">
                      <Loader2 className="h-6 w-6 animate-spin text-red-600 dark:text-red-400" />
                      <span className="text-sm">
                        Carregando sindicâncias para tratativa...
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                      <ShieldAlert className="h-7 w-7 text-red-500/60" />
                      <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                        Nenhuma sindicância encontrada
                      </p>
                      <p className="text-xs">
                        {sindicancias.length === 0
                          ? "Ainda não há sindicâncias importadas para tratativa."
                          : "Ajuste a busca ou os filtros aplicados."}
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                <AnimatePresence initial={false}>
                  {paginatedList.map((item) => {
                    const terminal = isTerminalStatus(item.status);
                    const finalized = isFinalizadoStatus(item.status);
                    const cancelled = isCanceladoStatus(item.status);
                    const statusLabel = getDisplayStatusLabel(item);
                    const statusCls = getStatusBadgeClasses(item);
                    const prazoBadge = getPrazoBadge(item);

                    const prazoTooltip = [
                      `Abertura: ${formatBrDate(item.dataSindicancia)}`,
                      `Prazo base: ${item.prazoDias} dias (${
                        item.prazoPersonalizado ? "cliente" : "padrão 20d"
                      })`,
                      item.diasSuspensosTotal > 0
                        ? `Suspenso: +${item.diasSuspensosTotal} dia(s)`
                        : null,
                      cancelled
                        ? `Cancelada em: ${formatBrDate(item.dataCancelamento)}`
                        : `Limite: ${formatBrDate(item.dataLimite)}`,
                    ]
                      .filter(Boolean)
                      .join(" • ");

                    return (
                      <motion.tr
                        key={item.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        tabIndex={0}
                        onDoubleClick={() => openTratativaSheet(item)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && e.target === e.currentTarget) {
                            e.preventDefault();
                            openTratativaSheet(item);
                          }
                        }}
                        title="Dê um duplo clique para abrir a tratativa e histórico"
                        className={cn(
                          "border-b border-zinc-100 dark:border-zinc-800/80 transition-colors cursor-pointer focus:outline-none focus-visible:bg-red-500/[0.06]",
                          recentRealtimeIds.has(item.id)
                            ? "bg-red-500/[0.08] dark:bg-red-500/[0.12] hover:bg-red-500/[0.11] dark:hover:bg-red-500/[0.16]"
                            : "hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                        )}
                      >
                        {/* 1. Número da Sindicância */}
                        <TableCell className="align-middle">
                          <div className="font-mono font-bold text-sm text-zinc-900 dark:text-zinc-100">
                            #{item.numeroSindicancia ?? "—"}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 mt-0.5">
                            <span>{formatBrDate(item.dataSindicancia)}</span>
                            {item.placa && (
                              <>
                                <span>•</span>
                                <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">
                                  {item.placa}
                                </span>
                              </>
                            )}
                          </div>
                        </TableCell>

                        {/* 2. Cliente */}
                        <TableCell className="align-middle max-w-[260px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-white dark:ring-zinc-900"
                              style={{
                                backgroundColor: item.clienteCor || "#ef4444",
                              }}
                            />
                            <Tooltip
                              content={item.nomeCliente}
                              onlyWhenTruncated
                            >
                              <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100 truncate block">
                                {item.nomeCliente || "—"}
                              </span>
                            </Tooltip>
                          </div>
                          {(item.cidade ||
                            item.estado ||
                            item.nomeModalidade) && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5 pl-4">
                              {item.cidade || item.estado
                                ? `${item.cidade || "—"}/${item.estado || "—"}`
                                : ""}
                              {item.nomeModalidade
                                ? `${item.cidade || item.estado ? " • " : ""}${
                                    item.nomeModalidade
                                  }`
                                : ""}
                            </div>
                          )}
                        </TableCell>

                        {/* 3. Serviço / Tipo */}
                        <TableCell className="align-middle max-w-[220px]">
                          <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {item.nomeTipoSindicancia || "—"}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {item.nomeTipoVeiculo || "Veículo não informado"}
                          </div>
                        </TableCell>

                        {/* 4. Analista */}
                        <TableCell className="align-middle max-w-[220px]">
                          <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {item.nomeAnalista || "Não atribuído"}
                          </div>
                          {item.agenteNome && (
                            <div className="inline-flex items-center gap-1 mt-0.5 text-[11px] text-blue-600 dark:text-blue-400 truncate max-w-full">
                              <UserCheck className="h-3 w-3 shrink-0" />
                              <span className="truncate">{item.agenteNome}</span>
                            </div>
                          )}
                        </TableCell>

                        {/* 5. Prazo */}
                        <TableCell className="align-middle whitespace-nowrap">
                          <Tooltip content={prazoTooltip}>
                            <div className="space-y-0.5 cursor-default">
                              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100">
                                <span>{item.prazoDias} dias</span>
                                {!item.prazoPersonalizado && (
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-normal">
                                    padrão
                                  </span>
                                )}
                                {item.diasSuspensosTotal > 0 && (
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 font-medium">
                                    +{item.diasSuspensosTotal}d susp.
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {cancelled ? (
                                  <span className={prazoBadge.cls}>
                                    {prazoBadge.label}
                                  </span>
                                ) : (
                                  <>
                                    Até {formatBrDate(item.dataLimite)} •{" "}
                                    <span className={prazoBadge.cls}>
                                      {prazoBadge.label}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </Tooltip>
                        </TableCell>

                        {/* 6. Status (clicável para atualizar andamento) */}
                        <TableCell className="align-middle whitespace-nowrap">
                          {terminal && !podeAlterarStatusLivre ? (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border",
                                statusCls
                              )}
                            >
                              {cancelled ? (
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                              ) : finalized && item.entregueNoPrazo === false ? (
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              )}
                              {statusLabel}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openTratativaSheet(item)}
                              title={
                                terminal
                                  ? "Clique para alterar ou reabrir o status (permissão livre ativa)"
                                  : "Clique para atualizar o andamento da sindicância"
                              }
                              className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer group",
                                statusCls
                              )}
                            >
                              {cancelled ? (
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                              ) : finalized && item.entregueNoPrazo === false ? (
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              ) : finalized ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              ) : null}
                              {isSuspensoStatus(item.status) && (
                                <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                              )}
                              {isCampoStatus(item.status) && (
                                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span>{statusLabel}</span>
                              <ArrowRight className="h-3 w-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                            </button>
                          )}
                        </TableCell>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Paginação (20 por página) e busca incremental (+20) */}
        {!loading && (filteredList.length > 0 || hasMore) && (
          <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {filteredList.length === 0 ? (
                  "0 sindicâncias nos filtros atuais"
                ) : (
                  <>
                    Exibindo{" "}
                    <strong>
                      {(safePage - 1) * PAGE_SIZE + 1}–
                      {Math.min(safePage * PAGE_SIZE, filteredList.length)}
                    </strong>{" "}
                    de <strong>{filteredList.length}</strong>{" "}
                    {filteredList.length !== sindicancias.length
                      ? `(${sindicancias.length} carregadas)`
                      : "carregada(s)"}
                    <span className="hidden sm:inline text-zinc-400 dark:text-zinc-500">
                      {" "}
                      • Duplo clique na linha para tratar
                    </span>
                  </>
                )}
              </span>

              {hasMore ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingMore || refreshing}
                  onClick={handleLoadMore}
                  className="h-7 px-2.5 text-[11px] border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Buscando +20...
                    </>
                  ) : (
                    <>
                      <Database className="h-3.5 w-3.5 mr-1.5" />
                      Buscar mais 20 casos
                    </>
                  )}
                </Button>
              ) : (
                sindicancias.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                    Todos os casos carregados
                  </span>
                )
              )}
            </div>

            {filteredList.length > PAGE_SIZE && (
              <div className="flex items-center gap-1.5 self-end sm:self-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 border-zinc-200 dark:border-zinc-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2 font-medium text-zinc-700 dark:text-zinc-300">
                  Página {safePage} de {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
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

      {/* Sheet de Tratativa e Atualização de Status */}
      <Sheet open={Boolean(activeItem)} onOpenChange={closeTratativaSheet}>
        <SheetContent
          onClose={closeTratativaSheet}
          className="w-full sm:max-w-3xl lg:w-[min(92vw,58rem)] lg:max-w-4xl overflow-y-auto bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800"
        >
          {activeItem && (
            <>
              <div className="space-y-6">
                <SheetHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <SheetTitle className="flex items-center gap-2 text-zinc-900 dark:text-zinc-50">
                      <FileSearchCorner className="h-5 w-5 text-red-600 dark:text-red-400" />
                      Sindicância #{activeItem.numeroSindicancia ?? "—"}
                    </SheetTitle>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                        getStatusBadgeClasses(activeItem)
                      )}
                    >
                      {getDisplayStatusLabel(activeItem)}
                    </span>
                  </div>
                  <SheetDescription>
                    {activeItem.nomeCliente} • Aberta em{" "}
                    {formatBrDateTime(activeItem.dataSindicancia)}
                  </SheetDescription>
                </SheetHeader>

                {/* Resumo de Prazo & Dados */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      Prazo Base
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                      {activeItem.prazoDias} dias{" "}
                      <span className="font-normal text-zinc-500">
                        ({activeItem.prazoPersonalizado ? "cliente" : "padrão"})
                      </span>
                    </span>
                  </div>

                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      Dias Suspensos
                    </span>
                    <span className="font-semibold text-purple-600 dark:text-purple-400 mt-0.5 block">
                      {activeItem.diasSuspensosTotal} dia(s)
                    </span>
                  </div>

                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      {isCanceladoStatus(activeItem.status)
                        ? "Cancelada em"
                        : "Limite Ajustado"}
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                      {isCanceladoStatus(activeItem.status)
                        ? formatBrDate(activeItem.dataCancelamento)
                        : formatBrDate(activeItem.dataLimite)}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      Situação
                    </span>
                    <span
                      className={cn(
                        "font-semibold mt-0.5 block",
                        getPrazoBadge(activeItem).cls
                      )}
                    >
                      {getPrazoBadge(activeItem).label}
                    </span>
                  </div>
                </div>

                {/* Detalhes resumidos e Edição de Dados (editar_dados_sind) */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs space-y-3 bg-zinc-50/40 dark:bg-zinc-900/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Dados da Sindicância
                    </span>
                    {podeEditarDados && !editingDados && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={savingUpdate || savingDados}
                        onClick={handleOpenEditDados}
                        className="h-7 px-2.5 text-[11px] border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15"
                      >
                        <Pencil className="h-3 w-3 mr-1.5" />
                        Editar dados
                      </Button>
                    )}
                  </div>

                  {editingDados && podeEditarDados ? (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-3 pt-1"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="edit-tipo-sind"
                            className="text-[11px] text-zinc-600 dark:text-zinc-400"
                          >
                            Serviço / Tipo
                          </Label>
                          <ComboboxSuggestionInput
                            id="edit-tipo-sind"
                            value={editDadosForm.nomeTipoSindicancia}
                            onChange={(val) =>
                              setEditDadosForm((prev) => ({
                                ...prev,
                                nomeTipoSindicancia: val,
                              }))
                            }
                            suggestions={servicoSuggestions}
                            loading={loadingOpcoes}
                            disabled={savingDados}
                            placeholder="Ex.: Roubo, Furto, Completa..."
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="edit-tipo-veic"
                            className="text-[11px] text-zinc-600 dark:text-zinc-400"
                          >
                            Tipo de Veículo
                          </Label>
                          <ComboboxSuggestionInput
                            id="edit-tipo-veic"
                            value={editDadosForm.nomeTipoVeiculo}
                            onChange={(val) =>
                              setEditDadosForm((prev) => ({
                                ...prev,
                                nomeTipoVeiculo: val,
                              }))
                            }
                            suggestions={veiculoSuggestions}
                            loading={loadingOpcoes}
                            disabled={savingDados}
                            placeholder="Ex.: Leve, Pesado, Moto..."
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="edit-analista"
                            className="text-[11px] text-zinc-600 dark:text-zinc-400"
                          >
                            Analista
                          </Label>
                          <ComboboxSuggestionInput
                            id="edit-analista"
                            value={editDadosForm.nomeAnalista}
                            onChange={(val) =>
                              setEditDadosForm((prev) => ({
                                ...prev,
                                nomeAnalista: val,
                              }))
                            }
                            suggestions={analistaSuggestions}
                            loading={loadingOpcoes}
                            disabled={savingDados}
                            placeholder="Nome do analista responsável"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="edit-placa"
                            className="text-[11px] text-zinc-600 dark:text-zinc-400"
                          >
                            Placa
                          </Label>
                          <Input
                            id="edit-placa"
                            value={editDadosForm.placa}
                            disabled={savingDados}
                            onChange={(e) =>
                              setEditDadosForm((prev) => ({
                                ...prev,
                                placa: e.target.value.toUpperCase(),
                              }))
                            }
                            maxLength={12}
                            placeholder="Ex.: ABC1D23"
                            className="h-9 text-xs font-mono uppercase bg-white dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="edit-cidade"
                            className="text-[11px] text-zinc-600 dark:text-zinc-400"
                          >
                            Cidade
                          </Label>
                          <Input
                            id="edit-cidade"
                            value={editDadosForm.cidade}
                            disabled={savingDados}
                            onChange={(e) =>
                              setEditDadosForm((prev) => ({
                                ...prev,
                                cidade: e.target.value,
                              }))
                            }
                            placeholder="Ex.: São Paulo"
                            className="h-9 text-xs bg-white dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="edit-uf"
                            className="text-[11px] text-zinc-600 dark:text-zinc-400"
                          >
                            UF
                          </Label>
                          <SearchableSelect
                            id="edit-uf"
                            value={editDadosForm.estado}
                            onValueChange={(val) =>
                              setEditDadosForm((prev) => ({
                                ...prev,
                                estado: val || "",
                              }))
                            }
                            options={UF_SELECT_OPTIONS}
                            clearOptionLabel="Sem UF"
                            clearOptionValue=""
                            allowClear
                            disabled={savingDados}
                            placeholder="Selecione a UF..."
                            searchPlaceholder="Buscar estado..."
                            className="h-9 text-xs"
                          />
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <div className="flex items-center justify-between">
                            <Label
                              htmlFor="edit-agente"
                              className="text-[11px] text-zinc-600 dark:text-zinc-400"
                            >
                              Agente em Campo
                            </Label>
                            <button
                              type="button"
                              disabled={loadingAgentes || savingDados}
                              onClick={() =>
                                loadAgentesIfNeeded({ force: true })
                              }
                              className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={cn(
                                  "h-3 w-3",
                                  loadingAgentes && "animate-spin"
                                )}
                              />
                              Atualizar lista
                            </button>
                          </div>
                          <SearchableSelect
                            id="edit-agente"
                            value={editDadosForm.agenteId}
                            onValueChange={(val) =>
                              setEditDadosForm((prev) => ({
                                ...prev,
                                agenteId: val || "",
                              }))
                            }
                            options={agenteSelectOptions}
                            clearOptionLabel="Sem agente atribuído"
                            clearOptionValue=""
                            allowClear
                            loading={loadingAgentes}
                            disabled={savingDados}
                            placeholder="Selecione ou limpe o agente..."
                            searchPlaceholder="Buscar agente por nome, cidade ou UF..."
                            emptyMessage="Nenhum agente ativo encontrado."
                            icon={UserCheck}
                            className="h-9 text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={savingDados}
                          onClick={() => setEditingDados(false)}
                          className="h-8 px-3 text-xs"
                        >
                          Cancelar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingDados}
                          onClick={handleSaveDadosEdit}
                          className="h-8 px-3 text-xs bg-red-600 hover:bg-red-700 text-white"
                        >
                          {savingDados ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                              Salvando...
                            </>
                          ) : (
                            <>
                              <Save className="h-3.5 w-3.5 mr-1.5" />
                              Salvar dados
                            </>
                          )}
                        </Button>
                      </div>
                    </motion.div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <p className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                          <Car className="h-3.5 w-3.5 text-red-500 shrink-0" />
                          <span>
                            <strong>Serviço/Tipo:</strong>{" "}
                            {activeItem.nomeTipoSindicancia || "—"} (
                            {activeItem.nomeTipoVeiculo || "—"})
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                          <User className="h-3.5 w-3.5 text-red-500 shrink-0" />
                          <span>
                            <strong>Analista:</strong>{" "}
                            {activeItem.nomeAnalista || "Não atribuído"}
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                          <MapPin className="h-3.5 w-3.5 text-red-500 shrink-0" />
                          <span>
                            <strong>Local / Placa:</strong>{" "}
                            {activeItem.cidade || "—"}/
                            {activeItem.estado || "—"}{" "}
                            {activeItem.placa ? `• ${activeItem.placa}` : ""}
                          </span>
                        </p>
                        {activeItem.agenteNome && (
                          <p className="flex items-center gap-1.5 text-blue-700 dark:text-blue-300">
                            <UserCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              <strong>Agente em Campo:</strong>{" "}
                              {activeItem.agenteNome}
                            </span>
                          </p>
                        )}
                      </div>
                      {activeItem.descricaoSindicancia && (
                        <p className="text-zinc-600 dark:text-zinc-400 pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800/70">
                          <strong>Descrição:</strong>{" "}
                          {activeItem.descricaoSindicancia}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* Painel de Atualização de Status */}
                {activeTransitions?.canUpdate && (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-4 bg-white dark:bg-zinc-900/50">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          Atualizar Andamento
                        </h3>
                        {podeAlterarStatusLivre && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300">
                            <ShieldCheck className="h-3 w-3" />
                            Ordem livre liberada
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {podeAlterarStatusLivre
                          ? activeTransitions?.isCurrentTerminal
                            ? "Você possui permissão para reabrir ou alterar esta sindicância para qualquer etapa."
                            : "Você possui permissão para alterar o status para qualquer etapa em qualquer ordem."
                          : activeTransitions?.isSuspenso
                          ? `Sindicância suspensa${
                              activeItem.suspensoEm
                                ? ` desde ${formatBrDate(activeItem.suspensoEm)}`
                                : ""
                            }. Retome o fluxo, suspenda/avance conforme permitido ou cancele.`
                          : "Avance para a próxima etapa (CAMPO é opcional), suspenda em qualquer momento para pausar o prazo ou cancele."}
                      </p>
                    </div>

                    {/* Resumo da ação: de onde está → o que vai acontecer */}
                    {(() => {
                      const info = getTratativaActionInfo(
                        activeItem,
                        activeTransitions,
                        selectedNextStatus
                      );
                      const toneCls =
                        info.tone === "cancel"
                          ? "border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-200"
                          : info.tone === "suspend"
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                          : info.tone === "finish"
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                          : info.tone === "neutral"
                          ? "border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400"
                          : "border-blue-500/40 bg-blue-500/10 text-blue-800 dark:text-blue-200";
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-[auto_auto_1fr] items-stretch gap-2.5">
                          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 px-3 py-2">
                            <p className="text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              Situação atual
                            </p>
                            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
                              {getDisplayStatusLabel(activeItem)}
                            </p>
                          </div>
                          <div className="hidden sm:flex items-center justify-center text-zinc-400">
                            <ArrowRight className="h-4 w-4" />
                          </div>
                          <div className={cn("rounded-xl border px-3 py-2", toneCls)}>
                            <p className="text-[10px] uppercase tracking-wider opacity-80">
                              Ao confirmar
                            </p>
                            <p className="text-xs font-bold mt-0.5">{info.verb}</p>
                            <p className="text-[11px] opacity-80 leading-snug">
                              {info.hint}
                            </p>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Etapas principais — Stepper horizontal estilizado */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Fluxo sequencial da sindicância
                        </Label>
                        <span className="text-[11px] text-zinc-400 dark:text-zinc-500 hidden sm:inline">
                          {activeTransitions?.isCancelado
                            ? "Sindicância cancelada"
                            : activeTransitions?.isSuspenso
                            ? "Fluxo pausado (suspensa)"
                            : (activeTransitions?.currentIndex ?? -1) >= 0
                            ? `Etapa ${activeTransitions.currentIndex + 1} de ${SINDICANCIA_SEQUENCIA_FIXA.length}`
                            : "Fluxo sequencial"}
                        </span>
                      </div>

                      <div className="relative">
                        {/* Linha conectora horizontal (desktop/tablet) */}
                        <div
                          aria-hidden="true"
                          className="hidden sm:block absolute top-[26px] left-[10%] right-[10%] h-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 z-0"
                        >
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-blue-500 transition-all duration-300"
                            style={{
                              width: `${
                                activeTransitions?.isCancelado
                                  ? 0
                                  : Math.min(
                                      100,
                                      Math.max(
                                        0,
                                        ((activeTransitions?.currentIndex ?? 0) /
                                          Math.max(1, SINDICANCIA_SEQUENCIA_FIXA.length - 1)) *
                                          100
                                      )
                                    )
                              }%`,
                            }}
                          />
                        </div>

                        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                          {SINDICANCIA_SEQUENCIA_FIXA.map((step, idx) => {
                            const stepKey = normalizeStatusKey(step);
                            const currentIdx = activeTransitions?.currentIndex ?? -1;
                            const isCurrent =
                              !activeTransitions?.isSuspenso &&
                              normalizeStatusKey(activeItem.status) === stepKey;
                            const isPassed =
                              !activeTransitions?.isCancelado && currentIdx > idx;
                            const isCampoPulado =
                              isCampoStatus(step) &&
                              isPassed &&
                              !activeItem.passouPorCampo;

                            const allowedMatch =
                              activeTransitions?.allowedStatuses.find(
                                (opt) => normalizeStatusKey(opt.status) === stepKey
                              );
                            const isAllowed = Boolean(allowedMatch);
                            const isSelected =
                              normalizeStatusKey(selectedNextStatus) === stepKey;

                            let subLabel = "Aguardando";
                            if (isSelected) {
                              subLabel =
                                allowedMatch?.kind === "resume"
                                  ? "Retomar fluxo"
                                  : allowedMatch?.optionalSkip
                                  ? "Pular campo"
                                  : activeTransitions?.isCurrentTerminal
                                  ? "Reabrir etapa"
                                  : "Novo status";
                            } else if (isCurrent) {
                              subLabel = "Em andamento";
                            } else if (isAllowed) {
                              if (activeTransitions?.isCurrentTerminal) {
                                subLabel = isCampoStatus(step)
                                  ? "Reabrir (agente)"
                                  : "Reabrir";
                              } else if (allowedMatch?.kind === "resume") {
                                subLabel = "Retomar fluxo";
                              } else if (allowedMatch?.optionalSkip) {
                                subLabel = "Pular campo";
                              } else if (
                                podeAlterarStatusLivre &&
                                currentIdx >= 0 &&
                                idx < currentIdx
                              ) {
                                subLabel = isCampoStatus(step)
                                  ? "Voltar (agente)"
                                  : "Retroceder";
                              } else if (isCampoStatus(step)) {
                                subLabel = "Opcional • Agente";
                              } else if (allowedMatch?.freeOrder) {
                                subLabel = "Ordem livre";
                              } else {
                                subLabel = "Próxima etapa";
                              }
                            } else if (isCampoPulado) {
                              subLabel = "Pulado";
                            } else if (isPassed) {
                              subLabel = "Concluída";
                            }

                            return (
                              <motion.button
                                key={step}
                                type="button"
                                disabled={!isAllowed || savingUpdate}
                                whileHover={
                                  isAllowed && !savingUpdate ? { y: -2 } : undefined
                                }
                                whileTap={
                                  isAllowed && !savingUpdate
                                    ? { scale: 0.98 }
                                    : undefined
                                }
                                onClick={() =>
                                  isAllowed &&
                                  handleSelectStatusOption(allowedMatch.status)
                                }
                                className={cn(
                                  "group relative flex sm:flex-col items-center sm:items-center justify-between sm:justify-start gap-3 sm:gap-2 rounded-2xl border p-3 sm:px-2.5 sm:py-3.5 text-left sm:text-center transition-all",
                                  isSelected
                                    ? isFinalizadoStatus(step)
                                      ? "border-emerald-600 bg-gradient-to-b from-emerald-500/15 to-emerald-600/5 dark:from-emerald-500/20 dark:to-emerald-950/30 ring-2 ring-emerald-600/35 shadow-sm shadow-emerald-600/15 cursor-pointer"
                                      : "border-blue-600 bg-gradient-to-b from-blue-500/15 to-blue-600/5 dark:from-blue-500/20 dark:to-blue-950/30 ring-2 ring-blue-600/35 shadow-sm shadow-blue-600/15 cursor-pointer"
                                    : isAllowed
                                    ? "border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-900/70 hover:border-blue-500/60 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 shadow-xs cursor-pointer"
                                    : isCurrent
                                    ? "border-blue-500/60 bg-blue-500/10 dark:bg-blue-500/15 cursor-default"
                                    : isCampoPulado
                                    ? "border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-900/40 opacity-75 cursor-default"
                                    : isPassed
                                    ? "border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-500/15 cursor-default"
                                    : "border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/70 dark:bg-zinc-900/40 opacity-60 cursor-not-allowed"
                                )}
                              >
                                {/* Indicador numérico / ícone do nó */}
                                <div className="flex items-center justify-center shrink-0">
                                  <span
                                    className={cn(
                                      "h-8 w-8 rounded-full text-xs font-bold flex items-center justify-center border-2 transition-all",
                                      isSelected
                                        ? isFinalizadoStatus(step)
                                          ? "bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-600/30 ring-4 ring-emerald-500/20"
                                          : "bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-600/30 ring-4 ring-blue-500/20"
                                        : isCampoPulado
                                        ? "bg-zinc-200 dark:bg-zinc-800 border-dashed border-zinc-400 dark:border-zinc-600 text-zinc-500"
                                        : isPassed
                                        ? "bg-emerald-500 border-emerald-500 text-white shadow-sm shadow-emerald-500/25"
                                        : isCurrent
                                        ? "bg-blue-500/15 border-blue-500 text-blue-600 dark:text-blue-400 ring-4 ring-blue-500/15"
                                        : isAllowed
                                        ? "bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-300 group-hover:bg-blue-600 group-hover:border-blue-600 group-hover:text-white"
                                        : "bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-400"
                                    )}
                                  >
                                    {isPassed && !isCampoPulado ? (
                                      <Check className="h-4 w-4" />
                                    ) : isSelected ? (
                                      <Check className="h-4 w-4" />
                                    ) : (
                                      idx + 1
                                    )}
                                  </span>
                                </div>

                                {/* Título e subtítulo */}
                                <div className="min-w-0 flex-1 sm:w-full space-y-1">
                                  <p
                                    className={cn(
                                      "text-[11px] font-bold tracking-wide truncate",
                                      isSelected
                                        ? isFinalizadoStatus(step)
                                          ? "text-emerald-700 dark:text-emerald-300"
                                          : "text-blue-700 dark:text-blue-300"
                                        : isCurrent
                                        ? "text-blue-600 dark:text-blue-400"
                                        : isPassed && !isCampoPulado
                                        ? "text-emerald-700 dark:text-emerald-300"
                                        : "text-zinc-800 dark:text-zinc-200"
                                    )}
                                  >
                                    {step}
                                  </p>
                                  <p className="text-[10px] leading-tight text-zinc-500 dark:text-zinc-400 truncate">
                                    {subLabel}
                                  </p>
                                </div>

                                {/* Ícone de estado */}
                                <div className="shrink-0 sm:pt-0.5">
                                  {!isAllowed && !isPassed && !isCurrent ? (
                                    <Lock className="h-3.5 w-3.5 text-zinc-400" />
                                  ) : isAllowed && !isSelected ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-200/80 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:text-zinc-300 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                                      <PlayCircle className="h-3 w-3" />
                                      <span className="sm:hidden lg:inline">
                                        {activeTransitions?.isCurrentTerminal
                                          ? "Reabrir"
                                          : currentIdx >= 0 && idx < currentIdx
                                          ? "Voltar"
                                          : "Selecionar"}
                                      </span>
                                    </span>
                                  ) : isSelected ? (
                                    <span
                                      className={cn(
                                        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold text-white",
                                        isFinalizadoStatus(step)
                                          ? "bg-emerald-600"
                                          : "bg-blue-600"
                                      )}
                                    >
                                      Selecionado
                                    </span>
                                  ) : isCurrent ? (
                                    <span className="inline-flex items-center rounded-full border border-blue-500/40 bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                      Atual
                                    </span>
                                  ) : null}
                                </div>
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Ações disponíveis em qualquer etapa aberta: SUSPENSO e CANCELADO */}
                    {(activeTransitions?.canSuspend || activeTransitions?.canCancel) && (
                      <div className="space-y-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                        <Label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Ações disponíveis a qualquer momento
                        </Label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {activeTransitions?.canSuspend && (
                        <button
                          type="button"
                          disabled={savingUpdate}
                          onClick={() =>
                            handleSelectStatusOption(STATUS_SUSPENSO)
                          }
                          className={cn(
                            "flex items-center justify-between gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer",
                            isSuspensoStatus(selectedNextStatus)
                              ? "border-amber-500 bg-amber-500/15 ring-2 ring-amber-500/30"
                              : "border-amber-500/35 bg-amber-500/5 hover:bg-amber-500/10"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-8 w-8 rounded-lg bg-amber-500/15 flex items-center justify-center shrink-0">
                              <PauseCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-amber-800 dark:text-amber-200">
                                Suspender ({STATUS_SUSPENSO})
                              </p>
                              <p className="text-[11px] text-amber-700/85 dark:text-amber-300/85 leading-snug">
                                Pausa o prazo até retornar.
                              </p>
                            </div>
                          </div>
                          {isSuspensoStatus(selectedNextStatus) && (
                            <span className="inline-flex items-center rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-semibold text-white shrink-0">
                              Selecionado
                            </span>
                          )}
                        </button>
                      )}

                      {activeTransitions?.canCancel && (
                        <button
                          type="button"
                          disabled={savingUpdate}
                          onClick={() =>
                            handleSelectStatusOption(STATUS_CANCELADO)
                          }
                          className={cn(
                            "flex items-center justify-between gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer",
                            isCanceladoStatus(selectedNextStatus)
                              ? "border-red-600 bg-red-500/15 ring-2 ring-red-500/30"
                              : "border-red-500/35 bg-red-500/5 hover:bg-red-500/10",
                            !activeTransitions?.canSuspend && "sm:col-span-2"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-8 w-8 rounded-lg bg-red-500/15 flex items-center justify-center shrink-0">
                              <Ban className="h-4 w-4 text-red-600 dark:text-red-400" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-red-800 dark:text-red-200">
                                Cancelar ({STATUS_CANCELADO})
                              </p>
                              <p className="text-[11px] text-red-700/85 dark:text-red-300/85 leading-snug">
                                Encerra sem contar prazo de entrega.
                              </p>
                            </div>
                          </div>
                          {isCanceladoStatus(selectedNextStatus) && (
                            <span className="inline-flex items-center rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-semibold text-white shrink-0">
                              Selecionado
                            </span>
                          )}
                        </button>
                      )}
                        </div>
                      </div>
                    )}

                    {/* Seleção de Agente quando status = CAMPO */}
                    <AnimatePresence>
                      {isCampoStatus(selectedNextStatus) && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16 }}
                          className="rounded-xl border border-blue-500/30 bg-blue-500/5 dark:bg-blue-500/10 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-xs font-semibold text-blue-800 dark:text-blue-200 flex items-center gap-1.5">
                              <UserCheck className="h-4 w-4" />
                              Selecionar Agente de Campo *
                            </Label>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={loadingAgentes}
                              onClick={() =>
                                loadAgentesIfNeeded({ force: true })
                              }
                              className="h-7 px-2 text-[11px] text-blue-700 dark:text-blue-300"
                            >
                              <RefreshCw
                                className={cn(
                                  "h-3 w-3 mr-1",
                                  loadingAgentes && "animate-spin"
                                )}
                              />
                              Recarregar
                            </Button>
                          </div>

                          <SearchableSelect
                            value={selectedAgenteId}
                            onValueChange={setSelectedAgenteId}
                            options={agenteSelectOptions}
                            loading={loadingAgentes}
                            placeholder="Escolha o agente para ir a campo..."
                            searchPlaceholder="Buscar agente por nome, cidade ou UF..."
                            emptyMessage="Nenhum agente ativo encontrado."        
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Prévia de prazo ao selecionar FINALIZADO */}
                    <AnimatePresence>
                      {isFinalizadoStatus(selectedNextStatus) &&
                        finalizacaoPreview && (
                          <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16 }}
                            className={cn(
                              "rounded-xl border p-3.5 text-xs space-y-1.5",
                              finalizacaoPreview.entregueNoPrazo
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                                : "border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-200"
                            )}
                          >
                            <div className="font-semibold flex items-center gap-1.5">
                              {finalizacaoPreview.entregueNoPrazo ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
                              )}
                              <span>
                                Resultado previsto:{" "}
                                {finalizacaoPreview.entregueNoPrazo
                                  ? "Finalizado no prazo"
                                  : "Finalizado fora do prazo"}
                              </span>
                            </div>
                            <p className="opacity-90">
                              Abertura:{" "}
                              {formatBrDate(finalizacaoPreview.dataAberturaIso)}{" "}
                              • Prazo: {finalizacaoPreview.prazoDias}d
                              {finalizacaoPreview.diasSuspensosTotal > 0
                                ? ` + ${finalizacaoPreview.diasSuspensosTotal}d suspenso(s)`
                                : ""}{" "}
                              • Limite:{" "}
                              <strong>
                                {formatBrDate(finalizacaoPreview.dataLimiteIso)}
                              </strong>
                              {typeof finalizacaoPreview.diasRestantes ===
                                "number" && (
                                <>
                                  {" "}
                                  •{" "}
                                  <strong>
                                    {finalizacaoPreview.diasRestantes === 0
                                      ? "Vence hoje"
                                      : finalizacaoPreview.diasRestantes > 0
                                      ? `${finalizacaoPreview.diasRestantes}d restante(s)`
                                      : `${Math.abs(finalizacaoPreview.diasRestantes)}d em atraso`}
                                  </strong>
                                </>
                              )}
                            </p>
                          </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Aviso ao selecionar CANCELADO */}
                    <AnimatePresence>
                      {isCanceladoStatus(selectedNextStatus) && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16 }}
                          className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-800 dark:text-red-200 space-y-1"
                        >
                          <div className="font-semibold flex items-center gap-1.5 text-red-900 dark:text-red-100">
                            <Ban className="h-4 w-4 text-red-600 dark:text-red-400" />
                            <span>Confirmar cancelamento da sindicância</span>
                          </div>
                          <p>
                            A tratativa será encerrada como{" "}
                            <strong>Cancelado</strong> e não será contabilizada
                            como finalizada no prazo ou fora do prazo.
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Observação opcional */}
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="obs-tratativa"
                        className="text-xs text-zinc-600 dark:text-zinc-400"
                      >
                        Observação (opcional)
                      </Label>
                      <div className="relative">
                        <Input
                          id="obs-tratativa"
                          value={observacao}
                          disabled={savingUpdate}
                          onChange={(e) => setObservacao(e.target.value)}
                          placeholder="Registre uma anotação junto à mudança de status..."
                          className="h-9 pr-8 text-xs border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                        />
                        {observacao && (
                          <button
                            type="button"
                            onClick={() => setObservacao("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                            aria-label="Limpar observação"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Pagamentos da Sindicância */}
                <PagamentosPanel
                  key={activeItem.id}
                  origem={PAGAMENTO_ORIGENS.SINDICANCIA}
                  referenciaId={activeItem.id}
                  statusKey={`${activeItem.status || ""}-${
                    activeItem.pagamentoLiberado ? "1" : "0"
                  }`}
                  defaultApoioId={activeItem.agenteId || ""}
                  title="Pagamentos da Sindicância"
                />

                {/* Histórico de Alterações */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <History className="h-4 w-4 text-red-600 dark:text-red-400" />
                      Histórico de Alterações
                    </h3>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {reversedHistorico.length} registro(s)
                    </span>
                  </div>

                  {reversedHistorico.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                      Nenhuma movimentação registrada ainda.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {reversedHistorico.map((entry, index) => {
                        const isEdicaoDados =
                          entry.tipoAlteracao === "edicao_dados";
                        const isCampoEntry =
                          !isEdicaoDados && isCampoStatus(entry.status);
                        const isFinEntry =
                          !isEdicaoDados && isFinalizadoStatus(entry.status);
                        const isCancEntry =
                          !isEdicaoDados && isCanceladoStatus(entry.status);
                        const isSuspEntry =
                          !isEdicaoDados && isSuspensoStatus(entry.status);

                        return (
                          <div
                            key={`${entry.data || "no-date"}-${entry.status}-${index}`}
                            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-3 text-xs space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={cn(
                                    "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border",
                                    isEdicaoDados
                                      ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                      : isFinEntry
                                      ? entry.entregueNoPrazo === false
                                        ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                      : isCancEntry
                                      ? "border-zinc-400/40 bg-zinc-500/10 text-zinc-700 dark:border-zinc-600 dark:text-zinc-300"
                                      : isSuspEntry
                                      ? "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300"
                                      : isCampoEntry
                                      ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                                      : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200"
                                  )}
                                >
                                  {isEdicaoDados
                                    ? "Edição de dados"
                                    : isFinEntry &&
                                      typeof entry.entregueNoPrazo === "boolean"
                                    ? entry.entregueNoPrazo
                                      ? "Finalizado no prazo"
                                      : "Finalizado fora do prazo"
                                    : isCancEntry
                                    ? "Cancelado"
                                    : entry.status || "—"}
                                </span>
                                {entry.foraDaSequencia && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium border border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300">
                                    Ordem livre
                                  </span>
                                )}
                                <span className="text-zinc-600 dark:text-zinc-300 font-medium">
                                  por {entry.alteradoPor || "Sistema"}
                                </span>
                              </div>
                              <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {formatBrDateTime(entry.data)}
                              </span>
                            </div>

                            {isCampoEntry && entry.agenteNome && (
                              <div className="flex items-center gap-1.5 text-[11px] text-blue-700 dark:text-blue-300 font-medium">
                                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  Agente selecionado: {entry.agenteNome}
                                </span>
                              </div>
                            )}

                            {entry.observacao && (
                              <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                                Obs.: {entry.observacao}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <SheetFooter className="gap-2 sm:gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeTratativaSheet}
                  disabled={savingUpdate || savingDados}
                >
                  Fechar
                </Button>

                {activeTransitions?.canUpdate && (
                  <Button
                    type="button"
                    onClick={() => handleConfirmStatusUpdate()}
                    disabled={
                      savingUpdate ||
                      savingDados ||
                      !selectedNextStatus ||
                      (isCampoStatus(selectedNextStatus) && !selectedAgenteId)
                    }
                    className={cn(
                      "text-white",
                      isCanceladoStatus(selectedNextStatus)
                        ? "bg-red-600 hover:bg-red-700"
                        : isSuspensoStatus(selectedNextStatus)
                        ? "bg-amber-600 hover:bg-amber-700"
                        : isFinalizadoStatus(selectedNextStatus)
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : "bg-blue-600 hover:bg-blue-700"
                    )}
                  >
                    {savingUpdate ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                        {
                          getTratativaActionInfo(
                            activeItem,
                            activeTransitions,
                            selectedNextStatus
                          ).short
                        }
                      </>
                    )}
                  </Button>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Modal de seleção de parecer ao finalizar sindicância */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {finalizarModalOpen && activeItem && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={handleCloseFinalizarModal}
                className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-visible"
                >
                  <div className="p-5 border-b border-zinc-100 dark:border-zinc-800/90 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                          Finalizar Sindicância #{activeItem.numeroSindicancia}
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Selecione o parecer para concluir e sincronizar com o
                          SCI2.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCloseFinalizarModal}
                      disabled={savingUpdate}
                      aria-label="Fechar modal de parecer"
                      className="rounded-lg p-1.5 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 p-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          Cliente
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {activeItem.nomeCliente || "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          Analista
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {activeItem.nomeAnalista || "Não atribuído"}
                        </span>
                      </div>
                      {finalizacaoPreview && (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-200/70 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400">
                            Entrega
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium",
                              finalizacaoPreview.entregueNoPrazo
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                                : "bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25"
                            )}
                          >
                            {finalizacaoPreview.entregueNoPrazo
                              ? "No prazo"
                              : "Fora do prazo"}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label
                          htmlFor="campo-parecer-finalizacao"
                          className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Parecer <span className="text-red-600">*</span>
                        </Label>
                        <button
                          type="button"
                          onClick={() => loadPareceresIfNeeded({ force: true })}
                          disabled={loadingPareceres || savingUpdate}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw
                            className={cn(
                              "h-3 w-3",
                              loadingPareceres && "animate-spin"
                            )}
                          />
                          Atualizar lista
                        </button>
                      </div>

                      <SearchableSelect
                        id="campo-parecer-finalizacao"
                        value={selectedParecerId}
                        onValueChange={setSelectedParecerId}
                        options={parecerSelectOptions}
                        loading={loadingPareceres}
                        disabled={savingUpdate}
                        placeholder={
                          loadingPareceres
                            ? "Carregando pareceres do SCI2..."
                            : "Selecione o parecer..."
                        }
                        searchPlaceholder="Buscar parecer..."
                        emptyMessage="Nenhum parecer encontrado."
                        className="focus-visible:ring-red-500"
                        popoverClassName="max-h-48"
                      />
                    </div>
                  </div>

                  <div className="p-4 border-t border-zinc-100 dark:border-zinc-800/90 flex items-center justify-end gap-2 bg-zinc-50/50 dark:bg-zinc-900/40 rounded-b-2xl">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCloseFinalizarModal}
                      disabled={savingUpdate}
                      className="border-zinc-200 dark:border-zinc-800"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      disabled={savingUpdate || !selectedParecerId}
                      onClick={() =>
                        handleConfirmStatusUpdate({
                          ismId: Number.parseInt(selectedParecerId, 10),
                          parecerLabel: selectedParecerObj?.label || "",
                        })
                      }
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {savingUpdate ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Finalizando...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 mr-2" />
                          Confirmar Finalização
                        </>
                      )}
                    </Button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
