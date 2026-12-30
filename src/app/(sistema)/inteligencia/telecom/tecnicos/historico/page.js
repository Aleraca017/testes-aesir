"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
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
  Check,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Filter,
  RotateCcw,
  ArrowDownUp,
  X,
  Clock,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  HeaderFilterPopover,
  SingleSelectHeaderFilterContent,
  TableFilterChip,
} from "@/components/ui/table-header-filter";
import { AcessosDashboard } from "@/components/inteligencia/telecom/tecnicos/acessos-dashboard";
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

const TURNO_OPCOES = [
  { value: "Madrugada", label: "Madrugada", description: "00h–06h" },
  { value: "Manhã", label: "Manhã", description: "06h–12h" },
  { value: "Tarde", label: "Tarde", description: "12h–18h" },
  { value: "Noite", label: "Noite", description: "18h–00h" },
];

const SAIDA_OPCOES = [
  { value: "true", label: "Em andamento" },
  { value: "false", label: "Finalizados" },
];

const STATUS_OPCOES = [
  { value: "true", label: "Aprovados" },
  { value: "false", label: "Não aprovados" },
];

const ABERTURA_OPCOES = [
  { value: "false", label: "Sem erro" },
  { value: "true", label: "Com erro na abertura" },
];

const SORT_OPCOES = [
  { value: "entrada_desc", label: "Entrada mais recente" },
  { value: "entrada_asc", label: "Entrada mais antiga" },
];

const PERIODO_PRESET_OPCOES = [
  { value: "7", label: "7d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
  { value: "all", label: "Todos" },
];

function mergeDistinctNames(prevList = [], incoming = []) {
  const seen = new Set(prevList.map((n) => n.toLocaleLowerCase("pt-BR")));
  let changed = false;
  const next = [...prevList];
  for (const raw of incoming) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(trimmed);
    changed = true;
  }
  if (!changed) return prevList;
  return next.sort((a, b) => a.localeCompare(b, "pt-BR"));
}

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

function getPresetRangeYmd(days) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - Math.max(0, Number(days) - 1));
  return { start: toYmd(start), end: toYmd(end) };
}

function appendAccessFilterParams(params, f = {}) {
  if (f.siteId) params.set("siteId", f.siteId);
  if (f.tecnicoId) params.set("tecnicoId", f.tecnicoId);
  if (f.msan && String(f.msan).trim()) {
    params.set("msan", String(f.msan).trim());
  }
  if (f.credencial && String(f.credencial).trim()) {
    params.set("credencial", String(f.credencial).trim());
  }
  if (f.tipoCredencial) params.set("tipoCredencial", f.tipoCredencial);
  if (f.tipoServico) params.set("tipoServico", f.tipoServico);
  if (f.empresa) params.set("empresa", f.empresa);
  if (f.turno) params.set("turno", f.turno);
  if (f.aprovado) params.set("aprovado", f.aprovado);
  if (f.erro) params.set("erro", f.erro);
  if (f.emAndamento) params.set("emAndamento", f.emAndamento);
}

