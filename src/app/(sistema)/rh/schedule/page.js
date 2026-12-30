"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Home,
  Loader2,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Users,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PeriodCalendar } from "@/components/ui/period-calendar";
import { Tooltip } from "@/components/ui/tooltip";
import {
  avaliarDiaNaEscala,
  buildFeriadosMap,
  formatDateBr,
  formatHorario,
  getMatchingVinculo,
  isTurnoNoturno12x36,
  isoToLocalDateKey,
  pad2,
  parseDateParts,
  toDateKey,
} from "@/lib/escalas-utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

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

const DIAS_SEMANA_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const MAX_PERIODO_DIAS = 62;

function isStatusTrabalhado(status) {
  return (
    status === "presencial" ||
    status === "home_office" ||
    status === "trabalho_12x36_dia" ||
    status === "trabalho_12x36_noite"
  );
}

function buildDiasDoMes(year, monthIndex) {
  const totalDays = new Date(year, monthIndex + 1, 0).getDate();
  const dias = [];
  for (let day = 1; day <= totalDays; day++) {
    const dt = new Date(year, monthIndex, day, 12, 0, 0);
    const weekDay = dt.getDay();
    dias.push({
      year,
      monthIndex,
      day,
      weekDay,
      isWeekend: weekDay === 0 || weekDay === 6,
      dateKey: toDateKey(year, monthIndex, day),
      headerLabel: pad2(day),
    });
  }
  return dias;
}

function buildDiasDoPeriodo(inicioKey, fimKey) {
  const startParts = parseDateParts(inicioKey);
  const endParts = parseDateParts(fimKey);
  if (!startParts || !endParts) return [];

  const startUtc = Date.UTC(
    startParts.year,
    startParts.monthIndex,
    startParts.day
  );
  const endUtc = Date.UTC(endParts.year, endParts.monthIndex, endParts.day);
  if (endUtc < startUtc) return [];

  const totalDias = Math.round((endUtc - startUtc) / 86400000) + 1;
  const limit = Math.min(totalDias, MAX_PERIODO_DIAS);
  const cruzaMes =
    startParts.year !== endParts.year ||
    startParts.monthIndex !== endParts.monthIndex;

  const dias = [];
  for (let i = 0; i < limit; i++) {
    const dt = new Date(startUtc + i * 86400000);
    const year = dt.getUTCFullYear();
    const monthIndex = dt.getUTCMonth();
    const day = dt.getUTCDate();
    const weekDay = dt.getUTCDay();
    dias.push({
      year,
      monthIndex,
      day,
      weekDay,
      isWeekend: weekDay === 0 || weekDay === 6,
      dateKey: toDateKey(year, monthIndex, day),
      headerLabel: cruzaMes ? `${pad2(day)}/${pad2(monthIndex + 1)}` : pad2(day),
    });
  }

  return dias;
}

