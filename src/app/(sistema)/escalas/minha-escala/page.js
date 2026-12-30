"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Building2,
  Home,
  Clock,
  CalendarOff,
  RefreshCw,
  Info,
  CalendarCheck2,
  Sun,
  Moon,
  ArrowLeftRight,
  CheckCircle2,
  XCircle,
  Users,
  Send,
  Loader2,
  Banknote,
  Flag,
  Eye,
  EyeOff,
  ArrowRight,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import {
  STATUS_TROCA_LABELS,
  avaliarDiaNaEscala,
  buildFeriadosMap,
  calcularPrevisaoPagamento,
  formatDateBr,
  formatHorario,
  getMatchingVinculo,
  getTrocaStatusBadgeClass,
  isDataAnterior,
  isMesmaSemana,
  isMesmoMes,
  isTurnoNoturno12x36,
  isoToLocalDateKey,
  pad2,
  parseDateParts,
  toDateKey,
} from "@/lib/escalas-utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const DIAS_SEMANA_CABECALHO = [
  { key: "dom", label: "Dom", full: "Domingo" },
  { key: "seg", label: "Seg", full: "Segunda-feira" },
  { key: "ter", label: "Ter", full: "Terça-feira" },
  { key: "qua", label: "Qua", full: "Quarta-feira" },
  { key: "qui", label: "Qui", full: "Quinta-feira" },
  { key: "sex", label: "Sex", full: "Sexta-feira" },
  { key: "sab", label: "Sáb", full: "Sábado" },
];

const DIAS_SEMANA_LABEL = {
  seg: "Segunda",
  ter: "Terça",
  qua: "Quarta",
  qui: "Quinta",
  sex: "Sexta",
  sab: "Sábado",
  dom: "Domingo",
};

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

function getStatusStyles(status) {
  switch (status) {
    case "presencial":
      return {
        cell: "border-emerald-500/30 bg-emerald-500/[0.06] hover:bg-emerald-500/[0.11] dark:border-emerald-500/25 dark:bg-emerald-500/[0.08] dark:hover:bg-emerald-500/[0.14]",
        badge:
          "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
        dot: "bg-emerald-500",
        Icon: Building2,
      };
    case "home_office":
      return {
        cell: "border-sky-500/30 bg-sky-500/[0.06] hover:bg-sky-500/[0.11] dark:border-sky-500/25 dark:bg-sky-500/[0.08] dark:hover:bg-sky-500/[0.14]",
        badge:
          "bg-sky-500/15 text-sky-700 border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30",
        dot: "bg-sky-500",
        Icon: Home,
      };
    case "trabalho_12x36_dia":
      return {
        cell: "border-yellow-500/35 bg-yellow-500/[0.08] hover:bg-yellow-500/[0.14] dark:border-yellow-500/30 dark:bg-yellow-500/[0.09] dark:hover:bg-yellow-500/[0.15]",
        badge:
          "bg-yellow-500/15 text-yellow-800 border-yellow-500/35 dark:bg-yellow-500/20 dark:text-yellow-300 dark:border-yellow-500/35",
        dot: "bg-yellow-500",
        Icon: Sun,
      };
    case "trabalho_12x36_noite":
      return {
        cell: "border-purple-500/35 bg-purple-500/[0.08] hover:bg-purple-500/[0.14] dark:border-purple-500/30 dark:bg-purple-500/[0.10] dark:hover:bg-purple-500/[0.16]",
        badge:
          "bg-purple-500/15 text-purple-800 border-purple-500/35 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/35",
        dot: "bg-purple-500",
        Icon: Moon,
      };
    case "feriado":
      return {
        cell: "border-rose-500/35 bg-rose-500/[0.06] hover:bg-rose-500/[0.12] dark:border-rose-500/30 dark:bg-rose-500/[0.09] dark:hover:bg-rose-500/[0.15]",
        badge:
          "bg-rose-500/15 text-rose-700 border-rose-500/35 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/35",
        dot: "bg-rose-500",
        Icon: Flag,
      };
    case "folga":
      return {
        cell: "border-zinc-200/80 bg-zinc-50/70 hover:bg-zinc-100/80 dark:border-zinc-800/80 dark:bg-zinc-900/40 dark:hover:bg-zinc-900/80",
        badge:
          "bg-zinc-200/70 text-zinc-700 border-zinc-300/70 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
        dot: "bg-zinc-400 dark:bg-zinc-500",
        Icon: CalendarOff,
      };
    default:
      return {
        cell: "border-dashed border-zinc-200 bg-transparent hover:bg-zinc-50 dark:border-zinc-800/70 dark:hover:bg-zinc-900/30",
        badge:
          "bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-500 dark:border-zinc-800",
        dot: "bg-zinc-300 dark:bg-zinc-700",
        Icon: Info,
      };
  }
}

function resolverDiaCalendario(
  escalaAtual,
  year,
  monthIndex,
  day,
  trocas,
  userUid,
  feriadosMap
) {
  const dateKey = toDateKey(year, monthIndex, day);

  let baseInfo = null;

  if (!escalaAtual) {
    baseInfo = {
      dateKey,
      status: "sem_escala",
      label: "Sem escala",
      shortLabel: "—",
      horario: "",
      escala: null,
      vinculo: null,
    };
  } else {
    const vinculo = getMatchingVinculo(escalaAtual, dateKey);
    baseInfo = vinculo
      ? {
          dateKey,
          ...avaliarDiaNaEscala(escalaAtual, year, monthIndex, day, feriadosMap),
          vinculo,
        }
      : {
          dateKey,
          status: "fora_vinculo",
          label: "Fora do período de vínculo",
          shortLabel: "Sem vínculo",
          horario: "",
          escala: escalaAtual,
          vinculo: null,
        };
  }

  // Verifica trocas aprovadas ou em andamento que afetam este dia
  if (!userUid || !Array.isArray(trocas) || trocas.length === 0) {
    return baseInfo;
  }

  let resolved = { ...baseInfo, swapBadge: "", pendingTroca: null };

  for (const t of trocas) {
    if (t.status === "cancelado") continue;
    const solKey = isoToLocalDateKey(t.dataFolgaSolicitante);
    const colKey = isoToLocalDateKey(t.dataFolgaColega);

    const afetaDia = solKey === dateKey || colKey === dateKey;
    if (!afetaDia) continue;

    if (t.status !== "aprovado") {
      if (!resolved.pendingTroca) {
        resolved.pendingTroca = t;
      }
      continue;
    }

    // Troca aprovada reflete no status do dia (na 5x2 respeita feriado)
    if (
      t.tipo === "5x2" &&
      t.solicitanteId === userUid &&
      resolved.status !== "feriado"
    ) {
      const horario =
        resolved.horario ||
        formatHorario(resolved.escala?.entrada, resolved.escala?.saida);
      if (dateKey === solKey) {
        resolved = {
          ...resolved,
          status: "presencial",
          label: "Presencial (Troca aprovada)",
          shortLabel: "Presencial",
          horario,
          swapBadge: "Troca",
        };
      } else if (dateKey === colKey) {
        resolved = {
          ...resolved,
          status: "home_office",
          label: "Home Office (Troca aprovada)",
          shortLabel: "Home Office",
          horario,
          swapBadge: "Troca",
        };
      }
    } else if (t.tipo === "12x36") {
      const horario =
        resolved.horario ||
        t.escalaHorario ||
        formatHorario(resolved.escala?.entrada, resolved.escala?.saida);
      const noturno = isTurnoNoturno12x36(resolved.escala?.entrada);
      const trabalhoStatus = noturno
        ? "trabalho_12x36_noite"
        : "trabalho_12x36_dia";
      const trabalhoShort = noturno ? "Noturno" : "Diurno";
      const trabalhoLabel = noturno
        ? "Plantão Noturno (Troca)"
        : "Plantão Diurno (Troca)";

      if (t.solicitanteId === userUid) {
        if (dateKey === solKey) {
          resolved = {
            ...resolved,
            status: "folga",
            label: "Folga (Troca aprovada)",
            shortLabel: "Folga",
            horario: "",
            swapBadge: "Troca",
          };
        } else if (dateKey === colKey) {
          resolved = {
            ...resolved,
            status: trabalhoStatus,
            label: trabalhoLabel,
            shortLabel: trabalhoShort,
            horario,
            swapBadge: "Troca",
          };
        }
      } else if (t.solicitadoId === userUid) {
        if (dateKey === colKey) {
          resolved = {
            ...resolved,
            status: "folga",
            label: "Folga (Troca aprovada)",
            shortLabel: "Folga",
            horario: "",
            swapBadge: "Troca",
          };
        } else if (dateKey === solKey) {
          resolved = {
            ...resolved,
            status: trabalhoStatus,
            label: trabalhoLabel,
            shortLabel: trabalhoShort,
            horario,
            swapBadge: "Troca",
          };
        }
      }
    }
  }

  return resolved;
}

function isStatusTrabalho12x36(status) {
  return status === "trabalho_12x36_dia" || status === "trabalho_12x36_noite";
}