function hasAnySecondaryFilter(f = {}) {
  return Boolean(
    f.siteId ||
      f.tecnicoId ||
      (f.msan && String(f.msan).trim()) ||
      (f.credencial && String(f.credencial).trim()) ||
      f.tipoCredencial ||
      f.tipoServico ||
      f.empresa ||
      f.turno ||
      f.aprovado ||
      f.erro ||
      f.emAndamento
  );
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

function MsanHeaderFilterContent({
  value = "",
  suggestions = [],
  loading = false,
  onApply,
  onClear,
  onClose,
}) {
  const [draft, setDraft] = useState(value);

  const filteredSuggestions = useMemo(() => {
    const q = draft.trim().toLocaleLowerCase("pt-BR");
    if (!q) return suggestions;
    return suggestions.filter((item) =>
      item.toLocaleLowerCase("pt-BR").includes(q)
    );
  }, [suggestions, draft]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onApply(draft.trim());
    onClose();
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Filtrar por MSAN
        </span>
        {(value || draft) && (
          <button
            type="button"
            onClick={() => {
              setDraft("");
              onClear();
            }}
            className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
          >
            Limpar
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Digite o MSAN..."
            className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-7 text-xs font-mono text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 placeholder:font-sans focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          {draft && (
            <button
              type="button"
              onClick={() => setDraft("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <Button
          type="submit"
          size="sm"
          className="h-8 px-2.5 text-xs bg-blue-600 text-white hover:bg-blue-700 shrink-0"
        >
          Aplicar
        </Button>
      </form>

      <div className="max-h-48 overflow-y-auto space-y-0.5 pr-0.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-4 text-xs text-zinc-500 dark:text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
            <span>Carregando MSANs...</span>
          </div>
        ) : filteredSuggestions.length === 0 ? (
          <p className="py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Nenhum MSAN sugerido.
          </p>
        ) : (
          filteredSuggestions.map((msan) => {
            const selected =
              value.trim().toLocaleLowerCase("pt-BR") ===
              msan.toLocaleLowerCase("pt-BR");
            return (
              <button
                key={msan}
                type="button"
                onClick={() => {
                  if (selected) {
                    setDraft("");
                    onClear();
                  } else {
                    setDraft(msan);
                    onApply(msan);
                  }
                  onClose();
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-mono transition-colors cursor-pointer",
                  selected
                    ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold"
                    : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                )}
              >
                <span className="truncate">{msan}</span>
                {selected && (
                  <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
              </button>
            );
          })
        )}
      </div>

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

function CredencialHeaderFilterContent({
  credencialValue = "",
  tipoValue = "",
  onApplyCredencial,
  onToggleTipo,
  onClearAll,
  onClose,
}) {
  const [draft, setDraft] = useState(credencialValue);
  const hasAny = Boolean(credencialValue || tipoValue || draft);

  const handleSubmit = (e) => {
    e.preventDefault();
    onApplyCredencial(draft.trim());
    onClose();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Filtrar por Credencial
        </span>
        {hasAny && (
          <button
            type="button"
            onClick={() => {
              setDraft("");
              onClearAll();
            }}
            className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
          >
            Limpar
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-1.5">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
          Código ou busca
        </span>
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Código da credencial..."
              className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            {draft && (
              <button
                type="button"
                onClick={() => setDraft("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <Button
            type="submit"
            size="sm"
            className="h-8 px-2.5 text-xs bg-blue-600 text-white hover:bg-blue-700 shrink-0"
          >
            Aplicar
          </Button>
        </div>
      </form>

      <div className="space-y-1">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
          Tipo de Credencial
        </span>
        <div className="space-y-0.5">
          {TIPOS_CREDENCIAL.map((tipo) => {
            const selected = tipoValue === tipo;
            return (
              <button
                key={tipo}
                type="button"
                onClick={() => onToggleTipo(selected ? "" : tipo)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                  selected
                    ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold"
                    : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                )}
              >
                <span>{tipo}</span>
                {selected && (
                  <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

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

function EntradaHeaderFilterContent({
  dataInicio = "",
  dataFim = "",
  isCustomDateZoom = false,
  selectedPreset = "30",
  turnoValue = "",
  sortBy = "entrada_desc",
  onSelectRange,
  onSelectPreset,
  onToggleTurno,
  onChangeSort,
  onClearAll,
  onClose,
}) {
  const initialRefDate = useMemo(() => {
    if (isCustomDateZoom && /^\d{4}-\d{2}-\d{2}$/.test(dataInicio)) {
      const [y, m] = dataInicio.split("-").map(Number);
      return { year: y, month: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [isCustomDateZoom, dataInicio]);

  const [viewYear, setViewYear] = useState(initialRefDate.year);
  const [viewMonth, setViewMonth] = useState(initialRefDate.month);
  const [draftStart, setDraftStart] = useState(
    isCustomDateZoom ? dataInicio : ""
  );
  const [draftEnd, setDraftEnd] = useState(isCustomDateZoom ? dataFim : "");

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const handleDayClick = (day) => {
    const clicked = toYmd(new Date(viewYear, viewMonth, day));
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(clicked);
      setDraftEnd("");
    } else if (clicked < draftStart) {
      const nextStart = clicked;
      const nextEnd = draftStart;
      setDraftStart(nextStart);
      setDraftEnd(nextEnd);
      onSelectRange({ dataInicio: nextStart, dataFim: nextEnd });
    } else {
      setDraftEnd(clicked);
      onSelectRange({ dataInicio: draftStart, dataFim: clicked });
    }
  };

  const hasAnyActive = Boolean(
    isCustomDateZoom || draftStart || turnoValue || sortBy !== "entrada_desc"
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          Período, Turno e Ordem
        </span>
        {hasAnyActive && (
          <button
            type="button"
            onClick={() => {
              setDraftStart("");
              setDraftEnd("");
              onClearAll();
            }}
            className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
          >
            Limpar
          </button>
        )}
      </div>

      {/* Calendário mensal */}
      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 p-2.5">
        <div className="flex items-center justify-between mb-2">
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
            className="flex h-6 w-6 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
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
            className="flex h-6 w-6 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
          {DIAS_SEMANA_PT.map((d, i) => (
            <span
              key={i}
              className="text-[10px] font-semibold text-zinc-400 py-0.5"
            >
              {d}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center">
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`e-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const ymd = toYmd(new Date(viewYear, viewMonth, day));
            const isStart = ymd === draftStart;
            const isEnd = ymd === draftEnd;
            const inRange =
              draftStart && draftEnd && ymd > draftStart && ymd < draftEnd;

            return (
              <button
                key={day}
                type="button"
                onClick={() => handleDayClick(day)}
                className={cn(
                  "h-7 w-full rounded-md text-xs font-medium transition-colors cursor-pointer",
                  isStart || isEnd
                    ? "bg-blue-600 text-white font-semibold"
                    : inRange
                    ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                    : "text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                )}
              >
                {day}
              </button>
            );
          })}
        </div>

        <div className="mt-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => {
              const today = toYmd(new Date());
              setDraftStart(today);
              setDraftEnd(today);
              onSelectRange({ dataInicio: today, dataFim: today });
            }}
            className={cn(
              "px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
              isCustomDateZoom &&
                dataInicio === toYmd(new Date()) &&
                dataFim === toYmd(new Date())
                ? "bg-blue-600 text-white"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            )}
          >
            Hoje
          </button>
          {PERIODO_PRESET_OPCOES.map((p) => {
            const active = !isCustomDateZoom && selectedPreset === p.value;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => {
                  setDraftStart("");
                  setDraftEnd("");
                  onSelectPreset(p.value);
                }}
                className={cn(
                  "px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-blue-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                )}
              >
                {p.label}
              </button>
            );
          })}
          {isCustomDateZoom && (
            <button
              type="button"
              onClick={() => {
                setDraftStart("");
                setDraftEnd("");
                onSelectRange({ toggleOff: true });
              }}
              className="ml-auto px-1.5 py-0.5 rounded-md text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Limpar período
            </button>
          )}
        </div>

        <p className="mt-1.5 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
          {draftStart && draftEnd
            ? `${formatYmdBr(draftStart)} → ${formatYmdBr(draftEnd)}`
            : draftStart
            ? `${formatYmdBr(draftStart)} → selecione a data final`
            : "Clique no início e fim para filtrar um período"}
        </p>
      </div>

      {/* Turno */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
          Turno
        </span>
        <div className="grid grid-cols-2 gap-1">
          {TURNO_OPCOES.map((t) => {
            const selected = turnoValue === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => onToggleTurno(selected ? "" : t.value)}
                className={cn(
                  "flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] transition-colors cursor-pointer",
                  selected
                    ? "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold"
                    : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                )}
              >
                <div className="min-w-0">
                  <div className="truncate">{t.label}</div>
                  <div className="text-[10px] text-zinc-400 font-mono">
                    {t.description}
                  </div>
                </div>
                {selected && (
                  <Check className="h-3 w-3 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ordenação */}
      <div className="space-y-1">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
          Ordenação
        </span>
        {SORT_OPCOES.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChangeSort(opt.value)}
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
          onClick={onClose}
          className="h-7 px-2.5 text-xs"
        >
          Fechar
        </Button>
      </div>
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

  // Dashboard
  const [dashboardData, setDashboardData] = useState(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [dashboardPreset, setDashboardPreset] = useState("30");
  const [lastBasePreset, setLastBasePreset] = useState("30");
  const [isCustomDateZoom, setIsCustomDateZoom] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState(null);

  const podeEditar = Boolean(minhasPermissoes?.editar_acessos_tecnicos);
  const podeExcluir = Boolean(minhasPermissoes?.excluir_acesso_tecnicos);

  // Auxiliares carregados sob demanda
  const [sitesAux, setSitesAux] = useState([]);
  const [tecnicosAux, setTecnicosAux] = useState([]);
  const [sitesLoaded, setSitesLoaded] = useState(false);
  const [tecnicosLoaded, setTecnicosLoaded] = useState(false);
  const [loadingSites, setLoadingSites] = useState(false);
  const [loadingTecnicos, setLoadingTecnicos] = useState(false);

  // Filtros de consulta ao banco + cross-filters da dashboard
  const [siteFilter, setSiteFilter] = useState("");
  const [tecnicoFilter, setTecnicoFilter] = useState("");
  const [msanFilter, setMsanFilter] = useState("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [credencialFilter, setCredencialFilter] = useState("");
  const [aprovadoFilter, setAprovadoFilter] = useState("");
  const [erroFilter, setErroFilter] = useState("");
  const [emAndamentoFilter, setEmAndamentoFilter] = useState("");
  const [tipoCredencialFilter, setTipoCredencialFilter] = useState("");
  const [tipoServicoFilter, setTipoServicoFilter] = useState("");
  const [empresaFilter, setEmpresaFilter] = useState("");
  const [turnoFilter, setTurnoFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("entrada_desc");
  const [empresasConhecidas, setEmpresasConhecidas] = useState([]);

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

  const carregarDashboard = useCallback(
    async ({ preset = "30", filters = null, silent = false } = {}) => {
      if (!silent) setLoadingDashboard(true);
      try {
        const params = new URLSearchParams();
        params.set("scope", "dashboard");

        if (preset === "all") {
          params.set("days", "all");
        } else if (
          preset === "filtro" &&
          filters?.dataInicio &&
          filters?.dataFim
        ) {
          params.set("dataInicio", filters.dataInicio);
          params.set("dataFim", filters.dataFim);
        } else {
          const validDays = ["7", "30", "90"].includes(String(preset))
            ? String(preset)
            : "30";
          params.set("days", validDays);
        }

        if (filters) {
          appendAccessFilterParams(params, filters);
        }

        const response = await apiFetch(`${API_ENDPOINT}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) {
          if (!silent) {
            toast.error("Erro ao carregar dashboard", {
              description:
                data.error || "Não foi possível carregar os indicadores.",
            });
          }
          return;
        }
        setDashboardData(data);
        const empList = (data.empresas || data.topEmpresas || []).map(
          (e) => e.label
        );
        if (empList.length > 0) {
          setEmpresasConhecidas((prev) => mergeDistinctNames(prev, empList));
        }
      } catch {
        if (!silent) {
          toast.error("Falha de conexão ao carregar dashboard");
        }
      } finally {
        if (!silent) setLoadingDashboard(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const [histResult, dashResult] = await Promise.all([
          apiFetch(API_ENDPOINT, {
            method: "GET",
            cache: "no-store",
          })
            .then(async (res) => ({ res, data: await res.json() }))
            .catch(() => null),
          apiFetch(`${API_ENDPOINT}?scope=dashboard&days=30`, {
            method: "GET",
            cache: "no-store",
          })
            .then(async (res) => ({ res, data: await res.json() }))
            .catch(() => null),
        ]);

        if (!isMounted) return;

        if (!histResult) {
          toast.error("Falha de conexão");
        } else if (!histResult.res.ok) {
          toast.error("Erro ao carregar histórico", {
            description:
              histResult.data?.error || "Não foi possível consultar o banco.",
          });
        } else {
          const lista = histResult.data.acessos || [];
          setAcessos(lista);
          setHasMore(Boolean(histResult.data.hasMore));
          setMinhasPermissoes(histResult.data.minhasPermissoes || {});
          setEmpresasConhecidas((prev) =>
            mergeDistinctNames(
              prev,
              lista.map((a) => a.empresa)
            )
          );
        }

        if (dashResult?.res?.ok) {
          setDashboardData(dashResult.data);
          const empList = (
            dashResult.data.empresas ||
            dashResult.data.topEmpresas ||
            []
          ).map((e) => e.label);
          if (empList.length > 0) {
            setEmpresasConhecidas((prev) => mergeDistinctNames(prev, empList));
          }
        } else if (dashResult && !dashResult.res.ok) {
          toast.error("Erro ao carregar dashboard", {
            description:
              dashResult.data?.error ||
              "Não foi possível carregar os indicadores.",
          });
        }
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão");
        }
      } finally {
        if (isMounted) {
          setLoadingList(false);
          setLoadingDashboard(false);
        }
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  const handleFetchSitesOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || sitesLoaded) return;
      setLoadingSites(true);
      try {
        const res = await apiFetch(`${API_ENDPOINT}?scope=sites`, {
          method: "GET",
          cache: "no-store",
        });
        const d = await res.json();
        if (res.ok) {
          setSitesAux(d.sites || []);
          setSitesLoaded(true);
        }
      } catch {
        toast.error("Erro ao carregar sites");
      } finally {
        setLoadingSites(false);
      }
    },
    [apiFetch, sitesLoaded]
  );

  const handleFetchTecnicosOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || tecnicosLoaded) return;
      setLoadingTecnicos(true);
      try {
        const res = await apiFetch(`${API_ENDPOINT}?scope=tecnicos`, {
          method: "GET",
          cache: "no-store",
        });
        const d = await res.json();
        if (res.ok) {
          setTecnicosAux(d.tecnicos || []);
          setTecnicosLoaded(true);
        }
      } catch {
        toast.error("Erro ao carregar técnicos");
      } finally {
        setLoadingTecnicos(false);
      }
    },
    [apiFetch, tecnicosLoaded]
  );

  const hasFilterInputs = Boolean(
    siteFilter ||
      tecnicoFilter ||
      msanFilter.trim() ||
      dataInicio ||
      dataFim ||
      credencialFilter.trim() ||
      aprovadoFilter ||
      erroFilter ||
      emAndamentoFilter ||
      tipoCredencialFilter ||
      tipoServicoFilter ||
      empresaFilter ||
      turnoFilter ||
      isCustomDateZoom
  );

  const hasAnyActiveState = Boolean(
    hasFilterInputs || searchTerm.trim() || sortBy !== "entrada_desc"
  );

  const getCurrentFilterSnapshot = () => ({
    siteId: siteFilter,
    tecnicoId: tecnicoFilter,
    msan: msanFilter.trim(),
    dataInicio,
    dataFim,
    credencial: credencialFilter.trim(),
    aprovado: aprovadoFilter,
    erro: erroFilter,
    emAndamento: emAndamentoFilter,
    tipoCredencial: tipoCredencialFilter,
    tipoServico: tipoServicoFilter,
    empresa: empresaFilter,
    turno: turnoFilter,
  });

  const applyFilterStates = (f) => {
    setSiteFilter(f.siteId || "");
    setTecnicoFilter(f.tecnicoId || "");
    setMsanFilter(f.msan || "");
    setDataInicio(f.dataInicio || "");
    setDataFim(f.dataFim || "");
    setCredencialFilter(f.credencial || "");
    setAprovadoFilter(f.aprovado || "");
    setErroFilter(f.erro || "");
    setEmAndamentoFilter(f.emAndamento || "");
    setTipoCredencialFilter(f.tipoCredencial || "");
    setTipoServicoFilter(f.tipoServico || "");
    setEmpresaFilter(f.empresa || "");
    setTurnoFilter(f.turno || "");
  };

  const fetchTabelaDireta = async ({
    filters = null,
    allPeriod = false,
    limit = 30,
    resetPage = true,
  } = {}) => {
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (filters && filters.dataInicio && filters.dataFim) {
        params.set("dataInicio", filters.dataInicio);
        params.set("dataFim", filters.dataFim);
        params.set("limit", String(limit));
        appendAccessFilterParams(params, filters);
      } else if (allPeriod || (filters && hasAnySecondaryFilter(filters))) {
        params.set("all", "true");
        params.set("limit", String(limit));
        if (filters) appendAccessFilterParams(params, filters);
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
        return false;
      }

      const lista = data.acessos || [];
      setAcessos(lista);
      setHasMore(Boolean(data.hasMore));
      setQueryLimit(limit);
      setMinhasPermissoes(data.minhasPermissoes || {});
      setEmpresasConhecidas((prev) =>
        mergeDistinctNames(
          prev,
          lista.map((a) => a.empresa)
        )
      );
      if (resetPage) setCurrentPage(1);
      return true;
    } catch {
      toast.error("Falha de conexão");
      return false;
    } finally {
      setLoadingList(false);
    }
  };

  const executarBusca = async ({
    nextLimit = 30,
    resetPage = true,
    syncDashboard = resetPage,
    allPeriodOverride = null,
    overrides = null,
  } = {}) => {
    const merged = overrides
      ? { ...getCurrentFilterSnapshot(), ...overrides }
      : getCurrentFilterSnapshot();
    const hasDates = Boolean(merged.dataInicio && merged.dataFim);
    const hasPartialDate = Boolean(merged.dataInicio) !== Boolean(merged.dataFim);

    if (hasPartialDate) {
      toast.error("Período incompleto", {
        description:
          "Informe tanto a data inicial quanto a data final, ou limpe o período para buscar em todo o histórico.",
      });
      return;
    }

    const useAllPeriod =
      !hasDates &&
      (allPeriodOverride !== null ? allPeriodOverride : true);

    const ok = await fetchTabelaDireta({
      filters: hasDates || hasAnySecondaryFilter(merged) ? merged : null,
      allPeriod: useAllPeriod,
      limit: nextLimit,
      resetPage,
    });
    if (!ok) return;

    if (syncDashboard) {
      const normalizedFilters = {
        ...merged,
        credencial: String(merged.credencial || "").trim(),
      };
      if (hasDates) {
        setAppliedFilters(normalizedFilters);
        setIsCustomDateZoom(true);
        setDashboardPreset("filtro");
        carregarDashboard({ preset: "filtro", filters: normalizedFilters });
      } else {
        setAppliedFilters(
          hasAnySecondaryFilter(normalizedFilters) ? normalizedFilters : null
        );
        setIsCustomDateZoom(false);
        setLastBasePreset("all");
        setDashboardPreset("all");
        carregarDashboard({
          preset: "all",
          filters: hasAnySecondaryFilter(normalizedFilters)
            ? normalizedFilters
            : null,
        });
      }
    }
  };

  const handleToggleDashboardFilter = (patch, meta = {}) => {
    if (meta?.site?.siteId) {
      setSitesAux((prev) =>
        prev.some((s) => s.id === meta.site.siteId)
          ? prev
          : [
              ...prev,
              {
                id: meta.site.siteId,
                nome: meta.site.nome || "Site",
                msan: meta.site.msan || "",
                endereco: "",
              },
            ]
      );
    }
    if (meta?.tecnico?.tecnicoId) {
      setTecnicosAux((prev) =>
        prev.some((t) => t.id === meta.tecnico.tecnicoId)
          ? prev
          : [
              ...prev,
              {
                id: meta.tecnico.tecnicoId,
                nome: meta.tecnico.nome || "Técnico",
                documento: "",
              },
            ]
      );
    }

    const base = getCurrentFilterSnapshot();
    const merged = { ...base, ...patch };
    const stillHasSecondary = hasAnySecondaryFilter(merged);

    if (!isCustomDateZoom && lastBasePreset === "all") {
      const nextFilters = {
        ...merged,
        dataInicio: "",
        dataFim: "",
        credencial: String(merged.credencial || "").trim(),
      };
      applyFilterStates(nextFilters);
      setAppliedFilters(stillHasSecondary ? nextFilters : null);
      setDashboardPreset("all");
      fetchTabelaDireta({
        filters: stillHasSecondary ? nextFilters : null,
        allPeriod: true,
        limit: 30,
        resetPage: true,
      });
      carregarDashboard({
        preset: "all",
        filters: stillHasSecondary ? nextFilters : null,
      });
      return;
    }

    if (!stillHasSecondary && !isCustomDateZoom) {
      const cleanFilters = {
        ...merged,
        dataInicio: "",
        dataFim: "",
      };
      applyFilterStates(cleanFilters);
      setAppliedFilters(null);
      setDashboardPreset(lastBasePreset);
      fetchTabelaDireta({
        filters: null,
        allPeriod: false,
        limit: 30,
        resetPage: true,
      });
      carregarDashboard({ preset: lastBasePreset, filters: null });
      return;
    }

    let resolvedStart = merged.dataInicio;
    let resolvedEnd = merged.dataFim;
    if (!isCustomDateZoom || !resolvedStart || !resolvedEnd) {
      if (
        !isCustomDateZoom &&
        dashboardData?.periodo?.dataInicio &&
        dashboardData?.periodo?.dataFim
      ) {
        resolvedStart = dashboardData.periodo.dataInicio;
        resolvedEnd = dashboardData.periodo.dataFim;
      } else {
        const range = getPresetRangeYmd(Number(lastBasePreset) || 30);
        resolvedStart = range.start;
        resolvedEnd = range.end;
      }
    }

    const nextFilters = {
      ...merged,
      dataInicio: resolvedStart,
      dataFim: resolvedEnd,
      credencial: String(merged.credencial || "").trim(),
    };

    applyFilterStates(nextFilters);
    setAppliedFilters(nextFilters);

    const dashPresetToUse = isCustomDateZoom ? "filtro" : lastBasePreset;
    setDashboardPreset(dashPresetToUse);

    fetchTabelaDireta({
      filters: nextFilters,
      allPeriod: false,
      limit: 30,
      resetPage: true,
    });
    carregarDashboard({ preset: dashPresetToUse, filters: nextFilters });
  };

  const handleSelectDashboardPreset = (nextPreset, extraPatch = null) => {
    setLastBasePreset(nextPreset);
    setDashboardPreset(nextPreset);
    setIsCustomDateZoom(false);

    const base = getCurrentFilterSnapshot();
    const current = extraPatch ? { ...base, ...extraPatch } : base;
    const hasSecondary = hasAnySecondaryFilter(current);
    const wasTableFiltered = Boolean(
      appliedFilters ||
        isCustomDateZoom ||
        dashboardPreset === "all" ||
        current.dataInicio ||
        current.dataFim
    );

    if (nextPreset === "all") {
      const nextFilters = {
        ...current,
        dataInicio: "",
        dataFim: "",
      };
      applyFilterStates(nextFilters);
      setAppliedFilters(hasSecondary ? nextFilters : null);
      fetchTabelaDireta({
        filters: hasSecondary ? nextFilters : null,
        allPeriod: true,
        limit: 30,
        resetPage: true,
      });
      carregarDashboard({
        preset: "all",
        filters: hasSecondary ? nextFilters : null,
      });
      return;
    }

    if (hasSecondary) {
      const { start, end } = getPresetRangeYmd(Number(nextPreset) || 30);
      const nextFilters = {
        ...current,
        dataInicio: start,
        dataFim: end,
      };
      applyFilterStates(nextFilters);
      setAppliedFilters(nextFilters);
      fetchTabelaDireta({
        filters: nextFilters,
        allPeriod: false,
        limit: 30,
        resetPage: true,
      });
      carregarDashboard({ preset: nextPreset, filters: nextFilters });
    } else {
      const cleared = { ...current, dataInicio: "", dataFim: "" };
      applyFilterStates(cleared);
      setAppliedFilters(null);
      carregarDashboard({ preset: nextPreset, filters: null });
      if (wasTableFiltered) {
        fetchTabelaDireta({
          filters: null,
          allPeriod: false,
          limit: 30,
          resetPage: true,
        });
      }
    }
  };

  const handleSelectDateRange = ({
    dataInicio: start,
    dataFim: end,
    extraPatch = null,
    toggleOff = false,
  }) => {
    if (toggleOff) {
      handleSelectDashboardPreset(lastBasePreset);
      return;
    }

    if (!start || !end) return;
    const base = getCurrentFilterSnapshot();
    const nextFilters = {
      ...base,
      ...(extraPatch || {}),
      dataInicio: start,
      dataFim: end,
    };

    setIsCustomDateZoom(true);
    setDashboardPreset("filtro");
    applyFilterStates(nextFilters);
    setAppliedFilters(nextFilters);
    fetchTabelaDireta({
      filters: nextFilters,
      allPeriod: false,
      limit: 30,
      resetPage: true,
    });
    carregarDashboard({ preset: "filtro", filters: nextFilters });
  };

  const handleLimparFiltros = async () => {
    const emptyFilters = {
      siteId: "",
      tecnicoId: "",
      msan: "",
      dataInicio: "",
      dataFim: "",
      credencial: "",
      aprovado: "",
      erro: "",
      emAndamento: "",
      tipoCredencial: "",
      tipoServico: "",
      empresa: "",
      turno: "",
    };
    applyFilterStates(emptyFilters);
    setSearchTerm("");
    setSortBy("entrada_desc");
    setAppliedFilters(null);
    setIsCustomDateZoom(false);
    setDashboardPreset("30");
    setLastBasePreset("30");
    carregarDashboard({ preset: "30", filters: null });
    await fetchTabelaDireta({
      filters: null,
      allPeriod: false,
      limit: 30,
      resetPage: true,
    });
  };

  const handleLimparTudo = () => {
    if (hasFilterInputs || dashboardPreset === "all") {
      handleLimparFiltros();
      return;
    }
    setSearchTerm("");
    setSortBy("entrada_desc");
    setCurrentPage(1);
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
      carregarDashboard({
        preset: dashboardPreset,
        filters: appliedFilters,
        silent: true,
      });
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
      carregarDashboard({
        preset: dashboardPreset,
        filters: appliedFilters,
        silent: true,
      });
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
        label: t.documento
          ? `${t.nome} - ${formatDocumento(t.documento)}`
          : t.nome,
      })),
    [tecnicosAux]
  );

  const selectedSiteLabel = useMemo(() => {
    if (!siteFilter) return "";
    return sitesAux.find((s) => s.id === siteFilter)?.nome || siteFilter;
  }, [siteFilter, sitesAux]);

  const selectedTecnicoLabel = useMemo(() => {
    if (!tecnicoFilter) return "";
    return (
      tecnicosAux.find((t) => t.id === tecnicoFilter)?.nome || tecnicoFilter
    );
  }, [tecnicoFilter, tecnicosAux]);

  const msanSuggestions = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const s of sitesAux) {
      const m = (s.msan || "").trim();
      if (!m) continue;
      const key = m.toLocaleLowerCase("pt-BR");
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(m);
    }
    for (const a of acessos) {
      const m = (a.siteMsan || "").trim();
      if (!m) continue;
      const key = m.toLocaleLowerCase("pt-BR");
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(m);
    }
    return list.sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [sitesAux, acessos]);

  const empresaOptions = useMemo(() => {
    const countMap = new Map();
    const dashEmpresas =
      dashboardData?.empresas || dashboardData?.topEmpresas || [];
    for (const e of dashEmpresas) {
      if (e?.label) countMap.set(e.label, e.total);
    }
    const allNames = mergeDistinctNames(
      empresasConhecidas,
      [
        ...dashEmpresas.map((e) => e.label),
        ...acessos.map((a) => a.empresa),
        empresaFilter,
      ].filter(Boolean)
    );
    return allNames.map((nome) => ({
      value: nome,
      label: nome,
      count: countMap.has(nome) ? countMap.get(nome) : undefined,
    }));
  }, [empresasConhecidas, dashboardData, acessos, empresaFilter]);

  const servicoOptions = useMemo(() => {
    const countMap = new Map();
    for (const s of dashboardData?.topServicos || []) {
      if (s?.label) countMap.set(s.label, s.total);
    }
    const allNames = mergeDistinctNames(
      TIPOS_SERVICO,
      [
        ...(dashboardData?.topServicos || []).map((s) => s.label),
        ...acessos.map((a) => a.tipoServico),
        tipoServicoFilter,
      ].filter(Boolean)
    );
    return allNames.map((nome) => ({
      value: nome,
      label: nome,
      count: countMap.has(nome) ? countMap.get(nome) : undefined,
    }));
  }, [dashboardData, acessos, tipoServicoFilter]);

  const filteredAcessos = useMemo(() => {
    const q = searchTerm.trim().toLocaleLowerCase("pt-BR");
    const list = q
      ? acessos.filter((ac) => {
          const statusLabel = ac.aprovado ? "aprovado" : "nao aprovado não aprovado";
          const aberturaLabel = ac.erro ? "erro na abertura com erro" : "sem erro";
          const saidaLabel = ac.dataSaida
            ? "finalizado"
            : ac.erro
            ? "erro na abertura"
            : !ac.aprovado
            ? "não aprovado"
            : "em andamento";
          const haystack = [
            ac.tecnicoNome,
            ac.tecnicoDocumento,
            formatDocumento(ac.tecnicoDocumento),
            ac.siteNome,
            ac.siteMsan,
            ac.empresa,
            ac.tipoCredencial,
            ac.codigoCredencial,
            ac.tipoServico,
            statusLabel,
            aberturaLabel,
            saidaLabel,
          ]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("pt-BR");
          return haystack.includes(q);
        })
      : acessos;

    const sorted = [...list];
    sorted.sort((a, b) => {
      const tA = a.dataEntrada ? new Date(a.dataEntrada).getTime() : 0;
      const tB = b.dataEntrada ? new Date(b.dataEntrada).getTime() : 0;
      return sortBy === "entrada_asc" ? tA - tB : tB - tA;
    });
    return sorted;
  }, [acessos, searchTerm, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAcessos.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const acessosPaginados = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredAcessos.slice(start, start + PAGE_SIZE);
  }, [filteredAcessos, safeCurrentPage]);

  const colSpanCount = podeEditar ? 11 : 10;

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-tecnicos-historico-header"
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
            onClick={() => {
              executarBusca({
                nextLimit: queryLimit,
                resetPage: false,
                syncDashboard: false,
                allPeriodOverride: dashboardPreset === "all",
              });
              carregarDashboard({
                preset: dashboardPreset,
                filters: appliedFilters,
              });
            }}
            disabled={loadingList || loadingDashboard}
          >
            <RefreshCw
              className={cn(
                "h-4 w-4",
                (loadingList || loadingDashboard) && "animate-spin"
              )}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Dashboard de Acessos */}
      <motion.div
        data-tour="telecom-tecnicos-historico-dashboard"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.03 }}
      >
        <AcessosDashboard
          data={dashboardData}
          loading={loadingDashboard}
          selectedPreset={dashboardPreset}
          hasCustomDateRange={isCustomDateZoom}
          activeFilters={{
            siteId: siteFilter,
            siteLabel: selectedSiteLabel,
            tecnicoId: tecnicoFilter,
            tecnicoLabel: selectedTecnicoLabel,
            msan: msanFilter.trim(),
            credencial: credencialFilter.trim(),
            tipoCredencial: tipoCredencialFilter,
            tipoServico: tipoServicoFilter,
            empresa: empresaFilter,
            turno: turnoFilter,
            aprovado: aprovadoFilter,
            erro: erroFilter,
            emAndamento: emAndamentoFilter,
            dataInicio,
            dataFim,
          }}
          onSelectPreset={handleSelectDashboardPreset}
          onToggleFilter={handleToggleDashboardFilter}
          onSelectDateRange={handleSelectDateRange}
          onClearAllFilters={handleLimparFiltros}
        />
      </motion.div>

      {/* Tabela Principal com Filtros nos Headers */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm overflow-hidden">
          {/* Barra compacta: Contador, Dica, Busca Rápida e Chips de Filtros Ativos */}
          <div
            data-tour="telecom-tecnicos-historico-filters"
            className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 space-y-2.5"
          >
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  Exibindo{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {filteredAcessos.length}
                  </strong>
                  {searchTerm.trim() ? (
                    <>
                      {" "}
                      de{" "}
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        {acessos.length}
                      </strong>
                    </>
                  ) : null}{" "}
                  acesso(s)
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

                {hasAnyActiveState && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleLimparTudo}
                    className="h-8 px-2.5 text-xs text-blue-600 hover:bg-blue-500/10 dark:text-blue-400 shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />
                    Limpar
                  </Button>
                )}
              </div>
            </div>

            {hasAnyActiveState && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80 text-[11px]">
                <span className="text-zinc-500 dark:text-zinc-400 mr-1">
                  Filtros ativos:
                </span>

                {isCustomDateZoom && dataInicio && dataFim && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() => handleSelectDateRange({ toggleOff: true })}
                  >
                    <span>
                      Período:{" "}
                      {dataInicio === dataFim
                        ? formatYmdBr(dataInicio)
                        : `${formatYmdBr(dataInicio)} → ${formatYmdBr(
                            dataFim
                          )}`}
                    </span>
                  </TableFilterChip>
                )}

                {tecnicoFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() =>
                      handleToggleDashboardFilter({ tecnicoId: "" })
                    }
                  >
                    <span className="max-w-[180px] truncate">
                      Técnico: {selectedTecnicoLabel}
                    </span>
                  </TableFilterChip>
                )}

                {siteFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() => handleToggleDashboardFilter({ siteId: "" })}
                  >
                    <span className="max-w-[180px] truncate">
                      Site: {selectedSiteLabel}
                    </span>
                  </TableFilterChip>
                )}

                {msanFilter.trim() && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() => handleToggleDashboardFilter({ msan: "" })}
                  >
                    <span>MSAN: {msanFilter.trim()}</span>
                  </TableFilterChip>
                )}

                {empresaFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() => handleToggleDashboardFilter({ empresa: "" })}
                  >
                    <span>Empresa: {empresaFilter}</span>
                  </TableFilterChip>
                )}

                {tipoCredencialFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() =>
                      handleToggleDashboardFilter({ tipoCredencial: "" })
                    }
                  >
                    <span>Tipo Cred.: {tipoCredencialFilter}</span>
                  </TableFilterChip>
                )}

                {credencialFilter.trim() && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() =>
                      handleToggleDashboardFilter({ credencial: "" })
                    }
                  >
                    <span>Cód. Cred.: {credencialFilter.trim()}</span>
                  </TableFilterChip>
                )}

                {tipoServicoFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() =>
                      handleToggleDashboardFilter({ tipoServico: "" })
                    }
                  >
                    <span>Serviço: {tipoServicoFilter}</span>
                  </TableFilterChip>
                )}

                {turnoFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() => handleToggleDashboardFilter({ turno: "" })}
                  >
                    <span>Turno: {turnoFilter}</span>
                  </TableFilterChip>
                )}

                {emAndamentoFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() =>
                      handleToggleDashboardFilter({ emAndamento: "" })
                    }
                  >
                    <span>
                      Saída:{" "}
                      {emAndamentoFilter === "true"
                        ? "Em andamento"
                        : "Finalizados"}
                    </span>
                  </TableFilterChip>
                )}

                {aprovadoFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() =>
                      handleToggleDashboardFilter({ aprovado: "" })
                    }
                  >
                    <span>
                      Status:{" "}
                      {aprovadoFilter === "true"
                        ? "Aprovados"
                        : "Não aprovados"}
                    </span>
                  </TableFilterChip>
                )}

                {erroFilter && (
                  <TableFilterChip
                    accent="blue"
                    onRemove={() => handleToggleDashboardFilter({ erro: "" })}
                  >
                    <span>
                      Abertura:{" "}
                      {erroFilter === "true"
                        ? "Com erro na abertura"
                        : "Sem erro"}
                    </span>
                  </TableFilterChip>
                )}

                {sortBy !== "entrada_desc" && (
                  <TableFilterChip
                    variant="neutral"
                    onRemove={() => {
                      setSortBy("entrada_desc");
                      setCurrentPage(1);
                    }}
                  >
                    <ArrowDownUp className="h-3 w-3" />
                    <span>
                      {SORT_OPCOES.find((o) => o.value === sortBy)?.label}
                    </span>
                  </TableFilterChip>
                )}
              </div>
            )}
          </div>

          <div
            data-tour="telecom-tecnicos-historico-table"
            className="overflow-x-auto"
          >
            <Table>
              <TableHeader className="bg-zinc-50/80 dark:bg-zinc-950/60">
                <TableRow className="border-zinc-200 dark:border-zinc-800">
                  <TableHead>
                    <HeaderFilterPopover
                      label="Técnico"
                      active={Boolean(tecnicoFilter)}
                      activeCount={tecnicoFilter ? 1 : 0}
                      widthClass="w-80"
                      popoverWidth={320}
                      onOpenChange={handleFetchTecnicosOnOpen}
                    >
                      {({ close }) => (
                        <SingleSelectHeaderFilterContent
                          title="Filtrar por Técnico"
                          options={tecnicoOptions}
                          selectedValue={tecnicoFilter}
                          loading={loadingTecnicos}
                          searchable
                          searchPlaceholder="Buscar técnico ou doc..."
                          emptyText="Nenhum técnico encontrado."
                          onSelect={(val) => {
                            handleToggleDashboardFilter({ tecnicoId: val });
                            close();
                          }}
                          onClear={() => {
                            handleToggleDashboardFilter({ tecnicoId: "" });
                            close();
                          }}
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead>
                    <HeaderFilterPopover
                      label="Site"
                      active={Boolean(siteFilter)}
                      activeCount={siteFilter ? 1 : 0}
                      widthClass="w-80"
                      popoverWidth={320}
                      onOpenChange={handleFetchSitesOnOpen}
                    >
                      {({ close }) => (
                        <SingleSelectHeaderFilterContent
                          title="Filtrar por Site"
                          options={siteOptions}
                          selectedValue={siteFilter}
                          loading={loadingSites}
                          searchable
                          searchPlaceholder="Buscar site ou MSAN..."
                          emptyText="Nenhum site encontrado."
                          onSelect={(val) => {
                            handleToggleDashboardFilter({ siteId: val });
                            close();
                          }}
                          onClear={() => {
                            handleToggleDashboardFilter({ siteId: "" });
                            close();
                          }}
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead>
                    <HeaderFilterPopover
                      label="MSAN"
                      active={Boolean(msanFilter.trim())}
                      activeCount={msanFilter.trim() ? 1 : 0}
                      onOpenChange={handleFetchSitesOnOpen}
                    >
                      {({ close }) => (
                        <MsanHeaderFilterContent
                          value={msanFilter}
                          suggestions={msanSuggestions}
                          loading={loadingSites}
                          onApply={(val) =>
                            handleToggleDashboardFilter({ msan: val })
                          }
                          onClear={() =>
                            handleToggleDashboardFilter({ msan: "" })
                          }
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead>
                    <HeaderFilterPopover
                      label="Empresa"
                      active={Boolean(empresaFilter)}
                      activeCount={empresaFilter ? 1 : 0}
                    >
                      {({ close }) => (
                        <SingleSelectHeaderFilterContent
                          title="Filtrar por Empresa"
                          options={empresaOptions}
                          selectedValue={empresaFilter}
                          searchable
                          searchPlaceholder="Buscar empresa..."
                          emptyText="Nenhuma empresa encontrada."
                          onSelect={(val) => {
                            handleToggleDashboardFilter({ empresa: val });
                            close();
                          }}
                          onClear={() => {
                            handleToggleDashboardFilter({ empresa: "" });
                            close();
                          }}
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead>
                    <HeaderFilterPopover
                      label="Credencial"
                      active={Boolean(
                        credencialFilter.trim() || tipoCredencialFilter
                      )}
                      activeCount={
                        (credencialFilter.trim() ? 1 : 0) +
                        (tipoCredencialFilter ? 1 : 0)
                      }
                    >
                      {({ close }) => (
                        <CredencialHeaderFilterContent
                          credencialValue={credencialFilter}
                          tipoValue={tipoCredencialFilter}
                          onApplyCredencial={(val) =>
                            handleToggleDashboardFilter({ credencial: val })
                          }
                          onToggleTipo={(val) =>
                            handleToggleDashboardFilter({ tipoCredencial: val })
                          }
                          onClearAll={() =>
                            handleToggleDashboardFilter({
                              credencial: "",
                              tipoCredencial: "",
                            })
                          }
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead>
                    <HeaderFilterPopover
                      label="Serviço"
                      active={Boolean(tipoServicoFilter)}
                      activeCount={tipoServicoFilter ? 1 : 0}
                    >
                      {({ close }) => (
                        <SingleSelectHeaderFilterContent
                          title="Filtrar por Serviço"
                          options={servicoOptions}
                          selectedValue={tipoServicoFilter}
                          searchable
                          searchPlaceholder="Buscar serviço..."
                          emptyText="Nenhum serviço encontrado."
                          onSelect={(val) => {
                            handleToggleDashboardFilter({ tipoServico: val });
                            close();
                          }}
                          onClear={() => {
                            handleToggleDashboardFilter({ tipoServico: "" });
                            close();
                          }}
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead>
                    <HeaderFilterPopover
                      label="Entrada"
                      active={Boolean(
                        isCustomDateZoom ||
                          turnoFilter ||
                          sortBy !== "entrada_desc"
                      )}
                      activeCount={
                        (isCustomDateZoom ? 1 : 0) + (turnoFilter ? 1 : 0)
                      }
                      widthClass="w-80"
                      popoverWidth={320}
                    >
                      {({ close }) => (
                        <EntradaHeaderFilterContent
                          dataInicio={dataInicio}
                          dataFim={dataFim}
                          isCustomDateZoom={isCustomDateZoom}
                          selectedPreset={dashboardPreset}
                          turnoValue={turnoFilter}
                          sortBy={sortBy}
                          onSelectRange={handleSelectDateRange}
                          onSelectPreset={handleSelectDashboardPreset}
                          onToggleTurno={(val) =>
                            handleToggleDashboardFilter({ turno: val })
                          }
                          onChangeSort={(val) => {
                            setSortBy(val);
                            setCurrentPage(1);
                          }}
                          onClearAll={() => {
                            setSortBy("entrada_desc");
                            setCurrentPage(1);
                            if (isCustomDateZoom) {
                              handleSelectDashboardPreset(lastBasePreset, {
                                turno: "",
                              });
                            } else if (turnoFilter) {
                              handleToggleDashboardFilter({ turno: "" });
                            }
                          }}
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead>
                    <HeaderFilterPopover
                      label="Saída"
                      active={Boolean(emAndamentoFilter)}
                      activeCount={emAndamentoFilter ? 1 : 0}
                    >
                      {({ close }) => (
                        <SingleSelectHeaderFilterContent
                          title="Filtrar por Situação"
                          options={SAIDA_OPCOES}
                          selectedValue={emAndamentoFilter}
                          onSelect={(val) => {
                            handleToggleDashboardFilter({ emAndamento: val });
                            close();
                          }}
                          onClear={() => {
                            handleToggleDashboardFilter({ emAndamento: "" });
                            close();
                          }}
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead className="text-center">
                    <HeaderFilterPopover
                      label="Status"
                      align="center"
                      active={Boolean(aprovadoFilter)}
                      activeCount={aprovadoFilter ? 1 : 0}
                    >
                      {({ close }) => (
                        <SingleSelectHeaderFilterContent
                          title="Filtrar por Status"
                          options={STATUS_OPCOES}
                          selectedValue={aprovadoFilter}
                          onSelect={(val) => {
                            handleToggleDashboardFilter({ aprovado: val });
                            close();
                          }}
                          onClear={() => {
                            handleToggleDashboardFilter({ aprovado: "" });
                            close();
                          }}
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  <TableHead className="text-center">
                    <HeaderFilterPopover
                      label="Abertura"
                      align="center"
                      active={Boolean(erroFilter)}
                      activeCount={erroFilter ? 1 : 0}
                    >
                      {({ close }) => (
                        <SingleSelectHeaderFilterContent
                          title="Filtrar por Abertura"
                          options={ABERTURA_OPCOES}
                          selectedValue={erroFilter}
                          onSelect={(val) => {
                            handleToggleDashboardFilter({ erro: val });
                            close();
                          }}
                          onClear={() => {
                            handleToggleDashboardFilter({ erro: "" });
                            close();
                          }}
                          onClose={close}
                        />
                      )}
                    </HeaderFilterPopover>
                  </TableHead>

                  {podeEditar && (
                    <TableHead className="text-right">Ações</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingList ? (
                  <TableRow>
                    <TableCell colSpan={colSpanCount} className="h-48 text-center">
                      <div className="flex flex-col items-center justify-center gap-3 text-zinc-500 dark:text-zinc-400">
                        <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                        <span className="text-xs">
                          Consultando histórico de acessos...
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredAcessos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={colSpanCount} className="h-48 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                        <History className="h-8 w-8 text-blue-500/70" />
                        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                          Nenhum acesso encontrado
                        </p>
                        <p className="text-xs">
                          Ajuste os filtros nos cabeçalhos ou a busca rápida
                          para visualizar outros acessos.
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  acessosPaginados.map((ac) => (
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
                        ) : ac.erro ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[11px] font-semibold text-red-600 dark:text-red-400">
                            <AlertTriangle className="h-3 w-3" />
                            Erro na abertura
                          </span>
                        ) : !ac.aprovado ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            <XCircle className="h-3 w-3" />
                            Não aprovado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                            <Clock className="h-3 w-3" />
                            Em andamento
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="text-center">
                        {ac.aprovado ? (
                          <Tooltip content="Aprovado" className="inline-flex">
                            <span className="inline-flex items-center justify-center rounded-full bg-emerald-500/10 p-1 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" />
                            </span>
                          </Tooltip>
                        ) : (
                          <Tooltip
                            content="Não aprovado"
                            className="inline-flex"
                          >
                            <span className="inline-flex items-center justify-center rounded-full bg-zinc-500/10 p-1 text-zinc-500">
                              <XCircle className="h-4 w-4" />
                            </span>
                          </Tooltip>
                        )}
                      </TableCell>

                      <TableCell className="text-center">
                        {ac.erro ? (
                          <Tooltip
                            content="Com erro na abertura"
                            className="inline-flex"
                          >
                            <span className="inline-flex items-center justify-center rounded-full bg-red-500/10 p-1 text-red-600 dark:text-red-400">
                              <AlertTriangle className="h-4 w-4" />
                            </span>
                          </Tooltip>
                        ) : (
                          <Tooltip
                            content="Abertura sem erro"
                            className="inline-flex"
                          >
                            <span className="inline-flex items-center justify-center rounded-full bg-emerald-500/10 p-1 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" />
                            </span>
                          </Tooltip>
                        )}
                      </TableCell>

                      {podeEditar && (
                        <TableCell className="text-right">
                          <Tooltip
                            content="Editar acesso"
                            className="inline-flex"
                          >
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleOpenEdit(ac)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </Tooltip>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <CardContent className="px-4 py-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
            {/* Paginação (10 por página) + Carregar +30 quando aplicável */}
            {!loadingList && filteredAcessos.length > 0 ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Mostrando{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {(safeCurrentPage - 1) * PAGE_SIZE + 1}
                  </strong>
                  –
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {Math.min(
                      safeCurrentPage * PAGE_SIZE,
                      filteredAcessos.length
                    )}
                  </strong>{" "}
                  de{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {filteredAcessos.length}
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
                          allPeriodOverride: dashboardPreset === "all",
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
            ) : (
              <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  {loadingList
                    ? "Carregando..."
                    : "0 registro(s) exibido(s)"}
                </span>
                {hasMore && !loadingList && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      executarBusca({
                        nextLimit: queryLimit + 30,
                        resetPage: false,
                        allPeriodOverride: dashboardPreset === "all",
                      })
                    }
                    className="h-8 text-xs border-blue-500/30 text-blue-600 dark:text-blue-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Buscar +30
                  </Button>
                )}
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