function resolverDiaFuncionario({
  escala,
  userUid,
  year,
  monthIndex,
  day,
  trocasDoUsuario,
  feriadosMap,
}) {
  const dateKey = toDateKey(year, monthIndex, day);

  if (!escala) {
    return {
      dateKey,
      status: "sem_escala",
      label: "Sem escala vinculada",
      horario: "",
      swapBadge: false,
    };
  }

  const vinculo = getMatchingVinculo(escala, dateKey);
  let resolved = vinculo
    ? {
        dateKey,
        ...avaliarDiaNaEscala(escala, year, monthIndex, day, feriadosMap),
        swapBadge: false,
      }
    : {
        dateKey,
        status: "fora_vinculo",
        label: "Fora do período de vínculo",
        horario: "",
        swapBadge: false,
      };

  for (const t of trocasDoUsuario) {
    const solKey = isoToLocalDateKey(t.dataFolgaSolicitante);
    const colKey = isoToLocalDateKey(t.dataFolgaColega);
    if (solKey !== dateKey && colKey !== dateKey) continue;

    if (
      t.tipo === "5x2" &&
      t.solicitanteId === userUid &&
      resolved.status !== "feriado"
    ) {
      const horario =
        resolved.horario || formatHorario(escala.entrada, escala.saida);
      if (dateKey === solKey) {
        resolved = {
          ...resolved,
          status: "presencial",
          label: "Presencial (Troca aprovada)",
          horario,
          swapBadge: true,
        };
      } else if (dateKey === colKey) {
        resolved = {
          ...resolved,
          status: "home_office",
          label: "Home Office (Troca aprovada)",
          horario,
          swapBadge: true,
        };
      }
    } else if (t.tipo === "12x36") {
      const horario =
        resolved.horario || formatHorario(escala.entrada, escala.saida);
      const noturno = isTurnoNoturno12x36(escala.entrada);
      const trabalhoStatus = noturno
        ? "trabalho_12x36_noite"
        : "trabalho_12x36_dia";
      const trabalhoLabel = noturno
        ? "Plantão Noturno (Troca aprovada)"
        : "Plantão Diurno (Troca aprovada)";

      if (t.solicitanteId === userUid) {
        if (dateKey === solKey) {
          resolved = {
            ...resolved,
            status: "folga",
            label: "Folga (Troca aprovada)",
            horario: "",
            swapBadge: true,
          };
        } else if (dateKey === colKey) {
          resolved = {
            ...resolved,
            status: trabalhoStatus,
            label: trabalhoLabel,
            horario,
            swapBadge: true,
          };
        }
      } else if (t.solicitadoId === userUid) {
        if (dateKey === colKey) {
          resolved = {
            ...resolved,
            status: "folga",
            label: "Folga (Troca aprovada)",
            horario: "",
            swapBadge: true,
          };
        } else if (dateKey === solKey) {
          resolved = {
            ...resolved,
            status: trabalhoStatus,
            label: trabalhoLabel,
            horario,
            swapBadge: true,
          };
        }
      }
    }
  }

  return resolved;
}

