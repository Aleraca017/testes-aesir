"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  History,
  Home,
  Loader2,
  RefreshCw,
  Search,
  User,
  UserCheck,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateBr } from "@/lib/escalas-utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const TIPO_FILTROS = [
  { id: "todos", label: "Todos" },
  { id: "12x36", label: "12x36" },
  { id: "5x2", label: "5x2" },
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

function formatDateTimeBr(val) {
  if (!val) return "—";
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return formatDateBr(val);
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return formatDateBr(val);
  }
}

function formatMesReferenciaLabel(mesRef) {
  if (!mesRef || typeof mesRef !== "string") return "Sem mês";
  const match = /^(\d{4})-(\d{2})$/.exec(mesRef.trim());
  if (!match) return mesRef;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return mesRef;
  return `${MESES_PT[monthIndex]} de ${year}`;
}

function getIniciais(nome) {
  if (!nome || typeof nome !== "string") return "?";
  const parts = nome.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function fetchHistoricoTrocas(apiFetch) {
  const res = await apiFetch("/api/rh/historico-trocas", {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data?.error || "Não foi possível carregar o histórico de trocas."
    );
  }
  return data;
}

export default function RhHistoricoTrocasPage() {
  const { apiFetch } = useApiAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [trocas, setTrocas] = useState([]);

  // Filtros
  const [tipoFiltro, setTipoFiltro] = useState("todos");
  const [mesFiltro, setMesFiltro] = useState("todos");
  const [searchQuery, setSearchQuery] = useState("");

  // Popover do aprovador ao clicar no status
  const [statusPopover, setStatusPopover] = useState(null); // { troca, top, left }
  const popoverRef = useRef(null);

  const aplicarDados = useCallback((data) => {
    const lista = Array.isArray(data.trocas) ? data.trocas : [];
    setTrocas(lista.filter((t) => t.status === "aprovado"));
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchHistoricoTrocas(apiFetch);
      aplicarDados(data);
    } catch (err) {
      toast.error(err?.message || "Erro ao atualizar histórico de trocas.");
    } finally {
      setRefreshing(false);
    }
  }, [aplicarDados, apiFetch]);

  useEffect(() => {
    let cancelado = false;
    fetchHistoricoTrocas(apiFetch)
      .then((data) => {
        if (!cancelado) aplicarDados(data);
      })
      .catch((err) => {
        if (!cancelado) {
          toast.error(
            err?.message || "Erro ao consultar o histórico de trocas."
          );
        }
      })
      .finally(() => {
        if (!cancelado) setLoading(false);
      });

    return () => {
      cancelado = true;
    };
  }, [aplicarDados, apiFetch]);

  useEffect(() => {
    if (!statusPopover) return;

    function handlePointerDown(e) {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setStatusPopover(null);
      }
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setStatusPopover(null);
      }
    }

    function handleClose() {
      setStatusPopover(null);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleClose, true);
    window.addEventListener("resize", handleClose);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleClose, true);
      window.removeEventListener("resize", handleClose);
    };
  }, [statusPopover]);

  const handleClickStatus = (e, troca) => {
    e.stopPropagation();

    if (statusPopover?.troca?.id === troca.id) {
      setStatusPopover(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const popoverWidth = 288;
    const popoverHeight = 155;
    const margin = 12;

    const preferredLeft = rect.right - popoverWidth;
    const left = Math.max(
      margin,
      Math.min(preferredLeft, window.innerWidth - popoverWidth - margin)
    );

    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popoverHeight + margin
        ? rect.bottom + 8
        : Math.max(margin, rect.top - popoverHeight - 8);

    setStatusPopover({ troca, top, left });
  };

  const mesesDisponiveis = useMemo(() => {
    const set = new Set();
    for (const t of trocas) {
      if (t.mesReferencia) set.add(t.mesReferencia);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [trocas]);

  const mesesOptions = useMemo(
    () => [
      { value: "todos", label: "Todos os meses" },
      ...mesesDisponiveis.map((m) => ({
        value: m,
        label: formatMesReferenciaLabel(m),
      })),
    ],
    [mesesDisponiveis]
  );

  const trocasFiltradas = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();

    return trocas.filter((t) => {
      if (tipoFiltro !== "todos" && t.tipo !== tipoFiltro) {
        return false;
      }

      if (mesFiltro !== "todos" && t.mesReferencia !== mesFiltro) {
        return false;
      }

      if (!termo) return true;

      return (
        t.solicitanteNome?.toLowerCase().includes(termo) ||
        t.solicitanteDiretoria?.toLowerCase().includes(termo) ||
        t.solicitadoNome?.toLowerCase().includes(termo) ||
        t.solicitadoDiretoria?.toLowerCase().includes(termo) ||
        t.aprovadoPorNome?.toLowerCase().includes(termo) ||
        t.diretoriaNome?.toLowerCase().includes(termo) ||
        t.escalaNome?.toLowerCase().includes(termo) ||
        t.tipo?.toLowerCase().includes(termo) ||
        formatDateBr(t.dataFolgaSolicitante).includes(termo) ||
        formatDateBr(t.dataFolgaColega).includes(termo)
      );
    });
  }, [trocas, tipoFiltro, mesFiltro, searchQuery]);

  const temFiltros =
    tipoFiltro !== "todos" ||
    mesFiltro !== "todos" ||
    searchQuery.trim().length > 0;

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 space-y-4">
      {/* Barra superior */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col gap-3 rounded-2xl border border-zinc-200/90 bg-white px-4 py-3.5 shadow-sm dark:border-zinc-800/90 dark:bg-zinc-950/95 xl:flex-row xl:items-center xl:justify-between"
      >
        <div
          data-tour="rh-historico-trocas-header"
          className="flex items-center gap-2.5"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <History className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Histórico de Trocas Aprovadas
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Clique no status{" "}
              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                Aprovado
              </span>{" "}
              para visualizar quem realizou a aprovação.
            </p>
          </div>
        </div>

        <div
          data-tour="rh-historico-trocas-filtros"
          className="flex flex-wrap items-center gap-2.5"
        >
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <Input
              type="search"
              placeholder="Buscar colaborador, diretoria, data..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 rounded-lg border-zinc-200 bg-zinc-50/70 pl-8 text-xs dark:border-zinc-800 dark:bg-zinc-900/70"
            />
          </div>

          <div className="inline-flex h-9 items-center rounded-lg border border-zinc-200 bg-zinc-50/70 p-0.5 dark:border-zinc-800 dark:bg-zinc-900/70">
            {TIPO_FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTipoFiltro(f.id)}
                className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                  tipoFiltro === f.id
                    ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {mesesDisponiveis.length > 0 && (
            <div className="w-full sm:w-52">
              <SearchableSelect
                id="rh-historico-mes"
                value={mesFiltro}
                onValueChange={(val) => setMesFiltro(val || "todos")}
                options={mesesOptions}
                icon={CalendarDays}
                placeholder="Todos os meses"
                searchPlaceholder="Buscar mês..."
                emptyMessage="Nenhum mês encontrado."
                allowClear={mesFiltro !== "todos"}
                clearOptionValue="todos"
                className="h-9 rounded-lg border-zinc-200 bg-zinc-50/70 text-xs dark:border-zinc-800 dark:bg-zinc-900/70"
              />
            </div>
          )}

          {temFiltros && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setTipoFiltro("todos");
                setMesFiltro("todos");
                setSearchQuery("");
              }}
              className="h-9 px-2.5 text-xs text-zinc-500 dark:text-zinc-400"
            >
              Limpar
            </Button>
          )}

          <Tooltip content="Atualizar histórico" className="inline-flex">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              aria-label="Atualizar histórico"
              className="h-9 w-9 p-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
            </Button>
          </Tooltip>
        </div>
      </motion.div>

      {/* Tabela de Trocas Aprovadas */}
      <motion.div
        data-tour="rh-historico-trocas-tabela"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.04 }}
        className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-sm dark:border-zinc-800/90 dark:bg-zinc-950"
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-zinc-500 dark:text-zinc-400">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-xs">
              Carregando histórico de trocas aprovadas...
            </span>
          </div>
        ) : trocasFiltradas.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <History className="mb-2 h-8 w-8 text-zinc-400" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Nenhuma troca aprovada encontrada
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Não há registros correspondentes aos filtros selecionados.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-zinc-50/90 dark:bg-zinc-900/50">
                <TableRow className="border-zinc-200/80 dark:border-zinc-800/80">
                  <TableHead className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Solicitante
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Tipo
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Dia (Recebe/Ganha)
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Dia (Paga/Cede)
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Solicitado
                  </TableHead>
                  <TableHead className="px-5 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Status
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {trocasFiltradas.map((t) => {
                  const is5x2 = t.tipo === "5x2";
                  const isPopoverOpen = statusPopover?.troca?.id === t.id;

                  // 12x36: ganha folga em dataFolgaSolicitante e cobre plantão em dataFolgaColega
                  // 5x2: ganha novo Home Office em dataFolgaColega e cede Home Office original em dataFolgaSolicitante
                  const diaGanha = is5x2
                    ? t.dataFolgaColega
                    : t.dataFolgaSolicitante;
                  const labelGanha = is5x2
                    ? "NOVO HOME OFFICE"
                    : "FOLGA DESEJADA";

                  const diaCede = is5x2
                    ? t.dataFolgaSolicitante
                    : t.dataFolgaColega;
                  const labelCede = is5x2
                    ? "H.O. CANCELADO"
                    : "PLANTÃO ASSUMIDO";

                  const dirSolicitante =
                    t.solicitanteDiretoria ||
                    t.diretoriaNome ||
                    t.solicitanteCargo ||
                    "—";
                  const dirSolicitado =
                    t.solicitadoDiretoria ||
                    t.diretoriaNome ||
                    t.solicitadoCargo ||
                    "—";

                  return (
                    <TableRow
                      key={t.id}
                      className="border-zinc-200/70 transition-colors hover:bg-zinc-50/80 dark:border-zinc-800/70 dark:hover:bg-zinc-900/40"
                    >
                      {/* SOLICITANTE */}
                      <TableCell className="px-5 py-3.5 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-xs font-bold text-zinc-700 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-200">
                            {getIniciais(t.solicitanteNome)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {t.solicitanteNome}
                            </p>
                            <p className="truncate text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              {dirSolicitante}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      {/* TIPO */}
                      <TableCell className="px-4 py-3.5 align-middle">
                        {is5x2 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-700 dark:border-sky-400/30 dark:bg-sky-500/20 dark:text-sky-300">
                            <Home className="h-3 w-3 shrink-0" />
                            5x2
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/35 bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/20 dark:text-indigo-300">
                            <Clock className="h-3 w-3 shrink-0" />
                            12x36
                          </span>
                        )}
                      </TableCell>

                      {/* DIA (RECEBE/GANHA) */}
                      <TableCell className="px-4 py-3.5 align-middle">
                        <div>
                          <p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatDateBr(diaGanha)}
                          </p>
                          <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            {labelGanha}
                          </p>
                        </div>
                      </TableCell>

                      {/* DIA (PAGA/CEDE) */}
                      <TableCell className="px-4 py-3.5 align-middle">
                        <div>
                          <p className="text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                            {diaCede ? formatDateBr(diaCede) : "-"}
                          </p>
                          <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            {labelCede}
                          </p>
                        </div>
                      </TableCell>

                      {/* SOLICITADO */}
                      <TableCell className="px-4 py-3.5 align-middle">
                        {is5x2 ? (
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-zinc-300 bg-zinc-50 text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-500">
                              <User className="h-4 w-4" />
                            </div>
                            <span className="text-xs font-medium italic uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              AJUSTE PRÓPRIO
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-xs font-bold text-zinc-700 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-200">
                              {getIniciais(t.solicitadoNome || "?")}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                {t.solicitadoNome || "—"}
                              </p>
                              <p className="truncate text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                {dirSolicitado}
                              </p>
                            </div>
                          </div>
                        )}
                      </TableCell>

                      {/* STATUS (clicável para exibir aprovador) */}
                      <TableCell className="px-5 py-3.5 text-center align-middle">
                        <Tooltip
                          content="Clique para ver quem aprovou"
                          delay={90}
                          className="inline-flex"
                        >
                          <button
                            type="button"
                            onClick={(e) => handleClickStatus(e, t)}
                            aria-expanded={isPopoverOpen}
                            className={`inline-flex min-w-[116px] cursor-pointer items-center justify-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 shadow-2xs transition-all hover:bg-emerald-400 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400 ${
                              isPopoverOpen
                                ? "ring-2 ring-emerald-400/60 ring-offset-2 ring-offset-white dark:ring-offset-zinc-950"
                                : ""
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Aprovado</span>
                          </button>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Rodapé */}
        {!loading && (
          <div className="flex items-center justify-between border-t border-zinc-200/80 bg-zinc-50/70 px-5 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/40 dark:text-zinc-400">
            <span>
              Exibindo exclusivamente trocas aprovadas (clique no status para
              ver o aprovador)
            </span>
            <span className="font-medium">
              {trocasFiltradas.length}{" "}
              {trocasFiltradas.length === 1
                ? "troca aprovada"
                : "trocas aprovadas"}
            </span>
          </div>
        )}
      </motion.div>

      {/* Popover com detalhes do Aprovador ao clicar no Status */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {statusPopover && (
              <motion.div
                ref={popoverRef}
                role="dialog"
                aria-label="Detalhes do aprovador da troca"
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -4 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                style={{
                  position: "fixed",
                  top: statusPopover.top,
                  left: statusPopover.left,
                }}
                className="z-[100] w-72 rounded-xl border border-zinc-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95"
              >
                <div className="flex items-start justify-between gap-2 border-b border-zinc-100 pb-2.5 dark:border-zinc-800/80">
                  <div className="space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Detalhes da Aprovação
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Aprovado
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatusPopover(null)}
                    aria-label="Fechar detalhes"
                    className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.08] p-2.5 dark:border-emerald-500/25 dark:bg-emerald-500/[0.12]">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600/20 text-[11px] font-bold text-emerald-800 dark:text-emerald-200">
                      {getIniciais(
                        statusPopover.troca.aprovadoPorNome || "Supervisor"
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        <UserCheck className="h-3 w-3" />
                        Aprovador
                      </p>
                      <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                        {statusPopover.troca.aprovadoPorNome ||
                          "Não informado"}
                      </p>
                      {statusPopover.troca.aprovadoEm && (
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                          Em {formatDateTimeBr(statusPopover.troca.aprovadoEm)}
                        </p>
                      )}
                    </div>
                  </div>

                  {statusPopover.troca.criadoEm && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Solicitação criada em{" "}
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {formatDateTimeBr(statusPopover.troca.criadoEm)}
                      </span>
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