function getAcaoTrocaDoDia(info, hojeKey) {
  if (!info?.escala || !info?.dateKey) return null;

  // Não permite trocas em datas anteriores à data atual
  if (isDataAnterior(info.dateKey, hojeKey)) {
    return null;
  }

  if (info.escala.tipo === "12x36") {
    // Na 12x36, trocas só podem ser feitas dentro do mês atual (sem meses posteriores)
    if (!isMesmoMes(info.dateKey, hojeKey)) {
      return null;
    }

    if (isStatusTrabalho12x36(info.status)) {
      return {
        modo: "trabalho_12x36",
        titulo: "Solicitar troca",
        subtitulo: "Solicitar folga neste plantão (12x36)",
      };
    }
    return null;
  }

  if (info.escala.tipo === "5x2") {
    const temDiasHomeOffice =
      Array.isArray(info.escala.diasHomeOffice) &&
      info.escala.diasHomeOffice.length > 0;

    if (info.status === "presencial" && temDiasHomeOffice) {
      return {
        modo: "presencial_5x2",
        titulo: "Solicitar troca",
        subtitulo: "Fazer Home Office neste dia",
      };
    }

    if (info.status === "home_office") {
      return {
        modo: "home_office_5x2",
        titulo: "Solicitar troca",
        subtitulo: "Trocar este dia de Home Office",
      };
    }
  }

  return null;
}

function avaliarCelulaNoModoTroca(cell, modoTroca, hojeKey) {
  if (!modoTroca || !cell?.info) {
    return {
      ativo: false,
      selectable: true,
      dimmed: false,
      role: null,
    };
  }

  const { info, dateKey } = cell;
  const dataPassada = isDataAnterior(dateKey, hojeKey);

  if (modoTroca.kind === "nova_5x2") {
    const mesmaEscala = info.escala?.id === modoTroca.escalaId;
    const isOrigem = modoTroca.dataOrigem === dateKey;
    const isDestino = modoTroca.dataDestino === dateKey;

    if (modoTroca.anchor === "destino") {
      const selectable =
        !dataPassada &&
        mesmaEscala &&
        info.status === "home_office" &&
        dateKey !== modoTroca.dataDestino &&
        isMesmaSemana(dateKey, modoTroca.dataDestino);
      return {
        ativo: true,
        selectable,
        dimmed: !isDestino && !isOrigem && !selectable,
        role: isDestino
          ? "destino_5x2"
          : isOrigem
          ? "origem_5x2"
          : selectable
          ? "candidato_5x2"
          : null,
      };
    }

    const selectable =
      !dataPassada &&
      mesmaEscala &&
      info.status === "presencial" &&
      dateKey !== modoTroca.dataOrigem &&
      isMesmaSemana(dateKey, modoTroca.dataOrigem);
    return {
      ativo: true,
      selectable,
      dimmed: !isOrigem && !isDestino && !selectable,
      role: isOrigem
        ? "origem_5x2"
        : isDestino
        ? "destino_5x2"
        : selectable
        ? "candidato_5x2"
        : null,
    };
  }

  if (modoTroca.kind === "nova_12x36") {
    const mesmaEscala = info.escala?.id === modoTroca.escalaId;
    const isOrigem = modoTroca.dataOrigem === dateKey;
    const selectable =
      !dataPassada &&
      mesmaEscala &&
      isStatusTrabalho12x36(info.status) &&
      isMesmoMes(dateKey, hojeKey);
    return {
      ativo: true,
      selectable,
      dimmed: !isOrigem && !selectable,
      role: isOrigem ? "origem_12x36" : selectable ? "candidato_12x36" : null,
    };
  }

  if (modoTroca.kind === "responder_12x36") {
    const isSolicitante = modoTroca.dataSolicitante === dateKey;
    const isColega = modoTroca.dataColega === dateKey;
    const selectable =
      !dataPassada &&
      info.escala?.tipo === "12x36" &&
      isStatusTrabalho12x36(info.status) &&
      isMesmoMes(dateKey, hojeKey) &&
      (!modoTroca.dataSolicitante ||
        isMesmoMes(dateKey, modoTroca.dataSolicitante)) &&
      dateKey !== modoTroca.dataSolicitante;
    return {
      ativo: true,
      selectable,
      dimmed: !isSolicitante && !isColega && !selectable,
      role: isSolicitante
        ? "solicitante_12x36"
        : isColega
        ? "colega_12x36"
        : selectable
        ? "candidato_responder"
        : null,
    };
  }

  return { ativo: false, selectable: true, dimmed: false, role: null };
}

function aplicarPreviewNoDia(info, dateKey, modoTroca) {
  if (!info || !modoTroca) return info;

  if (
    modoTroca.kind === "nova_5x2" &&
    modoTroca.dataOrigem &&
    modoTroca.dataDestino
  ) {
    const horario =
      info.horario || formatHorario(info.escala?.entrada, info.escala?.saida);
    if (dateKey === modoTroca.dataOrigem) {
      return {
        ...info,
        status: "presencial",
        label: "Presencial (Prévia da troca)",
        shortLabel: "Presencial",
        horario,
        previewAnterior: info.shortLabel,
        isPreviewChanged: true,
      };
    }
    if (dateKey === modoTroca.dataDestino) {
      return {
        ...info,
        status: "home_office",
        label: "Home Office (Prévia da troca)",
        shortLabel: "Home Office",
        horario,
        previewAnterior: info.shortLabel,
        isPreviewChanged: true,
      };
    }
  }

  if (modoTroca.kind === "nova_12x36" && modoTroca.dataOrigem) {
    if (dateKey === modoTroca.dataOrigem) {
      return {
        ...info,
        status: "folga",
        label: "Folga (Prévia da troca)",
        shortLabel: "Folga",
        horario: "",
        previewAnterior: info.shortLabel,
        isPreviewChanged: true,
      };
    }
  }

  if (modoTroca.kind === "responder_12x36" && modoTroca.dataColega) {
    if (dateKey === modoTroca.dataColega) {
      return {
        ...info,
        status: "folga",
        label: "Folga (Prévia da troca)",
        shortLabel: "Folga",
        horario: "",
        previewAnterior: info.shortLabel,
        isPreviewChanged: true,
      };
    }
    if (dateKey === modoTroca.dataSolicitante) {
      const horario =
        info.horario ||
        modoTroca.troca?.escalaHorario ||
        formatHorario(info.escala?.entrada, info.escala?.saida);
      const noturno = isTurnoNoturno12x36(info.escala?.entrada);
      return {
        ...info,
        status: noturno ? "trabalho_12x36_noite" : "trabalho_12x36_dia",
        label: noturno
          ? "Plantão Noturno (Prévia da troca)"
          : "Plantão Diurno (Prévia da troca)",
        shortLabel: noturno ? "Noturno" : "Diurno",
        horario,
        previewAnterior: info.shortLabel,
        isPreviewChanged: true,
      };
    }
  }

  return info;
}