function renderStatusCellTile(info, dia) {
  const dataFmt = `${DIAS_SEMANA_CURTO[dia.weekDay]}, ${pad2(dia.day)}/${pad2(
    dia.monthIndex + 1
  )}/${dia.year}`;

  const tooltipContent = (
    <div className="space-y-0.5">
      <p className="font-semibold text-zinc-50">{dataFmt}</p>
      <p className="text-zinc-200">{info.label}</p>
      {info.horario ? (
        <p className="text-[10px] text-zinc-400">{info.horario}</p>
      ) : null}
    </div>
  );

  let tile = null;

  // Dias alterados por troca aprovada exibem ícone de troca (⇄) com contorno na cor do novo status
  if (info.swapBadge) {
    let swapStyle =
      "border-zinc-400/70 bg-zinc-100 text-zinc-700 shadow-xs dark:border-zinc-600/80 dark:bg-zinc-900/90 dark:text-zinc-200 dark:shadow-[0_0_10px_rgba(255,255,255,0.10)]";

    if (info.status === "trabalho_12x36_dia") {
      swapStyle =
        "border-amber-500/60 bg-amber-500/12 text-amber-600 dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-amber-400 dark:shadow-[0_0_10px_rgba(245,158,11,0.16)]";
    } else if (info.status === "trabalho_12x36_noite") {
      swapStyle =
        "border-purple-500/60 bg-purple-500/12 text-purple-600 dark:border-purple-500/50 dark:bg-purple-500/15 dark:text-purple-400 dark:shadow-[0_0_10px_rgba(168,85,247,0.18)]";
    } else if (info.status === "presencial") {
      swapStyle =
        "border-emerald-500/60 bg-emerald-500/12 text-emerald-600 dark:border-emerald-500/50 dark:bg-emerald-500/15 dark:text-emerald-400 dark:shadow-[0_0_10px_rgba(16,185,129,0.16)]";
    } else if (info.status === "home_office") {
      swapStyle =
        "border-sky-500/60 bg-sky-500/12 text-sky-600 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-400 dark:shadow-[0_0_10px_rgba(14,165,233,0.16)]";
    }

    tile = (
      <span
        className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-transform hover:scale-105 ${swapStyle}`}
      >
        <ArrowLeftRight className="h-3.5 w-3.5 stroke-[2.2]" />
      </span>
    );
  } else {
    switch (info.status) {
      case "presencial":
        tile = (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500 text-white shadow-2xs dark:bg-emerald-500/90">
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
          </span>
        );
        break;

      case "home_office":
        tile = (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-sky-500 text-white shadow-2xs dark:bg-sky-500/95">
            <Home className="h-3.5 w-3.5 stroke-[2.2]" />
          </span>
        );
        break;

      case "trabalho_12x36_dia":
        tile = (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-amber-500 text-zinc-950 shadow-2xs dark:bg-amber-500 dark:shadow-[0_0_10px_rgba(245,158,11,0.22)]">
            <Sun className="h-3.5 w-3.5 stroke-[2.2]" />
          </span>
        );
        break;

      case "trabalho_12x36_noite":
        tile = (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-purple-600 text-white shadow-2xs dark:bg-purple-500 dark:shadow-[0_0_10px_rgba(168,85,247,0.22)]">
            <Moon className="h-3.5 w-3.5 stroke-[2.2]" />
          </span>
        );
        break;

      case "feriado":
        tile = (
          <span className="inline-flex h-7 w-7 items-center justify-center">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400/80 dark:bg-rose-400/70" />
          </span>
        );
        break;

      case "folga":
      default:
        tile = (
          <span className="inline-flex h-7 w-7 items-center justify-center">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          </span>
        );
        break;
    }
  }

  return (
    <Tooltip content={tooltipContent} delay={80} className="inline-flex">
      {tile}
    </Tooltip>
  );
}

async function fetchRhSchedule(apiFetch) {
  const res = await apiFetch("/api/rh/schedule", { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data?.error || "Não foi possível carregar as escalas dos funcionários."
    );
  }
  return data;
}

async function fetchFeriadosAno(apiFetch, ano) {
  const res = await apiFetch(`/api/localizacao/feriados?ano=${ano}&uf=sp`, {
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      data?.error || "Não foi possível carregar os feriados do ano."
    );
  }
  return Array.isArray(data?.feriados) ? data.feriados : [];
}

export default function RhSchedulePage() {
  const { apiFetch } = useApiAuth();
  const hoje = useMemo(() => new Date(), []);
  const hojeKey = useMemo(
    () => toDateKey(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()),
    [hoje]
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [funcionarios, setFuncionarios] = useState([]);
  const [diretorias, setDiretorias] = useState([]);
  const [trocasAprovadas, setTrocasAprovadas] = useState([]);

  // Filtros da barra superior
  const [searchQuery, setSearchQuery] = useState("");
  const [filtroDiretoria, setFiltroDiretoria] = useState("todas");
  const [currentYear, setCurrentYear] = useState(() => hoje.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(() => hoje.getMonth());

  // Filtro de período customizado
  const [periodoPopoverOpen, setPeriodoPopoverOpen] = useState(false);
  const [periodoAtivo, setPeriodoAtivo] = useState(null); // { inicio: "YYYY-MM-DD", fim: "YYYY-MM-DD" } | null
  const [draftInicio, setDraftInicio] = useState("");
  const [draftFim, setDraftFim] = useState("");
  const periodoRef = useRef(null);

  // Cache de feriados por ano (SP)
  const [feriadosPorAno, setFeriadosPorAno] = useState({});
  const feriadosFetchedYearsRef = useRef(new Set());

  const aplicarDados = useCallback((data) => {
    setFuncionarios(Array.isArray(data.funcionarios) ? data.funcionarios : []);
    setDiretorias(Array.isArray(data.diretorias) ? data.diretorias : []);
    setTrocasAprovadas(
      Array.isArray(data.trocasAprovadas) ? data.trocasAprovadas : []
    );
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchRhSchedule(apiFetch);
      aplicarDados(data);
    } catch (err) {
      toast.error(err?.message || "Erro ao atualizar as escalas.");
    } finally {
      setRefreshing(false);
    }
  }, [aplicarDados, apiFetch]);

  useEffect(() => {
    let cancelado = false;
    fetchRhSchedule(apiFetch)
      .then((data) => {
        if (!cancelado) aplicarDados(data);
      })
      .catch((err) => {
        if (!cancelado) {
          toast.error(err?.message || "Erro ao consultar escalas do RH.");
        }
      })
      .finally(() => {
        if (!cancelado) setLoading(false);
      });

    return () => {
      cancelado = true;
    };
  }, [aplicarDados, apiFetch]);

  // Dias exibidos nas colunas (mês completo ou período customizado)
  const diasExibidos = useMemo(() => {
    if (periodoAtivo?.inicio && periodoAtivo?.fim) {
      return buildDiasDoPeriodo(periodoAtivo.inicio, periodoAtivo.fim);
    }
    return buildDiasDoMes(currentYear, currentMonth);
  }, [periodoAtivo, currentYear, currentMonth]);

  // Anos necessários para buscar feriados de SP
  const anosVisiveis = useMemo(() => {
    const set = new Set([currentYear]);
    for (const d of diasExibidos) {
      set.add(d.year);
    }
    return Array.from(set);
  }, [currentYear, diasExibidos]);

  useEffect(() => {
    const fetched = feriadosFetchedYearsRef.current;
    const pendentes = anosVisiveis.filter(
      (ano) => Number.isInteger(ano) && !fetched.has(ano)
    );
    if (pendentes.length === 0) return;

    let cancelado = false;
    const inFlight = new Set(pendentes);

    for (const ano of pendentes) {
      fetched.add(ano);
      fetchFeriadosAno(apiFetch, ano)
        .then((lista) => {
          inFlight.delete(ano);
          if (!cancelado) {
            setFeriadosPorAno((prev) => ({ ...prev, [ano]: lista }));
          }
        })
        .catch(() => {
          inFlight.delete(ano);
          fetched.delete(ano);
        });
    }

    return () => {
      cancelado = true;
      for (const ano of inFlight) {
        fetched.delete(ano);
      }
    };
  }, [apiFetch, anosVisiveis]);

  useEffect(() => {
    if (!periodoPopoverOpen) return;

    function handlePointerDown(e) {
      if (periodoRef.current && !periodoRef.current.contains(e.target)) {
        setPeriodoPopoverOpen(false);
      }
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") setPeriodoPopoverOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [periodoPopoverOpen]);

  const feriadosMap = useMemo(
    () => buildFeriadosMap(Object.values(feriadosPorAno).flat()),
    [feriadosPorAno]
  );

  // Indexa trocas aprovadas por UID para cálculo O(1) por linha
  const trocasPorUidMap = useMemo(() => {
    const map = new Map();
    for (const t of trocasAprovadas) {
      if (t.solicitanteId) {
        if (!map.has(t.solicitanteId)) map.set(t.solicitanteId, []);
        map.get(t.solicitanteId).push(t);
      }
      if (t.solicitadoId && t.solicitadoId !== t.solicitanteId) {
        if (!map.has(t.solicitadoId)) map.set(t.solicitadoId, []);
        map.get(t.solicitadoId).push(t);
      }
    }
    return map;
  }, [trocasAprovadas]);

  const navegarMes = (delta) => {
    setPeriodoAtivo(null);
    const next = new Date(currentYear, currentMonth + delta, 1);
    setCurrentYear(next.getFullYear());
    setCurrentMonth(next.getMonth());
  };

  const abrirPopoverPeriodo = () => {
    if (periodoPopoverOpen) {
      setPeriodoPopoverOpen(false);
      return;
    }
    const lastDay = new Date(currentYear, currentMonth + 1, 0).getDate();
    setDraftInicio(
      periodoAtivo?.inicio || toDateKey(currentYear, currentMonth, 1)
    );
    setDraftFim(
      periodoAtivo?.fim || toDateKey(currentYear, currentMonth, lastDay)
    );
    setPeriodoPopoverOpen(true);
  };

  const aplicarPeriodoCustomizado = (range) => {
    const inicio = range?.inicio || draftInicio;
    const fim = range?.fim || draftFim;
    if (!parseDateParts(inicio) || !parseDateParts(fim)) {
      toast.warning("Informe datas inicial e final válidas.");
      return;
    }
    if (fim < inicio) {
      toast.warning("A data final deve ser igual ou posterior à data inicial.");
      return;
    }
    const dias = buildDiasDoPeriodo(inicio, fim);
    if (dias.length === 0) return;

    const startParts = parseDateParts(inicio);
    const endParts = parseDateParts(fim);
    const totalDias =
      Math.round(
        (Date.UTC(endParts.year, endParts.monthIndex, endParts.day) -
          Date.UTC(startParts.year, startParts.monthIndex, startParts.day)) /
          86400000
      ) + 1;

    if (totalDias > MAX_PERIODO_DIAS) {
      toast.warning(`Selecione um período de no máximo ${MAX_PERIODO_DIAS} dias.`);
      return;
    }

    setPeriodoAtivo({ inicio, fim });
    setCurrentYear(startParts.year);
    setCurrentMonth(startParts.monthIndex);
    setPeriodoPopoverOpen(false);
  };

  const funcionariosFiltrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();

    return funcionarios.filter((f) => {
      if (filtroDiretoria !== "todas" && f.diretoriaId !== filtroDiretoria) {
        return false;
      }

      if (!termo) return true;

      return (
        f.nome?.toLowerCase().includes(termo) ||
        f.cargo?.toLowerCase().includes(termo) ||
        f.diretoria?.toLowerCase().includes(termo) ||
        f.escala?.nome?.toLowerCase().includes(termo) ||
        f.escala?.tipo?.toLowerCase().includes(termo)
      );
    });
  }, [funcionarios, searchQuery, filtroDiretoria]);

  const linhasGrade = useMemo(() => {
    return funcionariosFiltrados.map((f) => {
      const trocasDoUsuario = trocasPorUidMap.get(f.uid) || [];
      let totalTrabalhado = 0;

      const celulas = diasExibidos.map((dia) => {
        const info = resolverDiaFuncionario({
          escala: f.escala,
          userUid: f.uid,
          year: dia.year,
          monthIndex: dia.monthIndex,
          day: dia.day,
          trocasDoUsuario,
          feriadosMap,
        });
        if (isStatusTrabalhado(info.status)) {
          totalTrabalhado++;
        }
        return { dia, info };
      });

      return {
        funcionario: f,
        totalTrabalhado,
        celulas,
      };
    });
  }, [funcionariosFiltrados, trocasPorUidMap, diasExibidos, feriadosMap]);

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 space-y-4">
      {/* Barra superior única: Título + Busca + Diretoria + Mês + Período */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col gap-3 rounded-2xl border border-zinc-200/90 bg-white px-4 py-3.5 shadow-sm dark:border-zinc-800/90 dark:bg-zinc-950/95 xl:flex-row xl:items-center xl:justify-between"
      >
        <div
          data-tour="rh-schedule-header"
          className="flex items-center gap-2.5"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CalendarDays className="h-4 w-4" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Escalas e Operação
          </h1>
        </div>

        <div
          data-tour="rh-schedule-filtros"
          className="flex flex-wrap items-center gap-2.5"
        >
          {/* Buscar funcionário */}
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <Input
              type="search"
              placeholder="Buscar funcionário..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 rounded-lg border-zinc-200 bg-zinc-50/70 pl-8 text-xs dark:border-zinc-800 dark:bg-zinc-900/70"
            />
          </div>

          {/* Filtro Diretoria */}
          <select
            aria-label="Filtrar por diretoria"
            value={filtroDiretoria}
            onChange={(e) => setFiltroDiretoria(e.target.value)}
            className="h-9 min-w-[175px] rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 text-xs font-medium text-zinc-800 outline-none transition-colors focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200 dark:focus:border-zinc-600"
          >
            <option value="todas">Todas as Diretorias</option>
            {diretorias.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>

          <div className="hidden h-5 w-px bg-zinc-200 dark:bg-zinc-800 sm:block" />

          {/* Seletor de Mês (< Dezembro De 2026 >) */}
          <div className="inline-flex h-9 shrink-0 flex-nowrap items-center rounded-lg border border-zinc-200 bg-zinc-50/70 px-1 dark:border-zinc-800 dark:bg-zinc-900/70">
            <button
              type="button"
              onClick={() => navegarMes(-1)}
              aria-label="Mês anterior"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[132px] px-2 text-center text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
              {MESES_PT[currentMonth]} de {currentYear}
            </span>
            <button
              type="button"
              onClick={() => navegarMes(1)}
              aria-label="Próximo mês"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Botão Filtrar por período */}
          <div ref={periodoRef} className="relative">
            <div className="inline-flex items-center">
              <button
                type="button"
                onClick={abrirPopoverPeriodo}
                className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  periodoAtivo
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                {periodoAtivo
                  ? `${formatDateBr(periodoAtivo.inicio).slice(0, 5)} – ${formatDateBr(
                      periodoAtivo.fim
                    ).slice(0, 5)}`
                  : "Filtrar por período"}
              </button>

              {periodoAtivo && (
                <button
                  type="button"
                  onClick={() => setPeriodoAtivo(null)}
                  aria-label="Limpar período"
                  className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <AnimatePresence>
              {periodoPopoverOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 top-11 z-40"
                >
                  <PeriodCalendar
                    initialYear={currentYear}
                    initialMonth={currentMonth}
                    inicio={draftInicio}
                    fim={draftFim}
                    maxDays={MAX_PERIODO_DIAS}
                    hasActivePeriod={Boolean(periodoAtivo)}
                    onSelectRange={({ inicio, fim }) => {
                      setDraftInicio(inicio);
                      setDraftFim(fim);
                    }}
                    onApply={aplicarPeriodoCustomizado}
                    onClear={() => {
                      setPeriodoAtivo(null);
                      setPeriodoPopoverOpen(false);
                    }}
                    onClose={() => setPeriodoPopoverOpen(false)}
                    onExceedMaxDays={(limit) =>
                      toast.warning(
                        `Selecione um período de no máximo ${limit} dias.`
                      )
                    }
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Botão atualizar compacto */}
          <Tooltip content="Atualizar dados" className="inline-flex">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              aria-label="Atualizar escalas"
              className="h-9 w-9 p-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
            </Button>
          </Tooltip>
        </div>
      </motion.div>

      {/* Matriz de Escalas (Funcionários × Dias do Mês) */}
      <motion.div
        data-tour="rh-schedule-grade"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.04 }}
        className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-sm dark:border-zinc-800/90 dark:bg-zinc-950"
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-zinc-500 dark:text-zinc-400">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-xs">
              Carregando matriz de escalas dos funcionários...
            </span>
          </div>
        ) : linhasGrade.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Users className="mb-2 h-8 w-8 text-zinc-400" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Nenhum funcionário encontrado
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Tente ajustar a busca ou o filtro de diretoria.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-200/90 bg-zinc-50/90 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800/90 dark:bg-zinc-900/60 dark:text-zinc-400">
                  <th className="sticky left-0 z-20 min-w-[205px] border-r border-zinc-200/80 bg-zinc-50 px-4 py-3 dark:border-zinc-800/80 dark:bg-zinc-900">
                    Funcionário
                  </th>
                  <th className="sticky left-[205px] z-20 w-[68px] min-w-[68px] border-r border-zinc-200/80 bg-zinc-50 px-2 py-3 text-center dark:border-zinc-800/80 dark:bg-zinc-900">
                    Total
                  </th>
                  {diasExibidos.map((dia) => {
                    const feriado = feriadosMap.get(dia.dateKey);
                    const isToday = dia.dateKey === hojeKey;

                    return (
                      <th
                        key={dia.dateKey}
                        className={`min-w-[38px] px-1 py-3 text-center font-semibold tabular-nums ${
                          dia.isWeekend
                            ? "text-amber-600 dark:text-amber-400"
                            : feriado
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-zinc-500 dark:text-zinc-400"
                        }`}
                      >
                        <Tooltip
                          delay={80}
                          className="inline-flex"
                          content={
                            feriado ? (
                              <div className="space-y-0.5 text-left">
                                <p className="font-semibold">
                                  {DIAS_SEMANA_CURTO[dia.weekDay]},{" "}
                                  {pad2(dia.day)}/{pad2(dia.monthIndex + 1)}
                                </p>
                                <p className="text-rose-300">
                                  Feriado: {feriado.name}
                                </p>
                              </div>
                            ) : (
                              `${DIAS_SEMANA_CURTO[dia.weekDay]}, ${pad2(
                                dia.day
                              )}/${pad2(dia.monthIndex + 1)}`
                            )
                          }
                        >
                          <span
                            className={`inline-flex items-center justify-center rounded px-1 py-0.5 ${
                              isToday
                                ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                                : ""
                            }`}
                          >
                            {dia.headerLabel}
                          </span>
                        </Tooltip>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {linhasGrade.map(({ funcionario: f, totalTrabalhado, celulas }) => (
                  <tr
                    key={f.uid}
                    className="group transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40"
                  >
                    {/* Coluna Funcionário (fixa à esquerda) */}
                    <td className="sticky left-0 z-10 min-w-[205px] max-w-[230px] border-r border-zinc-200/80 bg-white px-4 py-3 transition-colors group-hover:bg-zinc-50 dark:border-zinc-800/80 dark:bg-zinc-950 dark:group-hover:bg-zinc-900/90">
                      <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {f.nome}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {f.diretoria} • {f.escala ? f.escala.tipo : "Sem escala"}
                      </p>
                    </td>

                    {/* Coluna Total trabalhado (fixa ao lado do funcionário) */}
                    <td className="sticky left-[205px] z-10 w-[68px] min-w-[68px] border-r border-zinc-200/80 bg-white px-2 py-3 text-center transition-colors group-hover:bg-zinc-50 dark:border-zinc-800/80 dark:bg-zinc-950 dark:group-hover:bg-zinc-900/90">
                      <Tooltip
                        delay={80}
                        className="inline-flex"
                        content={`${totalTrabalhado} ${
                          totalTrabalhado === 1
                            ? "dia trabalhado"
                            : "dias trabalhados"
                        } no período`}
                      >
                        <span
                          className={`inline-flex min-w-[34px] items-center justify-center rounded-md border px-2 py-1 text-xs font-bold tabular-nums ${
                            totalTrabalhado > 0
                              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400"
                              : "border-zinc-200 bg-zinc-100 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500"
                          }`}
                        >
                          {totalTrabalhado}
                        </span>
                      </Tooltip>
                    </td>

                    {/* Células de cada dia */}
                    {celulas.map(({ dia, info }) => (
                      <td
                        key={dia.dateKey}
                        className={`px-1 py-2.5 text-center align-middle ${
                          dia.isWeekend
                            ? "bg-zinc-50/40 dark:bg-zinc-900/20"
                            : ""
                        }`}
                      >
                        {renderStatusCellTile(info, dia)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Rodapé com legenda compacta */}
        <div
          data-tour="rh-schedule-legenda"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 bg-zinc-50/70 px-4 py-2.5 text-[11px] text-zinc-600 dark:border-zinc-800/80 dark:bg-zinc-900/40 dark:text-zinc-400"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-500 text-white">
                <Check className="h-2.5 w-2.5 stroke-[2.5]" />
              </span>
              Presencial (5x2)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-sky-500 text-white">
                <Home className="h-2.5 w-2.5" />
              </span>
              Home Office (5x2)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-amber-500 text-zinc-950">
                <Sun className="h-2.5 w-2.5" />
              </span>
              Plantão Diurno (12x36)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-purple-600 text-white">
                <Moon className="h-2.5 w-2.5" />
              </span>
              Plantão Noturno (12x36)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-zinc-400/70 bg-zinc-100 text-zinc-700 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-200">
                <ArrowLeftRight className="h-2.5 w-2.5" />
              </span>
              Troca (folga)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <ArrowLeftRight className="h-2.5 w-2.5" />
              </span>
              Troca (trabalhado)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600" />
              Folga
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
              Feriado (5x2)
            </span>
          </div>

          <span className="font-medium text-zinc-500 dark:text-zinc-400">
            {linhasGrade.length}{" "}
            {linhasGrade.length === 1 ? "funcionário" : "funcionários"}
          </span>
        </div>
      </motion.div>
    </div>
  );
}
