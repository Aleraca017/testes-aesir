"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Search,
  DownloadCloud,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  Eye,
  Check,
  Car,
  MapPin,
  User,
  FileText,
  ShieldAlert,
  ArrowRight,
  RefreshCw,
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
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/inteligencia/sindicancia/integracao";

const WEEK_DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS_PT = [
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

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatBrDate(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "—";
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

function formatBrDateTime(isoString) {
  if (!isoString) return "—";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildCalendarDays(year, month) {
  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = [];

  for (let i = 0; i < startWeekday; i++) {
    days.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(toIsoDate(new Date(year, month, d)));
  }
  return days;
}

function RangeCalendar({ startDate, endDate, onChange }) {
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [hoverDate, setHoverDate] = useState(null);

  const days = useMemo(
    () => buildCalendarDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDayClick = (iso) => {
    if (!startDate || (startDate && endDate)) {
      onChange({ startDate: iso, endDate: "" });
      return;
    }
    if (iso < startDate) {
      onChange({ startDate: iso, endDate: startDate });
    } else {
      onChange({ startDate, endDate: iso });
    }
  };

  const applyPreset = (daysBack, mode = "rolling") => {
    const end = new Date();
    let start = new Date();
    if (mode === "month") {
      start = new Date(end.getFullYear(), end.getMonth(), 1);
    } else {
      start.setDate(end.getDate() - daysBack);
    }
    setViewYear(end.getFullYear());
    setViewMonth(end.getMonth());
    onChange({ startDate: toIsoDate(start), endDate: toIsoDate(end) });
  };

  const previewEnd = endDate || hoverDate;
  const rangeStart =
    startDate && previewEnd && previewEnd < startDate ? previewEnd : startDate;
  const rangeEnd =
    startDate && previewEnd && previewEnd < startDate ? startDate : previewEnd;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => applyPreset(0)}
          className="h-7 text-xs border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
        >
          Hoje
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => applyPreset(6)}
          className="h-7 text-xs border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
        >
          Últimos 7 dias
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => applyPreset(29)}
          className="h-7 text-xs border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
        >
          Últimos 30 dias
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => applyPreset(0, "month")}
          className="h-7 text-xs border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
        >
          Este mês
        </Button>
      </div>

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3">
        <div className="flex items-center justify-between mb-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handlePrevMonth}
            className="h-7 w-7 text-zinc-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {MONTHS_PT[viewMonth]} {viewYear}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleNextMonth}
            className="h-7 w-7 text-zinc-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center mb-1">
          {WEEK_DAYS.map((day) => (
            <div
              key={day}
              className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 py-1"
            >
              {day}
            </div>
          ))}
        </div>

        <div
          className="grid grid-cols-7 gap-1"
          onMouseLeave={() => setHoverDate(null)}
        >
          {days.map((iso, idx) => {
            if (!iso) {
              return <div key={`empty-${idx}`} className="h-8" />;
            }

            const dayNum = Number(iso.slice(8, 10));
            const isStart = startDate === iso;
            const isEnd = endDate === iso;
            const isSelectedEdge = isStart || isEnd;
            const inRange =
              Boolean(rangeStart && rangeEnd) &&
              iso > rangeStart &&
              iso < rangeEnd;
            const isToday = iso === toIsoDate(today);

            return (
              <button
                key={iso}
                type="button"
                onClick={() => handleDayClick(iso)}
                onMouseEnter={() => {
                  if (startDate && !endDate) setHoverDate(iso);
                }}
                className={cn(
                  "h-8 w-full rounded-md text-xs font-medium transition-colors relative flex items-center justify-center",
                  isSelectedEdge
                    ? "bg-red-600 text-white shadow-xs hover:bg-red-700"
                    : inRange
                    ? "bg-red-500/15 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                    : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800",
                  isToday &&
                    !isSelectedEdge &&
                    "ring-1 ring-red-500/50 font-semibold"
                )}
              >
                {dayNum}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-3 py-2">
          <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
            De (startDate)
          </span>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {formatBrDate(startDate)}
          </span>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-3 py-2">
          <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
            Para (endDate)
          </span>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {formatBrDate(endDate)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function IntegracaoSindicanciaPage() {
  const { apiFetch } = useApiAuth();

  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const sevenDaysAgoIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toIsoDate(d);
  }, []);

  const [dateRange, setDateRange] = useState({
    startDate: sevenDaysAgoIso,
    endDate: todayIso,
  });

  const [loadingFetch, setLoadingFetch] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [sindicancias, setSindicancias] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [filterMode, setFilterMode] = useState("todos"); // todos | novos | existentes
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());

  const [detailItem, setDetailItem] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleBuscarSci2 = async () => {
    if (!dateRange.startDate || !dateRange.endDate) {
      toast.warning("Selecione o intervalo De - Para", {
        description:
          "Clique na data inicial e na data final no calendário antes de buscar.",
      });
      return;
    }

    setLoadingFetch(true);
    try {
      const params = new URLSearchParams({
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      });
      const response = await apiFetch(`${API_ENDPOINT}?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Erro ao consultar SCI2", {
          description:
            data?.error || "Não foi possível obter os casos de sindicância.",
        });
        return;
      }

      const list = Array.isArray(data?.sindicancias) ? data.sindicancias : [];
      setSindicancias(list);
      setHasSearched(true);

      const autoSelect = new Set(
        list.filter((item) => !item.jaImportada).map((item) => item._key)
      );
      setSelectedKeys(autoSelect);

      if (list.length === 0) {
        toast.info("Nenhuma sindicância encontrada", {
          description: `Sem registros entre ${formatBrDate(
            dateRange.startDate
          )} e ${formatBrDate(dateRange.endDate)}.`,
        });
      } else {
        toast.success(`${list.length} sindicância(s) carregada(s)`, {
          description: `${autoSelect.size} nova(s) pré-selecionada(s) para importação.`,
        });
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível comunicar com o servidor.",
      });
    } finally {
      setLoadingFetch(false);
    }
  };

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sindicancias.filter((item) => {
      if (filterMode === "novos" && item.jaImportada) return false;
      if (filterMode === "existentes" && !item.jaImportada) return false;

      if (!q) return true;
      const haystack = [
        item.numeroSindicancia,
        item.descricaoSindicancia,
        item.nomeCliente,
        item.placa,
        item.nomeAnalista,
        item.cidade,
        item.estado,
        item.status,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sindicancias, filterMode, searchTerm]);

  const selectedItems = useMemo(
    () => sindicancias.filter((item) => selectedKeys.has(item._key)),
    [sindicancias, selectedKeys]
  );

  const selectableFiltered = useMemo(
    () => filteredList.filter((item) => !item.jaImportada),
    [filteredList]
  );

  const allFilteredSelected =
    selectableFiltered.length > 0 &&
    selectableFiltered.every((item) => selectedKeys.has(item._key));

  const toggleSelectAllFiltered = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const item of selectableFiltered) next.delete(item._key);
      } else {
        for (const item of selectableFiltered) next.add(item._key);
      }
      return next;
    });
  };

  const toggleSelectOne = (key) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleConfirmImport = async () => {
    if (selectedItems.length === 0) return;

    setSavingImport(true);
    try {
      const payloadSindicancias = selectedItems.map((item) => ({
        ...item,
        status: "pendente",
      }));

      const response = await apiFetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sindicancias: payloadSindicancias }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Erro ao salvar sindicâncias", {
          description:
            data?.error || "Não foi possível gravar os dados.",
        });
        return;
      }

      const importedSet = new Set(data?.numerosImportados || []);
      setSindicancias((prev) =>
        prev.map((item) =>
          importedSet.has(item.numeroSindicancia)
            ? { ...item, jaImportada: true }
            : item
        )
      );
      setSelectedKeys(new Set());
      setConfirmOpen(false);

      toast.success("Integração concluída", {
        description: `${data?.importadas ?? 0} sindicância(s) salva(s) na coleção interna${
          data?.duplicadas ? ` (${data.duplicadas} já existente(s) ignorada(s))` : ""
        }.`,
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Erro ao enviar os dados para o banco interno.",
      });
    } finally {
      setSavingImport(false);
    }
  };

  const totalNovas = useMemo(
    () => sindicancias.filter((s) => !s.jaImportada).length,
    [sindicancias]
  );

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1600px] mx-auto">
      {/* Cabeçalho */}
      <motion.div
        data-tour="sindicancia-integracao-header"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-red-600/10 dark:bg-red-500/15 border border-red-500/25 flex items-center justify-center shrink-0">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Integração de Sindicâncias (SCI2)
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Consulte casos do SCI2 por período, revise os dados mapeados e confirme antes de gravar.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            data-tour="sindicancia-integracao-importar"
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={selectedItems.length === 0 || savingImport}
            className="bg-red-600 hover:bg-red-700 text-white shadow-sm disabled:opacity-50"
          >
            <Database className="h-4 w-4 mr-2" />
            Importar Selecionadas ({selectedItems.length})
          </Button>
        </div>
      </motion.div>

      {/* Grid principal: Calendário Range + Tabela de Pré-visualização */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda: Calendário De-Para */}
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25, delay: 0.05 }}
          className="lg:col-span-4 xl:col-span-3"
        >
          <Card
            data-tour="sindicancia-integracao-periodo"
            className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm"
          >
            <CardHeader className="pb-3 border-b border-zinc-100 dark:border-zinc-800/80">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-red-600 dark:text-red-400" />
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Período da Consulta (De - Para)
                </h2>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Selecione a data inicial e final no calendário abaixo.
              </p>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <RangeCalendar
                startDate={dateRange.startDate}
                endDate={dateRange.endDate}
                onChange={setDateRange}
              />

              <Button
                type="button"
                onClick={handleBuscarSci2}
                disabled={
                  loadingFetch || !dateRange.startDate || !dateRange.endDate
                }
                className="w-full bg-red-600 hover:bg-red-700 text-white"
              >
                {loadingFetch ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Consultando SCI2...
                  </>
                ) : (
                  <>
                    <DownloadCloud className="h-4 w-4 mr-2" />
                    Buscar Sindicâncias
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </motion.div>

        {/* Coluna Direita: Pré-visualização dos Casos */}
        <motion.div
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25, delay: 0.08 }}
          className="lg:col-span-8 xl:col-span-9 space-y-4"
        >
          {/* Barra de Resumo e Filtros */}
          <Card
            data-tour="sindicancia-integracao-filtros"
            className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm"
          >
            <CardContent className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filtrar por nº, placa, cliente, analista, cidade/UF..."
                  className="pl-9 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "todos", label: `Todos (${sindicancias.length})` },
                  { id: "novos", label: `Novos (${totalNovas})` },
                  {
                    id: "existentes",
                    label: `Já no banco (${sindicancias.length - totalNovas})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border",
                      filterMode === tab.id
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-zinc-100 text-zinc-700 border-zinc-200 hover:bg-zinc-200/70 dark:bg-zinc-800/70 dark:text-zinc-300 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Tabela */}
          <Card
            data-tour="sindicancia-integracao-tabela"
            className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm overflow-hidden"
          >
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60">
                    <TableHead className="w-10">
                      <button
                        type="button"
                        onClick={toggleSelectAllFiltered}
                        disabled={selectableFiltered.length === 0}
                        aria-label="Selecionar todos os novos"
                        className={cn(
                          "h-4 w-4 rounded border flex items-center justify-center transition-colors",
                          allFilteredSelected
                            ? "bg-red-600 border-red-600 text-white"
                            : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900",
                          selectableFiltered.length === 0 &&
                            "opacity-40 cursor-not-allowed"
                        )}
                      >
                        {allFilteredSelected && <Check className="h-3 w-3" />}
                      </button>
                    </TableHead>
                    <TableHead>Nº</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Cliente / Descrição</TableHead>
                    <TableHead>Placa / Tipo</TableHead>
                    <TableHead>Cidade / UF</TableHead>
                    <TableHead>Status / Parecer</TableHead>
                    <TableHead>Banco</TableHead>
                    <TableHead className="text-right">Detalhes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingFetch ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-44 text-center">
                        <div className="flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400">
                          <Loader2 className="h-6 w-6 animate-spin text-red-600 dark:text-red-400" />
                          <span className="text-sm">
                            Buscando sindicâncias na API SCI2...
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : !hasSearched ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-48 text-center">
                        <div className="flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                          <CalendarIcon className="h-8 w-8 text-red-500/70" />
                          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                            Nenhuma consulta realizada ainda
                          </p>
                          <p className="text-xs">
                            Escolha o intervalo De - Para no calendário e clique em{" "}
                            <strong className="text-red-600 dark:text-red-400">
                              Buscar Sindicâncias
                            </strong>
                            .
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : filteredList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-40 text-center">
                        <div className="flex flex-col items-center justify-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                          <AlertCircle className="h-6 w-6 text-zinc-400" />
                          <span className="text-sm">
                            Nenhum registro encontrado para os filtros atuais.
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    <AnimatePresence initial={false}>
                      {filteredList.map((item) => {
                        const isSelected = selectedKeys.has(item._key);
                        return (
                          <motion.tr
                            key={item._key}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className={cn(
                              "border-b border-zinc-100 dark:border-zinc-800/80 transition-colors",
                              isSelected
                                ? "bg-red-500/5 dark:bg-red-500/10"
                                : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                            )}
                          >
                            <TableCell>
                              <button
                                type="button"
                                disabled={item.jaImportada}
                                onClick={() => toggleSelectOne(item._key)}
                                aria-label={`Selecionar sindicância ${item.numeroSindicancia}`}
                                className={cn(
                                  "h-4 w-4 rounded border flex items-center justify-center transition-colors",
                                  item.jaImportada
                                    ? "bg-zinc-200 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 opacity-50 cursor-not-allowed"
                                    : isSelected
                                    ? "bg-red-600 border-red-600 text-white"
                                    : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                                )}
                              >
                                {isSelected && <Check className="h-3 w-3" />}
                              </button>
                            </TableCell>
                            <TableCell className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                              #{item.numeroSindicancia ?? "—"}
                            </TableCell>
                            <TableCell className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                              {formatBrDateTime(item.dataSindicancia)}
                            </TableCell>
                            <TableCell className="max-w-[280px]">
                              <div className="font-medium text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                {item.nomeCliente || "—"}
                              </div>
                              <div
                                className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate"
                                title={item.descricaoSindicancia}
                              >
                                {item.descricaoSindicancia || "Sem descrição"}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono font-medium text-zinc-800 dark:text-zinc-200">
                                {item.placa || "—"}
                              </span>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                {item.nomeTipoSindicancia || "—"} •{" "}
                                {item.nomeTipoVeiculo || "—"}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {item.cidade || "—"} /{" "}
                              <span className="font-semibold text-red-600 dark:text-red-400">
                                {item.estado || "—"}
                              </span>
                            </TableCell>
                            <TableCell className="text-xs">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/20">
                                {item.status || "—"}
                              </span>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                {item.statusParecer || "—"} •{" "}
                                {item.statusCampo || "—"}
                              </div>
                            </TableCell>
                            <TableCell>
                              {item.jaImportada ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Importada
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                  <RefreshCw className="h-3 w-3" />
                                  Pendente
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setDetailItem(item)}
                                className="h-7 px-2 text-xs hover:text-red-600 dark:hover:text-red-400"
                              >
                                <Eye className="h-3.5 w-3.5 mr-1" />
                                Ver
                              </Button>
                            </TableCell>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </motion.div>
      </div>

      {/* Sheet de Detalhes do Payload */}
      <Sheet open={Boolean(detailItem)} onOpenChange={() => setDetailItem(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2 text-zinc-900 dark:text-zinc-50">
              <FileText className="h-5 w-5 text-red-600 dark:text-red-400" />
              Sindicância #{detailItem?.numeroSindicancia}
            </SheetTitle>
            <SheetDescription>
              Conferência dos campos mapeados para gravação na coleção{" "}
              <code className="text-red-600 dark:text-red-400">sindicancias</code>.
            </SheetDescription>
          </SheetHeader>

          {detailItem && (
            <div className="mt-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
                  <Label className="text-[11px] text-zinc-500">
                    dataSindicancia (Timestamp)
                  </Label>
                  <p className="font-medium mt-1 text-zinc-900 dark:text-zinc-100">
                    {formatBrDateTime(detailItem.dataSindicancia)}
                  </p>
                </div>
                <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
                  <Label className="text-[11px] text-zinc-500">
                    numeroSindicancia (int)
                  </Label>
                  <p className="font-mono font-semibold mt-1 text-zinc-900 dark:text-zinc-100">
                    {detailItem.numeroSindicancia}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center gap-1.5 text-zinc-500">
                  <User className="h-3.5 w-3.5 text-red-500" />
                  <span>Pessoas & Cliente</span>
                </div>
                <p>
                  <strong>Cliente:</strong> {detailItem.nomeCliente || "—"}
                </p>
                <p>
                  <strong>Criador:</strong> {detailItem.criadorSindicancia || "—"}
                </p>
                <p>
                  <strong>Analista:</strong> {detailItem.nomeAnalista || "—"}
                </p>
                <p>
                  <strong>Modalidade:</strong> {detailItem.nomeModalidade || "—"}
                </p>
              </div>

              <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center gap-1.5 text-zinc-500">
                  <Car className="h-3.5 w-3.5 text-red-500" />
                  <span>Ocorrência & Veículo</span>
                </div>
                <p>
                  <strong>Descrição:</strong>{" "}
                  {detailItem.descricaoSindicancia || "—"}
                </p>
                <p>
                  <strong>Tipo Sindicância:</strong>{" "}
                  {detailItem.nomeTipoSindicancia || "—"}
                </p>
                <p>
                  <strong>Tipo Veículo:</strong>{" "}
                  {detailItem.nomeTipoVeiculo || "—"}
                </p>
                <p>
                  <strong>Placa:</strong> {detailItem.placa || "—"}
                </p>
              </div>

              <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center gap-1.5 text-zinc-500">
                  <MapPin className="h-3.5 w-3.5 text-red-500" />
                  <span>Localização & Status</span>
                </div>
                <p>
                  <strong>Cidade / UF:</strong> {detailItem.cidade || "—"} /{" "}
                  <span className="font-semibold text-red-600 dark:text-red-400">
                    {detailItem.estado || "—"}
                  </span>{" "}
                  {detailItem.estadoOriginal &&
                    detailItem.estadoOriginal !== detailItem.estado && (
                      <span className="text-zinc-400">
                        (original: {detailItem.estadoOriginal})
                      </span>
                    )}
                </p>
                <p>
                  <strong>status:</strong> {detailItem.status || "—"}
                </p>
                <p>
                  <strong>statusParecer:</strong>{" "}
                  {detailItem.statusParecer || "—"}
                </p>
                <p>
                  <strong>statusCampo:</strong> {detailItem.statusCampo || "—"}
                </p>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Sheet de Confirmação Antes de Subir para o Banco */}
      <Sheet open={confirmOpen} onOpenChange={setConfirmOpen}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2 text-zinc-900 dark:text-zinc-50">
              <Database className="h-5 w-5 text-red-600 dark:text-red-400" />
              Confirmar Importação para o Banco
            </SheetTitle>
            <SheetDescription>
              Revise os {selectedItems.length} registro(s) selecionado(s) antes de gravar.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-red-500/25 bg-red-500/5 dark:bg-red-500/10 p-3.5 text-xs space-y-1">
              <div className="font-semibold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4" />
                Resumo da operação
              </div>
              <p className="text-zinc-600 dark:text-zinc-300">
                Período consultado:{" "}
                <strong>{formatBrDate(dateRange.startDate)}</strong>{" "}
                <ArrowRight className="inline h-3 w-3 mx-0.5" />{" "}
                <strong>{formatBrDate(dateRange.endDate)}</strong>
              </p>
              <p className="text-zinc-600 dark:text-zinc-300">
                Total selecionado para gravação:{" "}
                <strong>{selectedItems.length} sindicância(s)</strong>
              </p>
              <p className="text-zinc-600 dark:text-zinc-300">
                Status inicial{" "}
                <strong className="text-red-600 dark:text-red-400">
                  pendente
                </strong>
              </p>
            </div>

            <div className="max-h-[420px] overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
              {selectedItems.map((item) => (
                <div
                  key={item._key}
                  className="p-3 text-xs flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                      #{item.numeroSindicancia} • {item.nomeCliente || "—"}
                    </div>
                    <div className="text-zinc-500 dark:text-zinc-400 truncate">
                      {item.descricaoSindicancia || "Sem descrição"}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                      {item.placa || "Sem placa"} • {item.cidade || "—"}/
                      <span className="text-red-600 dark:text-red-400 font-semibold">
                        {item.estado || "—"}
                      </span>{" "}
                      • {item.status || "—"}
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-zinc-400">
                    {formatBrDateTime(item.dataSindicancia)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <SheetFooter className="mt-6 gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={savingImport}
            >
              Voltar e Revisar
            </Button>
            <Button
              type="button"
              onClick={handleConfirmImport}
              disabled={savingImport || selectedItems.length === 0}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {savingImport ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Salvando no Banco...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Confirmar e Salvar ({selectedItems.length})
                </>
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