async function fetchMinhaEscala(apiFetch) {
  const res = await apiFetch("/api/escalas/minha-escala", {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "Não foi possível carregar sua escala.");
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

export default function MinhaEscalaPage() {
  const { apiFetch } = useApiAuth();
  const hoje = useMemo(() => new Date(), []);
  const hojeKey = useMemo(
    () => toDateKey(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()),
    [hoje]
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [usuario, setUsuario] = useState(null);
  const [escalas, setEscalas] = useState([]);
  const [colegasTrocaCom, setColegasTrocaCom] = useState([]);
  const [trocas, setTrocas] = useState([]);
  const [podeSolicitarTrocas, setPodeSolicitarTrocas] = useState(false);

  const [currentYear, setCurrentYear] = useState(() => hoje.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(() => hoje.getMonth());
  const [selectedDayKey, setSelectedDayKey] = useState(() => hojeKey);

  // Cache de feriados por ano (SP)
  const [feriadosPorAno, setFeriadosPorAno] = useState({});
  const feriadosFetchedYearsRef = useRef(new Set());

  // Menu de contexto (botão direito) no calendário
  const [contextMenuDia, setContextMenuDia] = useState(null);
  const contextMenuRef = useRef(null);
  const calendarioCardRef = useRef(null);

  // Modo de troca integrado ao próprio calendário
  const [modoTroca, setModoTroca] = useState(null);
  const [previewTrocaAtivo, setPreviewTrocaAtivo] = useState(false);
  const [submittingTroca, setSubmittingTroca] = useState(false);
  const [processingTrocaId, setProcessingTrocaId] = useState(null);

  const aplicarDados = useCallback((data) => {
    setUsuario(data.usuario || null);
    const list = Array.isArray(data.escalas) ? data.escalas : [];
    setEscalas(list);
    setColegasTrocaCom(
      Array.isArray(data.colegasTrocaCom) ? data.colegasTrocaCom : []
    );
    setTrocas(Array.isArray(data.trocas) ? data.trocas : []);
    setPodeSolicitarTrocas(Boolean(data.podeSolicitarTrocas));
  }, []);

  const carregarMinhaEscala = useCallback(async () => {
    setRefreshing(true);
    try {
      const [escalaResult, feriadosResult] = await Promise.allSettled([
        fetchMinhaEscala(apiFetch),
        fetchFeriadosAno(apiFetch, currentYear),
      ]);
      if (feriadosResult.status === "fulfilled") {
        feriadosFetchedYearsRef.current.add(currentYear);
        setFeriadosPorAno((prev) => ({
          ...prev,
          [currentYear]: feriadosResult.value,
        }));
      }
      if (escalaResult.status === "fulfilled") {
        aplicarDados(escalaResult.value);
      } else {
        throw escalaResult.reason;
      }
    } catch (err) {
      toast.error(err?.message || "Erro de comunicação ao buscar sua escala.");
    } finally {
      setRefreshing(false);
    }
  }, [aplicarDados, apiFetch, currentYear]);

  useEffect(() => {
    const fetchedYears = feriadosFetchedYearsRef.current;
    if (!Number.isInteger(currentYear) || fetchedYears.has(currentYear)) return;

    let cancelado = false;
    let pendente = true;

    fetchedYears.add(currentYear);
    fetchFeriadosAno(apiFetch, currentYear)
      .then((lista) => {
        pendente = false;
        if (!cancelado) {
          setFeriadosPorAno((prev) => ({ ...prev, [currentYear]: lista }));
        }
      })
      .catch((err) => {
        pendente = false;
        fetchedYears.delete(currentYear);
        if (!cancelado) {
          toast.error(
            err?.message || `Erro ao buscar os feriados do ano ${currentYear}.`
          );
        }
      });

    return () => {
      cancelado = true;
      if (pendente) {
        fetchedYears.delete(currentYear);
      }
    };
  }, [apiFetch, currentYear]);

  useEffect(() => {
    let cancelado = false;
    fetchMinhaEscala(apiFetch)
      .then((data) => {
        if (!cancelado) aplicarDados(data);
      })
      .catch((err) => {
        if (!cancelado) {
          toast.error(
            err?.message || "Erro de comunicação ao buscar sua escala."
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

  const escalaPrincipal = useMemo(
    () => escalas.find((e) => e.ativoNaEscala) || null,
    [escalas]
  );

  const feriadosMapAno = useMemo(
    () => buildFeriadosMap(feriadosPorAno[currentYear] || []),
    [feriadosPorAno, currentYear]
  );

  const previsaoPagamento = useMemo(
    () => calcularPrevisaoPagamento(currentYear, currentMonth, feriadosMapAno),
    [currentYear, currentMonth, feriadosMapAno]
  );

  const calendarioMes = useMemo(() => {
    const firstWeekDay = new Date(currentYear, currentMonth, 1).getDay();
    const totalDaysInMonth = new Date(
      currentYear,
      currentMonth + 1,
      0
    ).getDate();
    const prevMonthLastDay = new Date(currentYear, currentMonth, 0).getDate();

    const cells = [];

    for (let i = firstWeekDay - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const prevDate = new Date(currentYear, currentMonth - 1, dayNum);
      cells.push({
        isCurrentMonth: false,
        year: prevDate.getFullYear(),
        monthIndex: prevDate.getMonth(),
        day: dayNum,
        dateKey: toDateKey(
          prevDate.getFullYear(),
          prevDate.getMonth(),
          dayNum
        ),
        info: null,
      });
    }

    for (let day = 1; day <= totalDaysInMonth; day++) {
      const info = resolverDiaCalendario(
        escalaPrincipal,
        currentYear,
        currentMonth,
        day,
        trocas,
        usuario?.uid,
        feriadosMapAno
      );
      cells.push({
        isCurrentMonth: true,
        year: currentYear,
        monthIndex: currentMonth,
        day,
        dateKey: info.dateKey,
        info,
      });
    }

    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const trailingCount = 7 - remainder;
      for (let i = 1; i <= trailingCount; i++) {
        const nextDate = new Date(currentYear, currentMonth + 1, i);
        cells.push({
          isCurrentMonth: false,
          year: nextDate.getFullYear(),
          monthIndex: nextDate.getMonth(),
          day: i,
          dateKey: toDateKey(
            nextDate.getFullYear(),
            nextDate.getMonth(),
            i
          ),
          info: null,
        });
      }
    }

    return cells;
  }, [
    escalaPrincipal,
    currentYear,
    currentMonth,
    trocas,
    usuario?.uid,
    feriadosMapAno,
  ]);

  const resumoMensal = useMemo(() => {
    let presencial = 0;
    let homeOffice = 0;
    let trabalho12x36Dia = 0;
    let trabalho12x36Noite = 0;
    let folga = 0;
    let feriados = 0;
    let foraVinculo = 0;
    const feriadosLista = [];

    for (const cell of calendarioMes) {
      if (!cell.isCurrentMonth || !cell.info) continue;
      switch (cell.info.status) {
        case "presencial":
          presencial++;
          break;
        case "home_office":
          homeOffice++;
          break;
        case "trabalho_12x36_dia":
          trabalho12x36Dia++;
          break;
        case "trabalho_12x36_noite":
          trabalho12x36Noite++;
          break;
        case "feriado":
          feriados++;
          if (cell.info.feriado) {
            feriadosLista.push({
              dateKey: cell.dateKey,
              day: cell.day,
              name: cell.info.feriado.name,
            });
          }
          break;
        case "folga":
          folga++;
          break;
        default:
          foraVinculo++;
          break;
      }
    }

    const trabalho12x36 = trabalho12x36Dia + trabalho12x36Noite;

    return {
      presencial,
      homeOffice,
      trabalho12x36Dia,
      trabalho12x36Noite,
      trabalho12x36,
      folga,
      feriados,
      feriadosLista,
      foraVinculo,
      totalTrabalho: presencial + homeOffice + trabalho12x36,
    };
  }, [calendarioMes]);

  const diaSelecionadoInfo = useMemo(() => {
    const match = calendarioMes.find(
      (c) => c.isCurrentMonth && c.dateKey === selectedDayKey
    );
    if (match) return match;
    return calendarioMes.find((c) => c.isCurrentMonth) || null;
  }, [calendarioMes, selectedDayKey]);

  const navegarMes = (delta) => {
    setContextMenuDia(null);
    const next = new Date(currentYear, currentMonth + delta, 1);
    const nextYear = next.getFullYear();
    const nextMonth = next.getMonth();
    setCurrentYear(nextYear);
    setCurrentMonth(nextMonth);

    if (
      nextYear === hoje.getFullYear() &&
      nextMonth === hoje.getMonth()
    ) {
      setSelectedDayKey(hojeKey);
    } else {
      setSelectedDayKey(toDateKey(nextYear, nextMonth, 1));
    }
  };

  const irParaHoje = () => {
    setContextMenuDia(null);
    setCurrentYear(hoje.getFullYear());
    setCurrentMonth(hoje.getMonth());
    setSelectedDayKey(hojeKey);
  };

  useEffect(() => {
    if (!contextMenuDia) return;

    function handlePointerDown(e) {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target)) {
        setContextMenuDia(null);
      }
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setContextMenuDia(null);
      }
    }

    function handleClose() {
      setContextMenuDia(null);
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
  }, [contextMenuDia]);

  useEffect(() => {
    if (!modoTroca) return;

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setModoTroca(null);
        setPreviewTrocaAtivo(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [modoTroca]);

  const temEscala12x36Visivel = useMemo(
    () =>
      calendarioMes.some(
        (c) =>
          c.isCurrentMonth &&
          (c.info?.escala?.tipo === "12x36" ||
            c.info?.status === "trabalho_12x36_dia" ||
            c.info?.status === "trabalho_12x36_noite")
      ),
    [calendarioMes]
  );

  const temEscala5x2Visivel = useMemo(
    () =>
      calendarioMes.some(
        (c) =>
          c.isCurrentMonth &&
          (c.info?.escala?.tipo === "5x2" ||
            c.info?.status === "presencial" ||
            c.info?.status === "home_office" ||
            c.info?.status === "feriado")
      ),
    [calendarioMes]
  );

  const opcoesColegasTroca = useMemo(
    () =>
      colegasTrocaCom.map((c) => ({
        value: c.uid,
        label: c.nome,
        description: [c.cargo, c.diretoria].filter(Boolean).join(" • "),
      })),
    [colegasTrocaCom]
  );

  // Pendências que exigem ação imediata do usuário atual
  const acoesPendentesParaMim = useMemo(() => {
    const uid = usuario?.uid;
    if (!uid) return [];
    return trocas.filter(
      (t) =>
        (t.status === "aguardando solicitado" && t.solicitadoId === uid) ||
        (t.status === "aguardando solicitante" && t.solicitanteId === uid)
    );
  }, [trocas, usuario]);

  const iniciarModoTrocaPeloDia = (cell, acao) => {
    setContextMenuDia(null);
    if (!cell?.info?.escala || !acao) return;

    if (!podeSolicitarTrocas) {
      toast.error("Ação bloqueada", {
        description:
          "Você precisa da permissão 'solicitar_trocas_wfm' para solicitar trocas.",
      });
      return;
    }

    setPreviewTrocaAtivo(false);
    const { escala } = cell.info;

    if (acao.modo === "presencial_5x2") {
      setModoTroca({
        kind: "nova_5x2",
        escalaId: escala.id,
        escalaNome: escala.nome,
        anchor: "destino",
        dataOrigem: "",
        dataDestino: cell.dateKey,
      });
      return;
    }

    if (acao.modo === "home_office_5x2") {
      setModoTroca({
        kind: "nova_5x2",
        escalaId: escala.id,
        escalaNome: escala.nome,
        anchor: "origem",
        dataOrigem: cell.dateKey,
        dataDestino: "",
      });
      return;
    }

    if (acao.modo === "trabalho_12x36") {
      setModoTroca({
        kind: "nova_12x36",
        escalaId: escala.id,
        escalaNome: escala.nome,
        dataOrigem: cell.dateKey,
        colegaId: "",
      });
    }
  };

  const iniciarModoResponderColega = (troca) => {
    setContextMenuDia(null);
    setPreviewTrocaAtivo(false);
    const dataSolKey = isoToLocalDateKey(troca.dataFolgaSolicitante) || "";
    const parts = parseDateParts(dataSolKey);
    if (parts) {
      setCurrentYear(parts.year);
      setCurrentMonth(parts.monthIndex);
    }
    setModoTroca({
      kind: "responder_12x36",
      troca,
      dataSolicitante: dataSolKey,
      dataColega: "",
    });
    setTimeout(() => {
      calendarioCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  };

  const handleCliqueDiaNoModoTroca = (cell, estadoTroca) => {
    if (!modoTroca || !estadoTroca.selectable) return;

    if (modoTroca.kind === "nova_5x2") {
      if (modoTroca.anchor === "destino") {
        setModoTroca((prev) =>
          prev
            ? {
                ...prev,
                dataOrigem:
                  prev.dataOrigem === cell.dateKey ? "" : cell.dateKey,
              }
            : null
        );
      } else {
        setModoTroca((prev) =>
          prev
            ? {
                ...prev,
                dataDestino:
                  prev.dataDestino === cell.dateKey ? "" : cell.dateKey,
              }
            : null
        );
      }
      return;
    }

    if (modoTroca.kind === "nova_12x36") {
      setModoTroca((prev) =>
        prev ? { ...prev, dataOrigem: cell.dateKey } : null
      );
      return;
    }

    if (modoTroca.kind === "responder_12x36") {
      setModoTroca((prev) =>
        prev
          ? {
              ...prev,
              dataColega:
                prev.dataColega === cell.dateKey ? "" : cell.dateKey,
            }
          : null
      );
    }
  };

  const handleConfirmarModoTroca = async () => {
    if (!modoTroca) return;

    if (modoTroca.kind === "responder_12x36") {
      if (!modoTroca.dataColega) {
        toast.warning("Clique em um de seus dias de plantão no calendário.");
        return;
      }
      if (isDataAnterior(modoTroca.dataColega, hojeKey)) {
        toast.warning("Não é permitido selecionar datas anteriores a hoje.");
        return;
      }
      if (
        !isMesmoMes(modoTroca.dataColega, hojeKey) ||
        (modoTroca.dataSolicitante &&
          !isMesmoMes(modoTroca.dataColega, modoTroca.dataSolicitante))
      ) {
        toast.warning("Na escala 12x36, a troca deve ocorrer dentro do mesmo mês.");
        return;
      }

      const ok = await executarAcaoTroca(
        modoTroca.troca.id,
        "responder_solicitado",
        { dataFolgaColega: modoTroca.dataColega }
      );

      if (ok) {
        toast.success("Proposta enviada ao solicitante", {
          description:
            "Agora o colega solicitante irá confirmar se concorda com as datas.",
        });
        setModoTroca(null);
        setPreviewTrocaAtivo(false);
      }
      return;
    }

    if (!podeSolicitarTrocas) return;

    if (modoTroca.kind === "nova_5x2") {
      if (!modoTroca.dataOrigem) {
        toast.warning("Selecione no calendário o dia de Home Office atual.");
        return;
      }
      if (!modoTroca.dataDestino) {
        toast.warning("Selecione no calendário o novo dia de Home Office.");
        return;
      }
      if (
        isDataAnterior(modoTroca.dataOrigem, hojeKey) ||
        isDataAnterior(modoTroca.dataDestino, hojeKey)
      ) {
        toast.warning("Não é permitido solicitar trocas em datas anteriores.");
        return;
      }
      if (!isMesmaSemana(modoTroca.dataOrigem, modoTroca.dataDestino)) {
        toast.warning(
          "Na escala 5x2, a troca de Home Office deve ser feita dentro da mesma semana."
        );
        return;
      }
    } else if (modoTroca.kind === "nova_12x36") {
      if (!modoTroca.dataOrigem) {
        toast.warning(
          "Selecione no calendário o plantão em que deseja solicitar folga."
        );
        return;
      }
      if (isDataAnterior(modoTroca.dataOrigem, hojeKey)) {
        toast.warning("Não é permitido solicitar trocas em datas anteriores.");
        return;
      }
      if (!isMesmoMes(modoTroca.dataOrigem, hojeKey)) {
        toast.warning(
          "Na escala 12x36, as trocas devem ser realizadas dentro do mês atual."
        );
        return;
      }
      if (!modoTroca.colegaId) {
        toast.warning("Selecione o funcionário para realizar a troca.");
        return;
      }
    }

    const is5x2 = modoTroca.kind === "nova_5x2";

    setSubmittingTroca(true);
    try {
      const res = await apiFetch("/api/escalas/trocas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataFolgaSolicitante: modoTroca.dataOrigem,
          dataFolgaColega: is5x2 ? modoTroca.dataDestino : "",
          solicitadoId: is5x2 ? "" : modoTroca.colegaId,
          escalaId: modoTroca.escalaId,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data?.error || "Não foi possível criar a solicitação.");
        return;
      }

      if (data.troca) {
        setTrocas((prev) => [data.troca, ...prev]);
      } else {
        await carregarMinhaEscala();
      }

      toast.success(
        is5x2
          ? "Solicitação enviada para o supervisor"
          : "Solicitação enviada para o colega",
        {
          description: is5x2
            ? "Sua solicitação de troca de Home Office aguarda aprovação."
            : "Aguarde o colega escolher a folga dele na troca.",
        }
      );
      setModoTroca(null);
      setPreviewTrocaAtivo(false);
    } catch {
      toast.error("Erro de comunicação ao enviar solicitação.");
    } finally {
      setSubmittingTroca(false);
    }
  };

  const executarAcaoTroca = async (id, action, extraPayload = {}) => {
    setProcessingTrocaId(id);
    try {
      const res = await apiFetch("/api/escalas/trocas", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, ...extraPayload }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Não foi possível atualizar a solicitação.");
        return false;
      }
      if (data.troca) {
        setTrocas((prev) =>
          prev.map((item) => (item.id === id ? data.troca : item))
        );
      }
      return true;
    } catch {
      toast.error("Erro de comunicação ao atualizar a troca.");
      return false;
    } finally {
      setProcessingTrocaId(null);
    }
  };

  const handleConfirmarSolicitante = async (troca) => {
    const ok = await executarAcaoTroca(troca.id, "confirmar_solicitante");
    if (ok) {
      toast.success("Troca encaminhada ao supervisor", {
        description: "Status atualizado para Aguardando Supervisor.",
      });
    }
  };

  const handleCancelarTroca = async (troca) => {
    const ok = await executarAcaoTroca(troca.id, "cancelar");
    if (ok) {
      toast.info("Solicitação cancelada.");
      if (
        modoTroca?.kind === "responder_12x36" &&
        modoTroca.troca?.id === troca.id
      ) {
        setModoTroca(null);
      }
    }
  };

  const modoTrocaPodePrevisualizar = Boolean(
    modoTroca &&
      ((modoTroca.kind === "nova_5x2" &&
        modoTroca.dataOrigem &&
        modoTroca.dataDestino) ||
        (modoTroca.kind === "nova_12x36" && modoTroca.dataOrigem) ||
        (modoTroca.kind === "responder_12x36" && modoTroca.dataColega))
  );

  const isPreviewAtivo = Boolean(
    modoTroca && previewTrocaAtivo && modoTrocaPodePrevisualizar
  );

  const alteracoesPreview = useMemo(() => {
    if (!modoTroca || !modoTrocaPodePrevisualizar) return [];

    if (modoTroca.kind === "nova_5x2") {
      return [
        {
          dateKey: modoTroca.dataOrigem,
          antes: "Home Office",
          depois: "Presencial",
          depoisStatus: "presencial",
        },
        {
          dateKey: modoTroca.dataDestino,
          antes: "Presencial",
          depois: "Home Office",
          depoisStatus: "home_office",
        },
      ];
    }

    if (modoTroca.kind === "nova_12x36") {
      const esc = escalas.find((e) => e.id === modoTroca.escalaId);
      const noturno = isTurnoNoturno12x36(esc?.entrada);
      return [
        {
          dateKey: modoTroca.dataOrigem,
          antes: noturno ? "Plantão Noturno" : "Plantão Diurno",
          depois: "Folga",
          depoisStatus: "folga",
        },
      ];
    }

    if (modoTroca.kind === "responder_12x36") {
      const esc12 =
        escalas.find((e) => e.tipo === "12x36" && e.ativoNaEscala) ||
        escalas.find((e) => e.tipo === "12x36");
      const noturno = isTurnoNoturno12x36(esc12?.entrada);
      const list = [];
      if (modoTroca.dataSolicitante) {
        list.push({
          dateKey: modoTroca.dataSolicitante,
          antes: "Folga",
          depois: noturno ? "Plantão Noturno" : "Plantão Diurno",
          depoisStatus: noturno
            ? "trabalho_12x36_noite"
            : "trabalho_12x36_dia",
        });
      }
      list.push({
        dateKey: modoTroca.dataColega,
        antes: noturno ? "Plantão Noturno" : "Plantão Diurno",
        depois: "Folga",
        depoisStatus: "folga",
      });
      return list;
    }

    return [];
  }, [modoTroca, modoTrocaPodePrevisualizar, escalas]);

  const modoTrocaProntoParaEnviar = Boolean(
    modoTroca &&
      ((modoTroca.kind === "nova_5x2" &&
        modoTroca.dataOrigem &&
        modoTroca.dataDestino) ||
        (modoTroca.kind === "nova_12x36" &&
          modoTroca.dataOrigem &&
          modoTroca.colegaId) ||
        (modoTroca.kind === "responder_12x36" && modoTroca.dataColega))
  );

  const enviandoModoTroca =
    submittingTroca ||
    (modoTroca?.kind === "responder_12x36" &&
      processingTrocaId === modoTroca.troca?.id);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="minha-escala-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Escalas</span>
            <span>&bull;</span>
            <span>Minha Escala</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <CalendarDays className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Minha Escala
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {usuario?.nome ? (
              <>
                Visualização mensal da escala de{" "}
                <span className="font-medium text-zinc-900 dark:text-zinc-200">
                  {usuario.nome}
                </span>
                {usuario.cargo ? ` • ${usuario.cargo}` : ""}
              </>
            ) : (
              "Consulte seus dias de trabalho presencial, home office, plantão e folgas."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={carregarMinhaEscala}
            disabled={loading || refreshing}
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Estado de carregamento */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <Card
              key={idx}
              className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950"
            >
              <CardContent className="p-5">
                <div className="h-4 w-24 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="mt-3 h-7 w-16 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* Pendências que exigem resposta do usuário (mesmo se o colega estiver vendo trocas recebidas) */}
          {acoesPendentesParaMim.length > 0 && (
            <motion.div
              data-tour="minha-escala-pendencias"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              {acoesPendentesParaMim.map((t) => {
                const souSolicitado =
                  t.status === "aguardando solicitado" &&
                  t.solicitadoId === usuario?.uid;
                const isBusy = processingTrocaId === t.id;

                return (
                  <Card
                    key={t.id}
                    className={
                      souSolicitado
                        ? "border-purple-500/40 bg-purple-500/[0.06] dark:border-purple-500/30 dark:bg-purple-500/[0.08]"
                        : "border-sky-500/40 bg-sky-500/[0.06] dark:border-sky-500/30 dark:bg-sky-500/[0.08]"
                    }
                  >
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getTrocaStatusBadgeClass(
                              t.status
                            )}`}
                          >
                            {STATUS_TROCA_LABELS[t.status] || t.status}
                          </span>
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Escala {t.tipo} • {t.escalaNome || t.diretoriaNome}
                          </span>
                        </div>
                        {souSolicitado ? (
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            <span className="font-semibold">
                              {t.solicitanteNome}
                            </span>{" "}
                            solicitou folgar no dia{" "}
                            <span className="font-semibold">
                              {formatDateBr(t.dataFolgaSolicitante)}
                            </span>{" "}
                            trocando o plantão com você. Escolha qual dia
                            trabalhado seu deseja trocar por folga.
                          </p>
                        ) : (
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            <span className="font-semibold">
                              {t.solicitadoNome}
                            </span>{" "}
                            escolheu folgar no dia{" "}
                            <span className="font-semibold">
                              {formatDateBr(t.dataFolgaColega)}
                            </span>{" "}
                            em troca da sua folga em{" "}
                            <span className="font-semibold">
                              {formatDateBr(t.dataFolgaSolicitante)}
                            </span>
                            . Você concorda?
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {souSolicitado ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => iniciarModoResponderColega(t)}
                          >
                            <CalendarCheck2 className="h-4 w-4" />
                            Escolher minha folga
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy || !podeSolicitarTrocas}
                            onClick={() => handleConfirmarSolicitante(t)}
                          >
                            {isBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" />
                            )}
                            Concordar e enviar
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleCancelarTroca(t)}
                        >
                          <XCircle className="h-4 w-4" />
                          Recusar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </motion.div>
          )}

          {!escalaPrincipal ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950">
                <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                    <CalendarOff className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    Nenhuma escala vinculada
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
                    Seu usuário não está vinculado ativamente a nenhuma escala
                    de trabalho no momento. Caso acredite que isso seja um
                    engano, entre em contato com a gerência da sua diretoria.
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          ) : (
            <>
              {/* Resumo da escala e indicadores do mês */}
              <motion.div
                data-tour="minha-escala-resumo"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="grid gap-4 lg:grid-cols-12"
              >
                {escalaPrincipal && (
                  <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950 lg:col-span-5">
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <CardDescription className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Escala atual
                        </CardDescription>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                            {escalaPrincipal.tipo}
                          </span>
                          {escalaPrincipal.tipo === "12x36" &&
                            escalaPrincipal.entrada && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${
                                  isTurnoNoturno12x36(escalaPrincipal.entrada)
                                    ? "border-purple-500/35 bg-purple-500/15 text-purple-800 dark:text-purple-300"
                                    : "border-yellow-500/35 bg-yellow-500/15 text-yellow-800 dark:text-yellow-300"
                                }`}
                              >
                                {isTurnoNoturno12x36(
                                  escalaPrincipal.entrada
                                ) ? (
                                  <>
                                    <Moon className="h-3 w-3" />
                                    Noturno
                                  </>
                                ) : (
                                  <>
                                    <Sun className="h-3 w-3" />
                                    Diurno
                                  </>
                                )}
                              </span>
                            )}
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                              escalaPrincipal.ativoNaEscala
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
                            }`}
                          >
                            {escalaPrincipal.ativoNaEscala
                              ? "Vínculo ativo"
                              : "Vínculo encerrado"}
                          </span>
                        </div>
                      </div>
                      <CardTitle className="text-lg text-zinc-900 dark:text-zinc-50">
                        {escalaPrincipal.nome}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2.5 text-sm">
                      <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800/80">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          Diretoria
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {escalaPrincipal.diretoria || "Não definida"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                          <Clock className="h-3.5 w-3.5" />
                          Horário
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {formatHorario(
                            escalaPrincipal.entrada,
                            escalaPrincipal.saida
                          )}
                        </span>
                      </div>
                      {escalaPrincipal.tipo === "5x2" ? (
                        <div className="flex items-start justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                            <Home className="h-3.5 w-3.5" />
                            Home Office
                          </span>
                          <span className="text-right font-medium text-sky-700 dark:text-sky-300">
                            {escalaPrincipal.diasHomeOffice?.length > 0
                              ? escalaPrincipal.diasHomeOffice
                                  .map((d) => DIAS_SEMANA_LABEL[d] || d)
                                  .join(", ")
                              : "100% Presencial"}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                            <CalendarCheck2 className="h-3.5 w-3.5" />
                            Início da escala
                          </span>
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {formatDateBr(escalaPrincipal.dataInicio)}
                          </span>
                        </div>
                      )}

                      {escalaPrincipal.vinculos?.length > 0 && (
                        <div className="border-t border-zinc-100 pt-2 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                          {escalaPrincipal.vinculos.map((v, idx) => (
                            <div
                              key={idx}
                              className="flex justify-between gap-2"
                            >
                              <span>
                                Vínculo{" "}
                                {escalaPrincipal.vinculos.length > 1
                                  ? `#${idx + 1}`
                                  : ""}
                              </span>
                              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                                {v.dataInicioVinculo
                                  ? formatDateBr(v.dataInicioVinculo)
                                  : "Início"}{" "}
                                até{" "}
                                {v.dataFimVinculo
                                  ? formatDateBr(v.dataFimVinculo)
                                  : "Em aberto"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* Contadores do Mês Atual */}
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-7">
                  {(temEscala5x2Visivel || !temEscala12x36Visivel) && (
                    <>
                      <Card className="border-emerald-500/25 bg-white shadow-sm dark:border-emerald-500/20 dark:bg-zinc-950">
                        <CardContent className="flex h-full flex-col justify-between p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                              Presencial no mês
                            </span>
                            <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          </div>
                          <div className="mt-3">
                            <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                              {resumoMensal.presencial}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {resumoMensal.presencial === 1 ? "dia" : "dias"}
                            </p>
                          </div>
                        </CardContent>
                      </Card>

                      <Card className="border-sky-500/25 bg-white shadow-sm dark:border-sky-500/20 dark:bg-zinc-950">
                        <CardContent className="flex h-full flex-col justify-between p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                              Home Office no mês
                            </span>
                            <Home className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                          </div>
                          <div className="mt-3">
                            <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                              {resumoMensal.homeOffice}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {resumoMensal.homeOffice === 1 ? "dia" : "dias"}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    </>
                  )}

                  {temEscala12x36Visivel &&
                    (resumoMensal.trabalho12x36Dia > 0 ||
                      resumoMensal.trabalho12x36Noite === 0) && (
                      <Card className="border-yellow-500/30 bg-white shadow-sm dark:border-yellow-500/25 dark:bg-zinc-950">
                        <CardContent className="flex h-full flex-col justify-between p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                              Plantões diurnos (12x36)
                            </span>
                            <Sun className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />
                          </div>
                          <div className="mt-3">
                            <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                              {resumoMensal.trabalho12x36Dia}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {resumoMensal.trabalho12x36Dia === 1
                                ? "plantão"
                                : "plantões"}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                  {temEscala12x36Visivel &&
                    resumoMensal.trabalho12x36Noite > 0 && (
                      <Card className="border-purple-500/30 bg-white shadow-sm dark:border-purple-500/25 dark:bg-zinc-950">
                        <CardContent className="flex h-full flex-col justify-between p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                              Plantões noturnos (12x36)
                            </span>
                            <Moon className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                          </div>
                          <div className="mt-3">
                            <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                              {resumoMensal.trabalho12x36Noite}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {resumoMensal.trabalho12x36Noite === 1
                                ? "plantão"
                                : "plantões"}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                  <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950">
                    <CardContent className="flex h-full flex-col justify-between p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          Folgas no mês
                        </span>
                        <CalendarOff className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                      </div>
                      <div className="mt-3">
                        <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                          {resumoMensal.folga}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {resumoMensal.folga === 1 ? "dia" : "dias"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  {temEscala5x2Visivel && (
                    <Card className="border-rose-500/25 bg-white shadow-sm dark:border-rose-500/20 dark:bg-zinc-950">
                      <CardContent className="flex h-full flex-col justify-between p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Feriados no mês
                          </span>
                          <Flag className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                        </div>
                        <div className="mt-3">
                          <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                            {feriadosPorAno[currentYear] === undefined
                              ? "—"
                              : resumoMensal.feriados}
                          </p>
                          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                            {resumoMensal.feriados === 0
                              ? "Nenhum (SP)"
                              : resumoMensal.feriados === 1
                              ? resumoMensal.feriadosLista[0]?.name || "1 feriado"
                              : `${resumoMensal.feriados} feriados (SP)`}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {previsaoPagamento && (
                    <Tooltip
                      content="Clique para destacar o dia previsto de pagamento no calendário"
                      className={
                        temEscala5x2Visivel && !temEscala12x36Visivel
                          ? "col-span-2 sm:col-span-2"
                          : "col-span-2 sm:col-span-1"
                      }
                    >
                      <Card
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setSelectedDayKey(previsaoPagamento.dateKey)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedDayKey(previsaoPagamento.dateKey);
                          }
                        }}
                        className="h-full cursor-pointer border-teal-500/30 bg-white shadow-sm transition-colors hover:border-teal-500/60 dark:border-teal-500/25 dark:bg-zinc-950 dark:hover:border-teal-400/50"
                      >
                        <CardContent className="flex h-full flex-col justify-between p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                              Previsão de pagamento
                            </span>
                            <Banknote className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                          </div>
                          <div className="mt-3 space-y-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                                {pad2(previsaoPagamento.day)}/
                                {pad2(previsaoPagamento.monthIndex + 1)}
                              </p>
                              <span className="rounded-md border border-teal-500/30 bg-teal-500/10 px-1.5 py-0.5 text-[11px] font-medium text-teal-700 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300">
                                {
                                  DIAS_SEMANA_CABECALHO[
                                    previsaoPagamento.weekDay
                                  ]?.full
                                }
                              </span>
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {previsaoPagamento.adiantado
                                ? `Adiantado (5º dia útil em ${DIAS_SEMANA_CABECALHO[
                                    previsaoPagamento.quintoDiaUtilWeekDay
                                  ]?.label.toLowerCase()}. ${pad2(
                                    previsaoPagamento.quintoDiaUtilDay
                                  )}/${pad2(
                                    previsaoPagamento.monthIndex + 1
                                  )})`
                                : "5º dia útil do mês"}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    </Tooltip>
                  )}
                </div>
              </motion.div>

              {/* Calendário Mensal */}
              <motion.div
                ref={calendarioCardRef}
                data-tour="minha-escala-calendario"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28 }}
              >
                <Card
                  className={`bg-white shadow-sm transition-all dark:bg-zinc-950 ${
                    isPreviewAtivo
                      ? "border-emerald-500/55 ring-2 ring-emerald-500/20 dark:border-emerald-400/50 dark:ring-emerald-400/15"
                      : modoTroca
                      ? modoTroca.kind === "responder_12x36"
                        ? "border-purple-500/50 ring-2 ring-purple-500/20 dark:border-purple-400/50 dark:ring-purple-400/15"
                        : "border-sky-500/50 ring-2 ring-sky-500/20 dark:border-sky-400/50 dark:ring-sky-400/15"
                      : "border-zinc-200/80 dark:border-zinc-800/80"
                  }`}
                >
                  <CardHeader className="flex flex-col gap-4 border-b border-zinc-100 pb-4 dark:border-zinc-800/80 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-xl capitalize text-zinc-900 dark:text-zinc-50">
                          {MESES_PT[currentMonth]} de {currentYear}
                        </CardTitle>
                        {modoTroca && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              isPreviewAtivo
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : modoTroca.kind === "responder_12x36"
                                ? "border-purple-500/40 bg-purple-500/15 text-purple-700 dark:text-purple-300"
                                : "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                            }`}
                          >
                            {isPreviewAtivo ? (
                              <>
                                <Eye className="h-3 w-3" />
                                Pré-visualização da escala
                              </>
                            ) : (
                              <>
                                <ArrowLeftRight className="h-3 w-3" />
                                Modo de troca
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <CardDescription>
                        {isPreviewAtivo
                          ? "Simulação de como sua escala ficará após a aprovação desta troca. Revise os dias marcados como Prévia antes de enviar."
                          : modoTroca
                          ? modoTroca.kind === "nova_5x2"
                            ? modoTroca.anchor === "destino"
                              ? "Selecione no calendário um dia de Home Office da mesma semana (a partir de hoje) para trocar."
                              : "Selecione no calendário um dia presencial da mesma semana (a partir de hoje) para fazer Home Office."
                            : modoTroca.kind === "nova_12x36"
                            ? "Selecione o dia de plantão (dentro do mês atual, a partir de hoje) em que deseja solicitar folga e escolha o colega."
                            : "Clique em um de seus dias de plantão (dentro do mês atual, a partir de hoje) para escolher em qual dia você deseja folgar."
                          : "Clique em um dia para ver detalhes ou clique com o botão direito em um plantão (12x36, mês atual) ou dia presencial / Home Office (5x2, mesma semana) para entrar no modo de troca."}
                      </CardDescription>
                    </div>

                    <div className="inline-flex shrink-0 flex-nowrap items-center self-start rounded-lg border border-zinc-200 bg-zinc-50/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900/70 sm:self-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => navegarMes(-1)}
                        aria-label="Mês anterior"
                        className="h-8 w-8 shrink-0 p-0"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={irParaHoje}
                        className="h-8 shrink-0 whitespace-nowrap px-3 text-xs font-medium"
                      >
                        Hoje
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => navegarMes(1)}
                        aria-label="Próximo mês"
                        className="h-8 w-8 shrink-0 p-0"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 p-3 sm:p-6">
                    {/* Painel interativo do Modo de Troca */}
                    <AnimatePresence initial={false}>
                      {modoTroca && (
                        <motion.div
                          key="barra-modo-troca"
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          className={`rounded-xl border p-4 space-y-3 transition-colors ${
                            isPreviewAtivo
                              ? "border-emerald-500/40 bg-emerald-500/[0.06] dark:border-emerald-500/35 dark:bg-emerald-500/[0.10]"
                              : modoTroca.kind === "responder_12x36"
                              ? "border-purple-500/35 bg-purple-500/[0.06] dark:border-purple-500/30 dark:bg-purple-500/[0.10]"
                              : "border-sky-500/35 bg-sky-500/[0.06] dark:border-sky-500/30 dark:bg-sky-500/[0.10]"
                          }`}
                        >
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                                <span
                                  className={
                                    modoTroca.kind === "responder_12x36"
                                      ? "text-purple-700 dark:text-purple-300"
                                      : "text-sky-700 dark:text-sky-300"
                                  }
                                >
                                  {modoTroca.kind === "nova_5x2"
                                    ? `Troca de Home Office • ${modoTroca.escalaNome}`
                                    : modoTroca.kind === "nova_12x36"
                                    ? `Troca de Folga (12x36) • ${modoTroca.escalaNome}`
                                    : `Responder a ${modoTroca.troca.solicitanteNome}`}
                                </span>
                                <span className="text-[11px] font-normal normal-case text-zinc-500 dark:text-zinc-400">
                                  (Pressione Esc para sair)
                                </span>
                              </div>

                              {/* Resumo visual das datas selecionadas */}
                              {modoTroca.kind === "nova_5x2" && (
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium ${
                                      modoTroca.dataOrigem
                                        ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                                        : "border-dashed border-zinc-400 bg-white/70 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-400"
                                    }`}
                                  >
                                    <Home className="h-3.5 w-3.5" />
                                    HO atual:{" "}
                                    <strong>
                                      {modoTroca.dataOrigem
                                        ? formatDateBr(modoTroca.dataOrigem)
                                        : "Clique em um Home Office"}
                                    </strong>
                                  </span>

                                  <ArrowLeftRight className="h-3.5 w-3.5 text-zinc-400" />

                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium ${
                                      modoTroca.dataDestino
                                        ? "border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-200"
                                        : "border-dashed border-zinc-400 bg-white/70 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-400"
                                    }`}
                                  >
                                    <Building2 className="h-3.5 w-3.5" />
                                    Novo HO:{" "}
                                    <strong>
                                      {modoTroca.dataDestino
                                        ? formatDateBr(modoTroca.dataDestino)
                                        : "Clique em um dia Presencial"}
                                    </strong>
                                  </span>
                                </div>
                              )}

                              {modoTroca.kind === "nova_12x36" && (
                                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-800 dark:text-sky-200">
                                    <CalendarOff className="h-3.5 w-3.5" />
                                    Folga desejada:{" "}
                                    <strong>
                                      {formatDateBr(modoTroca.dataOrigem)}
                                    </strong>
                                  </span>

                                  {opcoesColegasTroca.length === 0 ? (
                                    <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                                      Nenhum colega liberado em{" "}
                                      <code className="font-mono">trocaCom</code>.
                                    </span>
                                  ) : (
                                    <div className="w-full sm:w-72">
                                      <SearchableSelect
                                        id="modo-troca-colega"
                                        value={modoTroca.colegaId}
                                        onValueChange={(val) =>
                                          setModoTroca((prev) =>
                                            prev
                                              ? { ...prev, colegaId: val }
                                              : null
                                          )
                                        }
                                        options={opcoesColegasTroca}
                                        icon={Users}
                                        placeholder="Selecione o colega para trocar..."
                                        searchPlaceholder="Buscar colaborador pelo nome..."
                                        emptyMessage="Nenhum colega disponível."
                                      />
                                    </div>
                                  )}
                                </div>
                              )}

                              {modoTroca.kind === "responder_12x36" && (
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/35 bg-white/80 px-2.5 py-1 font-medium text-purple-800 dark:bg-zinc-900/80 dark:text-purple-200">
                                    Folga de {modoTroca.troca.solicitanteNome}:{" "}
                                    <strong>
                                      {formatDateBr(
                                        modoTroca.troca.dataFolgaSolicitante
                                      )}
                                    </strong>
                                  </span>

                                  <ArrowLeftRight className="h-3.5 w-3.5 text-zinc-400" />

                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium ${
                                      modoTroca.dataColega
                                        ? "border-purple-500/50 bg-purple-500/20 text-purple-900 dark:text-purple-100"
                                        : "border-dashed border-zinc-400 bg-white/70 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-400"
                                    }`}
                                  >
                                    <CalendarCheck2 className="h-3.5 w-3.5" />
                                    Sua folga desejada:{" "}
                                    <strong>
                                      {modoTroca.dataColega
                                        ? formatDateBr(modoTroca.dataColega)
                                        : "Clique em um plantão seu no calendário"}
                                    </strong>
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {modoTrocaPodePrevisualizar && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={isPreviewAtivo ? "secondary" : "outline"}
                                  disabled={enviandoModoTroca}
                                  onClick={() =>
                                    setPreviewTrocaAtivo((prev) => !prev)
                                  }
                                >
                                  {isPreviewAtivo ? (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" />
                                      Voltar à seleção
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="h-3.5 w-3.5" />
                                      Pré-visualizar
                                    </>
                                  )}
                                </Button>
                              )}

                              {modoTroca.kind === "responder_12x36" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={enviandoModoTroca}
                                  onClick={() =>
                                    handleCancelarTroca(modoTroca.troca)
                                  }
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Recusar
                                </Button>
                              )}

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={enviandoModoTroca}
                                onClick={() => {
                                  setModoTroca(null);
                                  setPreviewTrocaAtivo(false);
                                }}
                              >
                                Cancelar
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                disabled={
                                  !modoTrocaProntoParaEnviar ||
                                  enviandoModoTroca
                                }
                                onClick={handleConfirmarModoTroca}
                              >
                                {enviandoModoTroca ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Send className="h-3.5 w-3.5" />
                                )}
                                {modoTroca.kind === "responder_12x36"
                                  ? "Enviar Proposta"
                                  : "Enviar Solicitação"}
                              </Button>
                            </div>
                          </div>

                          {/* Resumo Antes -> Depois da prévia */}
                          {alteracoesPreview.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200/70 pt-3 text-xs dark:border-zinc-800/80">
                              <span className="inline-flex items-center gap-1 font-semibold text-zinc-600 dark:text-zinc-300">
                                <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                Como vai ficar:
                              </span>
                              {alteracoesPreview.map((alt) => (
                                <span
                                  key={alt.dateKey}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white/85 px-2.5 py-1 dark:border-zinc-800 dark:bg-zinc-950/85"
                                >
                                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                                    {formatDateBr(alt.dateKey)}
                                  </strong>
                                  <span className="text-zinc-500 line-through dark:text-zinc-400">
                                    {alt.antes}
                                  </span>
                                  <ArrowRight className="h-3 w-3 text-zinc-400" />
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                                      getStatusStyles(alt.depoisStatus).badge
                                    }`}
                                  >
                                    {alt.depois}
                                  </span>
                                </span>
                              ))}
                              {modoTroca.kind === "nova_12x36" && (
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                  • O plantão que você cobrirá será definido
                                  quando o colega escolher o dia em que deseja
                                  folgar.
                                </span>
                              )}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Legenda */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-zinc-100 bg-zinc-50/80 px-3.5 py-2.5 text-xs dark:border-zinc-800/80 dark:bg-zinc-900/50">
                      <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        Presencial (5x2)
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                        <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                        Home Office (5x2)
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                        <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" />
                        Plantão Dia (12x36)
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                        <span className="h-2.5 w-2.5 rounded-full bg-purple-500" />
                        Plantão Noite (12x36)
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                        <span className="h-2.5 w-2.5 rounded-full bg-zinc-400 dark:bg-zinc-500" />
                        Folga
                      </span>
                      {temEscala5x2Visivel && (
                        <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                          Feriado (5x2)
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-teal-600 text-white dark:bg-teal-500 dark:text-zinc-950">
                          <Banknote className="h-2.5 w-2.5" />
                        </span>
                        Previsão de pagamento (5º dia útil)
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                        <span className="h-2.5 w-2.5 rounded-full border border-dashed border-zinc-400 dark:border-zinc-600" />
                        Sem vínculo / Não iniciada
                      </span>
                    </div>

                    {/* Cabeçalho dos dias da semana */}
                    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                      {DIAS_SEMANA_CABECALHO.map((d) => (
                        <div
                          key={d.key}
                          className="py-1.5 text-center text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                        >
                          {d.label}
                        </div>
                      ))}
                    </div>

                    {/* Grade do calendário */}
                    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                      {calendarioMes.map((cell) => {
                        if (!cell.isCurrentMonth || !cell.info) {
                          return (
                            <div
                              key={cell.dateKey}
                              className="min-h-[70px] rounded-xl border border-zinc-100 bg-zinc-50/40 p-1.5 opacity-45 dark:border-zinc-900 dark:bg-zinc-950/50 sm:min-h-[104px] sm:p-2.5"
                            >
                              <span className="text-xs font-medium text-zinc-400 dark:text-zinc-600">
                                {cell.day}
                              </span>
                            </div>
                          );
                        }

                        const { info } = cell;
                        const displayInfo = isPreviewAtivo
                          ? aplicarPreviewNoDia(info, cell.dateKey, modoTroca)
                          : info;
                        const styles = getStatusStyles(displayInfo.status);
                        const StatusIcon = styles.Icon;
                        const isToday = cell.dateKey === hojeKey;
                        const isSelected =
                          !modoTroca && cell.dateKey === selectedDayKey;
                        const acaoTroca = getAcaoTrocaDoDia(info, hojeKey);
                        const estadoTroca = avaliarCelulaNoModoTroca(
                          cell,
                          modoTroca,
                          hojeKey
                        );
                        const isPagamento = Boolean(
                          previsaoPagamento &&
                            cell.dateKey === previsaoPagamento.dateKey
                        );
                        const cellTitleParts = [];
                        if (displayInfo.isPreviewChanged) {
                          cellTitleParts.push(
                            `Prévia: ${displayInfo.previewAnterior} → ${displayInfo.shortLabel}`
                          );
                        }
                        if (
                          displayInfo.status === "feriado" &&
                          displayInfo.feriado?.name
                        ) {
                          cellTitleParts.push(
                            `Feriado: ${displayInfo.feriado.name}`
                          );
                        }
                        if (isPagamento) {
                          cellTitleParts.push(
                            previsaoPagamento.adiantado
                              ? `Previsão de pagamento (adiantado de ${pad2(
                                  previsaoPagamento.quintoDiaUtilDay
                                )}/${pad2(previsaoPagamento.monthIndex + 1)})`
                              : "Previsão de pagamento (5º dia útil)"
                          );
                        }
                        if (!info.swapBadge && info.pendingTroca) {
                          cellTitleParts.push(
                            "Solicitação de troca em andamento"
                          );
                        }
                        if (!modoTroca && acaoTroca && podeSolicitarTrocas) {
                          cellTitleParts.push(
                            "Botão direito para solicitar troca"
                          );
                        }

                        const modoTrocaRingClass = isPreviewAtivo
                          ? displayInfo.isPreviewChanged
                            ? "border-dashed ring-2 ring-emerald-500 ring-offset-1 ring-offset-white dark:ring-emerald-400 dark:ring-offset-zinc-950"
                            : isPagamento
                            ? "ring-1 ring-teal-500/50 dark:ring-teal-400/45"
                            : ""
                          : estadoTroca.ativo
                          ? estadoTroca.role === "destino_5x2"
                            ? "ring-2 ring-sky-500 ring-offset-1 ring-offset-white bg-sky-500/15 dark:ring-sky-400 dark:ring-offset-zinc-950 dark:bg-sky-500/20"
                            : estadoTroca.role === "origem_5x2"
                            ? "ring-2 ring-amber-500 ring-offset-1 ring-offset-white bg-amber-500/15 dark:ring-amber-400 dark:ring-offset-zinc-950 dark:bg-amber-500/20"
                            : estadoTroca.role === "origem_12x36"
                            ? "ring-2 ring-sky-500 ring-offset-1 ring-offset-white bg-sky-500/15 dark:ring-sky-400 dark:ring-offset-zinc-950 dark:bg-sky-500/20"
                            : estadoTroca.role === "colega_12x36"
                            ? "ring-2 ring-purple-500 ring-offset-1 ring-offset-white bg-purple-500/15 dark:ring-purple-400 dark:ring-offset-zinc-950 dark:bg-purple-500/20"
                            : estadoTroca.role === "solicitante_12x36"
                            ? "ring-1 ring-purple-500/60 dark:ring-purple-400/60"
                            : estadoTroca.selectable
                            ? modoTroca?.kind === "responder_12x36"
                              ? "cursor-pointer ring-1 ring-purple-500/45 hover:ring-2 hover:ring-purple-500 hover:-translate-y-0.5 dark:ring-purple-400/40 dark:hover:ring-purple-400"
                              : "cursor-pointer ring-1 ring-sky-500/45 hover:ring-2 hover:ring-sky-500 hover:-translate-y-0.5 dark:ring-sky-400/40 dark:hover:ring-sky-400"
                            : "opacity-30 grayscale-[35%] cursor-not-allowed"
                          : isSelected
                          ? "ring-2 ring-zinc-900 ring-offset-1 ring-offset-white dark:ring-zinc-100 dark:ring-offset-zinc-950"
                          : isPagamento
                          ? "ring-1 ring-teal-500/50 dark:ring-teal-400/45"
                          : "";

                        const modoTrocaBadge = isPreviewAtivo
                          ? displayInfo.isPreviewChanged
                            ? {
                                text: "Prévia",
                                cls: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950",
                              }
                            : null
                          : estadoTroca.role === "destino_5x2"
                          ? {
                              text: "Novo HO",
                              cls: "bg-sky-600 text-white dark:bg-sky-500 dark:text-zinc-950",
                            }
                          : estadoTroca.role === "origem_5x2"
                          ? {
                              text: "HO atual",
                              cls: "bg-amber-500 text-zinc-950 dark:bg-amber-400 dark:text-zinc-950",
                            }
                          : estadoTroca.role === "origem_12x36"
                          ? {
                              text: "Quero folgar",
                              cls: "bg-sky-600 text-white dark:bg-sky-500 dark:text-zinc-950",
                            }
                          : estadoTroca.role === "colega_12x36"
                          ? {
                              text: "Quero folgar",
                              cls: "bg-purple-600 text-white dark:bg-purple-500 dark:text-zinc-950",
                            }
                          : estadoTroca.role === "solicitante_12x36"
                          ? {
                              text: "Cobrir colega",
                              cls: "bg-purple-500/20 text-purple-700 dark:text-purple-300",
                            }
                          : null;

                        const cellTooltipContent =
                          cellTitleParts.length > 0 ? (
                            <div className="space-y-0.5">
                              {cellTitleParts.map((part, idx) => (
                                <p key={idx}>{part}</p>
                              ))}
                            </div>
                          ) : null;

                        return (
                          <Tooltip
                            key={cell.dateKey}
                            content={cellTooltipContent}
                            delay={140}
                            className="flex h-full w-full"
                          >
                            <button
                              type="button"
                              disabled={
                                !isPreviewAtivo &&
                                estadoTroca.ativo &&
                                estadoTroca.dimmed
                              }
                              onClick={() => {
                                setContextMenuDia(null);
                                if (isPreviewAtivo) return;
                                if (estadoTroca.ativo) {
                                  handleCliqueDiaNoModoTroca(cell, estadoTroca);
                                  return;
                                }
                                setSelectedDayKey(cell.dateKey);
                              }}
                              onContextMenu={(e) => {
                                if (modoTroca || !acaoTroca) return;
                                e.preventDefault();
                                setSelectedDayKey(cell.dateKey);

                                const menuWidth = 240;
                                const menuHeight = 104;
                                const margin = 12;
                                const x = Math.max(
                                  margin,
                                  Math.min(
                                    e.clientX,
                                    window.innerWidth - menuWidth - margin
                                  )
                                );
                                const y = Math.max(
                                  margin,
                                  Math.min(
                                    e.clientY,
                                    window.innerHeight - menuHeight - margin
                                  )
                                );

                                setContextMenuDia({
                                  x,
                                  y,
                                  cell,
                                  acao: acaoTroca,
                                });
                              }}
                              className={`group flex min-h-[70px] w-full flex-col justify-between rounded-xl border p-1.5 text-left transition-all sm:min-h-[104px] sm:p-2.5 ${styles.cell} ${modoTrocaRingClass}`}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span
                                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold sm:text-sm ${
                                    isToday
                                      ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                                      : "text-zinc-900 dark:text-zinc-100"
                                  }`}
                                >
                                  {cell.day}
                                </span>
                                <div className="flex flex-wrap items-center justify-end gap-1">
                                  {modoTrocaBadge ? (
                                    <span
                                      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-semibold sm:text-[10px] ${modoTrocaBadge.cls}`}
                                    >
                                      {modoTrocaBadge.text}
                                    </span>
                                  ) : (
                                    <>
                                      {isPagamento && (
                                        <span className="inline-flex items-center gap-0.5 rounded bg-teal-600 px-1 py-0.5 text-[9px] font-semibold text-white dark:bg-teal-500 dark:text-zinc-950 sm:px-1.5 sm:text-[10px]">
                                          <Banknote className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" />
                                          <span className="hidden sm:inline">
                                            Pagto
                                          </span>
                                        </span>
                                      )}
                                      {info.swapBadge && (
                                        <span className="hidden rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 sm:inline-block">
                                          Troca
                                        </span>
                                      )}
                                      {!info.swapBadge && info.pendingTroca && (
                                        <span
                                          aria-label="Solicitação de troca em andamento"
                                          className="h-2 w-2 rounded-full bg-amber-500"
                                        />
                                      )}
                                      {isToday && (
                                        <span className="hidden rounded bg-zinc-900/10 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-900 dark:bg-zinc-100/15 dark:text-zinc-100 sm:inline-block">
                                          Hoje
                                        </span>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="mt-1.5 space-y-1">
                                <div
                                  className={`inline-flex w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium sm:text-[11px] ${styles.badge}`}
                                >
                                  <StatusIcon className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {displayInfo.shortLabel}
                                  </span>
                                </div>

                                {displayInfo.isPreviewChanged ? (
                                  <div className="hidden truncate text-[10px] font-medium text-emerald-700 dark:text-emerald-300 sm:block">
                                    Era {displayInfo.previewAnterior}
                                  </div>
                                ) : displayInfo.status === "feriado" &&
                                  displayInfo.feriado?.name ? (
                                  <div className="hidden truncate text-[11px] font-medium text-rose-700/90 dark:text-rose-300/90 sm:block">
                                    {displayInfo.feriado.name}
                                  </div>
                                ) : displayInfo.horario ? (
                                  <div className="hidden items-center gap-1 truncate text-[11px] font-medium text-zinc-600 dark:text-zinc-400 sm:flex">
                                    <Clock className="h-3 w-3 shrink-0" />
                                    <span className="truncate">
                                      {displayInfo.horario}
                                    </span>
                                  </div>
                                ) : null}
                              </div>
                            </button>
                          </Tooltip>
                        );
                      })}
                    </div>

                    {/* Painel de detalhes do dia selecionado */}
                    {!modoTroca && diaSelecionadoInfo?.info && (
                      <div
                        data-tour="minha-escala-detalhe"
                        className="mt-2 rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/50"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="space-y-1">
                            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              Detalhes do dia selecionado
                            </p>
                            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                              {
                                DIAS_SEMANA_CABECALHO[
                                  new Date(
                                    diaSelecionadoInfo.year,
                                    diaSelecionadoInfo.monthIndex,
                                    diaSelecionadoInfo.day
                                  ).getDay()
                                ].full
                              }
                              , {pad2(diaSelecionadoInfo.day)} de{" "}
                              {MESES_PT[diaSelecionadoInfo.monthIndex]} de{" "}
                              {diaSelecionadoInfo.year}
                            </h3>
                            {diaSelecionadoInfo.info.escala ? (
                              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                                Escala:{" "}
                                <span className="font-medium text-zinc-900 dark:text-zinc-200">
                                  {diaSelecionadoInfo.info.escala.nome}
                                </span>{" "}
                                ({diaSelecionadoInfo.info.escala.tipo}) •{" "}
                                {diaSelecionadoInfo.info.escala.diretoria}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                                getStatusStyles(diaSelecionadoInfo.info.status)
                                  .badge
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  getStatusStyles(
                                    diaSelecionadoInfo.info.status
                                  ).dot
                                }`}
                              />
                              {diaSelecionadoInfo.info.label}
                            </span>

                            {diaSelecionadoInfo.info.status === "feriado" &&
                            diaSelecionadoInfo.info.feriado ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-zinc-950 dark:text-rose-300">
                                <Flag className="h-3.5 w-3.5" />
                                {diaSelecionadoInfo.info.feriado.type ===
                                "state"
                                  ? `Feriado estadual (${
                                      diaSelecionadoInfo.info.feriado.state ||
                                      "SP"
                                    })`
                                  : "Feriado nacional"}{" "}
                                • Sem expediente (5x2)
                              </span>
                            ) : null}

                            {previsaoPagamento &&
                              diaSelecionadoInfo.dateKey ===
                                previsaoPagamento.dateKey && (
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/35 bg-teal-500/15 px-3 py-1.5 text-xs font-semibold text-teal-800 dark:border-teal-500/35 dark:bg-teal-500/20 dark:text-teal-300">
                                  <Banknote className="h-3.5 w-3.5" />
                                  {previsaoPagamento.adiantado
                                    ? `Previsão de pagamento (adiantado de ${pad2(
                                        previsaoPagamento.quintoDiaUtilDay
                                      )}/${pad2(
                                        previsaoPagamento.monthIndex + 1
                                      )})`
                                    : "Previsão de pagamento (5º dia útil)"}
                                </span>
                              )}

                            {diaSelecionadoInfo.info.horario ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200">
                                <Clock className="h-3.5 w-3.5 text-zinc-500" />
                                {diaSelecionadoInfo.info.horario}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            </>
          )}
        </>
      )}

      {/* Tooltip / Menu de contexto (botão direito) para entrar no modo de troca */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {contextMenuDia && (
              <motion.div
                ref={contextMenuRef}
                role="menu"
                aria-label="Ações da data selecionada"
                initial={{ opacity: 0, scale: 0.95, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -4 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                style={{
                  position: "fixed",
                  top: contextMenuDia.y,
                  left: contextMenuDia.x,
                }}
                className="z-[100] w-60 rounded-xl border border-zinc-200 bg-white/95 p-1.5 shadow-xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {pad2(contextMenuDia.cell.day)}/
                  {pad2(contextMenuDia.cell.monthIndex + 1)} •{" "}
                  {contextMenuDia.cell.info?.shortLabel}
                </div>

                <button
                  type="button"
                  role="menuitem"
                  disabled={!podeSolicitarTrocas}
                  onClick={() =>
                    iniciarModoTrocaPeloDia(
                      contextMenuDia.cell,
                      contextMenuDia.acao
                    )
                  }
                  className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    podeSolicitarTrocas
                      ? "text-zinc-900 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-900"
                      : "cursor-not-allowed opacity-55 text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300" />
                  <span className="flex flex-col">
                    <span className="text-xs font-semibold leading-tight">
                      {contextMenuDia.acao.titulo}
                    </span>
                    <span className="mt-0.5 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                      {podeSolicitarTrocas
                        ? contextMenuDia.acao.subtitulo
                        : "Requer permissão 'solicitar_trocas_wfm'"}
                    </span>
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
