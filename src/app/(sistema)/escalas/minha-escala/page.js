"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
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
  Layers,
  Sun,
  Moon,
  ArrowLeftRight,
  CheckCircle2,
  XCircle,
  Users,
  Send,
  Loader2,
  ShieldAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  STATUS_TROCA_LABELS,
  avaliarDiaNaEscala,
  formatDateBr,
  formatHorario,
  getMatchingVinculo,
  getTrocaStatusBadgeClass,
  isTurnoNoturno12x36,
  isoToLocalDateKey,
  pad2,
  parseDateParts,
  resolverEscalaParaData,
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
  escalas,
  selectedEscalaId,
  year,
  monthIndex,
  day,
  trocas,
  userUid
) {
  const dateKey = toDateKey(year, monthIndex, day);

  let baseInfo = null;

  if (selectedEscalaId !== "auto") {
    const escala = escalas.find((e) => e.id === selectedEscalaId);
    if (!escala) {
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
      const vinculo = getMatchingVinculo(escala, dateKey);
      baseInfo = vinculo
        ? {
            dateKey,
            ...avaliarDiaNaEscala(escala, year, monthIndex, day),
            vinculo,
          }
        : {
            dateKey,
            status: "fora_vinculo",
            label: "Fora do período de vínculo",
            shortLabel: "Sem vínculo",
            horario: "",
            escala,
            vinculo: null,
          };
    }
  } else {
    for (const escala of escalas) {
      const vinculo = getMatchingVinculo(escala, dateKey);
      if (vinculo) {
        baseInfo = {
          dateKey,
          ...avaliarDiaNaEscala(escala, year, monthIndex, day),
          vinculo,
        };
        break;
      }
    }
    if (!baseInfo) {
      baseInfo = {
        dateKey,
        status: "fora_vinculo",
        label: "Sem vínculo ativo nesta data",
        shortLabel: "Sem vínculo",
        horario: "",
        escala: null,
        vinculo: null,
      };
    }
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

    // Troca aprovada reflete no status do dia
    if (t.tipo === "5x2" && t.solicitanteId === userUid) {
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
            status: trabalhoStatus,
            label: trabalhoLabel,
            shortLabel: trabalhoShort,
            horario,
            swapBadge: "Troca",
          };
        } else if (dateKey === colKey) {
          resolved = {
            ...resolved,
            status: "folga",
            label: "Folga (Troca aprovada)",
            shortLabel: "Folga",
            horario: "",
            swapBadge: "Troca",
          };
        }
      } else if (t.solicitadoId === userUid) {
        if (dateKey === colKey) {
          resolved = {
            ...resolved,
            status: trabalhoStatus,
            label: trabalhoLabel,
            shortLabel: trabalhoShort,
            horario,
            swapBadge: "Troca",
          };
        } else if (dateKey === solKey) {
          resolved = {
            ...resolved,
            status: "folga",
            label: "Folga (Troca aprovada)",
            shortLabel: "Folga",
            horario: "",
            swapBadge: "Troca",
          };
        }
      }
    }
  }

  return resolved;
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
  const [selectedEscalaId, setSelectedEscalaId] = useState("auto");

  const [currentYear, setCurrentYear] = useState(() => hoje.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(() => hoje.getMonth());
  const [selectedDayKey, setSelectedDayKey] = useState(() => hojeKey);

  // Estados da Sheet de Nova Solicitação de Troca
  const [sheetTrocaOpen, setSheetTrocaOpen] = useState(false);
  const [novaDataOrigem, setNovaDataOrigem] = useState("");
  const [novaDataDestino, setNovaDataDestino] = useState("");
  const [novoColegaId, setNovoColegaId] = useState("");
  const [submittingTroca, setSubmittingTroca] = useState(false);

  // Estados da Sheet de Resposta do Colega Solicitado (12x36)
  const [trocaParaResponder, setTrocaParaResponder] = useState(null);
  const [respostaDataColega, setRespostaDataColega] = useState("");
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
    setSelectedEscalaId((prev) => {
      if (prev === "auto") return "auto";
      return list.some((e) => e.id === prev) ? prev : "auto";
    });
  }, []);

  const carregarMinhaEscala = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchMinhaEscala(apiFetch);
      aplicarDados(data);
    } catch (err) {
      toast.error(err?.message || "Erro de comunicação ao buscar sua escala.");
    } finally {
      setRefreshing(false);
    }
  }, [aplicarDados, apiFetch]);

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

  const escalaPrincipal = useMemo(() => {
    if (escalas.length === 0) return null;
    if (selectedEscalaId !== "auto") {
      return escalas.find((e) => e.id === selectedEscalaId) || escalas[0];
    }
    return escalas.find((e) => e.ativoNaEscala) || escalas[0];
  }, [escalas, selectedEscalaId]);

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
        escalas,
        selectedEscalaId,
        currentYear,
        currentMonth,
        day,
        trocas,
        usuario?.uid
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
    escalas,
    selectedEscalaId,
    currentYear,
    currentMonth,
    trocas,
    usuario?.uid,
  ]);

  const resumoMensal = useMemo(() => {
    let presencial = 0;
    let homeOffice = 0;
    let trabalho12x36Dia = 0;
    let trabalho12x36Noite = 0;
    let folga = 0;
    let foraVinculo = 0;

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
    setCurrentYear(hoje.getFullYear());
    setCurrentMonth(hoje.getMonth());
    setSelectedDayKey(hojeKey);
  };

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
            c.info?.status === "home_office")
      ),
    [calendarioMes]
  );

  // Avalia a data selecionada no formulário de nova troca
  const avaliacaoNovaOrigem = useMemo(() => {
    if (!parseDateParts(novaDataOrigem)) return null;
    const lista =
      selectedEscalaId !== "auto"
        ? escalas.filter((e) => e.id === selectedEscalaId)
        : escalas;
    return resolverEscalaParaData(lista.length > 0 ? lista : escalas, novaDataOrigem);
  }, [novaDataOrigem, escalas, selectedEscalaId]);

  // Sugestões rápidas do mês visível para facilitar seleção no formulário
  const sugestoesOrigemMes = useMemo(() => {
    return calendarioMes
      .filter((c) => {
        if (!c.isCurrentMonth || !c.info?.escala) return false;
        if (c.info.escala.tipo === "12x36") return c.info.status === "folga";
        if (c.info.escala.tipo === "5x2") return c.info.status === "home_office";
        return false;
      })
      .map((c) => ({
        dateKey: c.dateKey,
        label: `${pad2(c.day)}/${pad2(c.monthIndex + 1)}`,
        tipo: c.info.escala.tipo,
      }));
  }, [calendarioMes]);

  const sugestoesDestino5x2Mes = useMemo(() => {
    return calendarioMes
      .filter(
        (c) =>
          c.isCurrentMonth &&
          c.info?.escala?.tipo === "5x2" &&
          c.info.status === "presencial" &&
          c.dateKey !== novaDataOrigem
      )
      .map((c) => ({
        dateKey: c.dateKey,
        label: `${pad2(c.day)}/${pad2(c.monthIndex + 1)}`,
      }));
  }, [calendarioMes, novaDataOrigem]);

  // Sugestões de folga 12x36 para o colega responder solicitação recebida
  const sugestoesFolgaColegaMes = useMemo(() => {
    if (!trocaParaResponder) return [];
    const solKey = isoToLocalDateKey(trocaParaResponder.dataFolgaSolicitante);
    return calendarioMes
      .filter(
        (c) =>
          c.isCurrentMonth &&
          c.info?.escala?.tipo === "12x36" &&
          c.info.status === "folga" &&
          c.dateKey !== solKey
      )
      .map((c) => ({
        dateKey: c.dateKey,
        label: `${pad2(c.day)}/${pad2(c.monthIndex + 1)}`,
      }));
  }, [calendarioMes, trocaParaResponder]);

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

  const abrirSheetNovaTroca = (dataPreSelecionada = "") => {
    if (!podeSolicitarTrocas) {
      toast.error("Ação bloqueada", {
        description:
          "Você precisa da permissão 'solicitar_trocas_wfm' para solicitar trocas.",
      });
      return;
    }
    setNovaDataOrigem(dataPreSelecionada || sugestoesOrigemMes[0]?.dateKey || "");
    setNovaDataDestino("");
    setNovoColegaId("");
    setSheetTrocaOpen(true);
  };

  const handleCriarTroca = async (e) => {
    e.preventDefault();
    if (!podeSolicitarTrocas) return;

    if (!novaDataOrigem) {
      toast.warning("Selecione a data para a solicitação.");
      return;
    }

    const tipoEscala = avaliacaoNovaOrigem?.escala?.tipo;
    if (!avaliacaoNovaOrigem?.escala) {
      toast.error("Nenhuma escala ativa encontrada para esta data.");
      return;
    }

    if (tipoEscala === "12x36") {
      if (avaliacaoNovaOrigem.status !== "folga") {
        toast.warning("Na escala 12x36, selecione um dia de Folga.");
        return;
      }
      if (!novoColegaId) {
        toast.warning("Selecione o funcionário para realizar a troca.");
        return;
      }
    } else if (tipoEscala === "5x2") {
      if (avaliacaoNovaOrigem.status !== "home_office") {
        toast.warning("Na escala 5x2, selecione um dia de Home Office.");
        return;
      }
      if (!novaDataDestino) {
        toast.warning("Selecione o novo dia desejado para Home Office.");
        return;
      }
    }

    setSubmittingTroca(true);
    try {
      const res = await apiFetch("/api/escalas/trocas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataFolgaSolicitante: novaDataOrigem,
          dataFolgaColega: tipoEscala === "5x2" ? novaDataDestino : "",
          solicitadoId: tipoEscala === "12x36" ? novoColegaId : "",
          escalaId: avaliacaoNovaOrigem.escala.id,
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
        tipoEscala === "5x2"
          ? "Solicitação enviada para o supervisor"
          : "Solicitação enviada para o colega",
        {
          description:
            tipoEscala === "5x2"
              ? "Sua solicitação de troca de Home Office aguarda aprovação."
              : "Aguarde o colega escolher a folga dele na troca.",
        }
      );
      setSheetTrocaOpen(false);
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

  const handleEnviarRespostaColega = async (e) => {
    e.preventDefault();
    if (!trocaParaResponder) return;
    if (!respostaDataColega) {
      toast.warning("Selecione o seu dia de folga para a troca.");
      return;
    }

    const ok = await executarAcaoTroca(
      trocaParaResponder.id,
      "responder_solicitado",
      { dataFolgaColega: respostaDataColega }
    );

    if (ok) {
      toast.success("Proposta enviada ao solicitante", {
        description:
          "Agora o colega solicitante irá confirmar se concorda com as datas.",
      });
      setTrocaParaResponder(null);
      setRespostaDataColega("");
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
      if (trocaParaResponder?.id === troca.id) {
        setTrocaParaResponder(null);
      }
    }
  };

  const diaSelecionadoPermiteTroca = useMemo(() => {
    const info = diaSelecionadoInfo?.info;
    if (!info?.escala || !podeSolicitarTrocas) return false;
    if (info.escala.tipo === "12x36") return info.status === "folga";
    if (info.escala.tipo === "5x2") return info.status === "home_office";
    return false;
  }, [diaSelecionadoInfo, podeSolicitarTrocas]);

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

          {!loading && escalas.length > 0 && (
            <Button
              type="button"
              onClick={() => abrirSheetNovaTroca("")}
              disabled={!podeSolicitarTrocas}
              title={
                !podeSolicitarTrocas
                  ? "Necessária permissão 'solicitar_trocas_wfm'"
                  : "Solicitar troca de folga ou home office"
              }
              className={
                !podeSolicitarTrocas
                  ? "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                  : ""
              }
            >
              <ArrowLeftRight className="h-4 w-4" />
              Solicitar Troca
            </Button>
          )}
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
                            solicitou trocar a folga do dia{" "}
                            <span className="font-semibold">
                              {formatDateBr(t.dataFolgaSolicitante)}
                            </span>{" "}
                            com você. Escolha qual dia de folga seu deseja
                            trocar.
                          </p>
                        ) : (
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            <span className="font-semibold">
                              {t.solicitadoNome}
                            </span>{" "}
                            selecionou a folga do dia{" "}
                            <span className="font-semibold">
                              {formatDateBr(t.dataFolgaColega)}
                            </span>{" "}
                            em troca da sua folga de{" "}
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
                            onClick={() => {
                              setTrocaParaResponder(t);
                              setRespostaDataColega("");
                            }}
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

          {escalas.length === 0 ? (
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
                    Seu usuário ainda não está registrado em nenhuma escala de
                    trabalho. Caso acredite que isso seja um engano, entre em
                    contato com a gerência da sua diretoria.
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          ) : (
            <>
              {/* Seletor quando houver mais de uma escala vinculada */}
              {escalas.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    <Layers className="h-3.5 w-3.5" />
                    Escalas vinculadas:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedEscalaId("auto")}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      selectedEscalaId === "auto"
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    }`}
                  >
                    Visão automática (por vínculo)
                  </button>
                  {escalas.map((esc) => (
                    <button
                      key={esc.id}
                      type="button"
                      onClick={() => setSelectedEscalaId(esc.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selectedEscalaId === esc.id
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      }`}
                    >
                      <span>{esc.nome}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          esc.ativoNaEscala
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-zinc-500/20 text-zinc-500 dark:text-zinc-400"
                        }`}
                      >
                        {esc.tipo}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Resumo da escala e indicadores do mês */}
              <motion.div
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
                          {selectedEscalaId === "auto" && escalas.length > 1
                            ? "Escala principal"
                            : "Escala selecionada"}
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
                </div>
              </motion.div>

              {/* Calendário Mensal */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28 }}
              >
                <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950">
                  <CardHeader className="gap-4 border-b border-zinc-100 pb-4 dark:border-zinc-800/80 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="text-xl capitalize text-zinc-900 dark:text-zinc-50">
                        {MESES_PT[currentMonth]} de {currentYear}
                      </CardTitle>
                      <CardDescription>
                        Clique em um dia para visualizar detalhes do turno ou
                        solicitar troca.
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navegarMes(-1)}
                        aria-label="Mês anterior"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={irParaHoje}>
                        Hoje
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navegarMes(1)}
                        aria-label="Próximo mês"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 p-3 sm:p-6">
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
                        const styles = getStatusStyles(info.status);
                        const StatusIcon = styles.Icon;
                        const isToday = cell.dateKey === hojeKey;
                        const isSelected = cell.dateKey === selectedDayKey;

                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            onClick={() => setSelectedDayKey(cell.dateKey)}
                            className={`group flex min-h-[70px] flex-col justify-between rounded-xl border p-1.5 text-left transition-all sm:min-h-[104px] sm:p-2.5 ${
                              styles.cell
                            } ${
                              isSelected
                                ? "ring-2 ring-zinc-900 ring-offset-1 ring-offset-white dark:ring-zinc-100 dark:ring-offset-zinc-950"
                                : ""
                            }`}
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
                              <div className="flex items-center gap-1">
                                {info.swapBadge && (
                                  <span className="hidden rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 sm:inline-block">
                                    Troca
                                  </span>
                                )}
                                {!info.swapBadge && info.pendingTroca && (
                                  <span
                                    title="Solicitação de troca em andamento"
                                    className="h-2 w-2 rounded-full bg-amber-500"
                                  />
                                )}
                                {isToday && (
                                  <span className="hidden rounded bg-zinc-900/10 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-900 dark:bg-zinc-100/15 dark:text-zinc-100 sm:inline-block">
                                    Hoje
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="mt-1.5 space-y-1">
                              <div
                                className={`inline-flex w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium sm:text-[11px] ${styles.badge}`}
                              >
                                <StatusIcon className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {info.shortLabel}
                                </span>
                              </div>

                              {info.horario ? (
                                <div className="hidden items-center gap-1 truncate text-[11px] font-medium text-zinc-600 dark:text-zinc-400 sm:flex">
                                  <Clock className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {info.horario}
                                  </span>
                                </div>
                              ) : null}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Painel de detalhes do dia selecionado */}
                    {diaSelecionadoInfo?.info && (
                      <div className="mt-2 rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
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

                            {diaSelecionadoInfo.info.horario ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200">
                                <Clock className="h-3.5 w-3.5 text-zinc-500" />
                                {diaSelecionadoInfo.info.horario}
                              </span>
                            ) : null}

                            {diaSelecionadoPermiteTroca && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  abrirSheetNovaTroca(
                                    diaSelecionadoInfo.dateKey
                                  )
                                }
                              >
                                <ArrowLeftRight className="h-3.5 w-3.5" />
                                {diaSelecionadoInfo.info.escala.tipo === "5x2"
                                  ? "Trocar Home Office"
                                  : "Solicitar troca desta folga"}
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            </>
          )}

          {/* Histórico de Solicitações de Troca (WFM) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950">
              <CardHeader className="pb-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-lg flex items-center gap-2 text-zinc-900 dark:text-zinc-50">
                      <ArrowLeftRight className="h-5 w-5 text-zinc-600 dark:text-zinc-400" />
                      Minhas Solicitações de Troca
                    </CardTitle>
                    <CardDescription>
                      Acompanhe trocas de folga (12x36) e trocas de Home Office
                      (5x2) em andamento ou finalizadas.
                    </CardDescription>
                  </div>
                  {!podeSolicitarTrocas && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Permissão &lsquo;solicitar_trocas_wfm&rsquo; não habilitada
                    </span>
                  )}
                </div>
              </CardHeader>

              <CardContent className="pt-0">
                {trocas.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-10 text-center dark:border-zinc-800">
                    <ArrowLeftRight className="mb-2 h-7 w-7 text-zinc-400" />
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Nenhuma solicitação de troca registrada
                    </p>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Quando houver solicitações enviadas ou recebidas, elas
                      aparecerão aqui.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80">
                    <Table>
                      <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                        <TableRow>
                          <TableHead>Tipo</TableHead>
                          <TableHead>Envolvidos</TableHead>
                          <TableHead>Datas da Troca</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Supervisor</TableHead>
                          <TableHead className="text-right">Ações</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {trocas.map((t) => {
                          const souSolicitante =
                            t.solicitanteId === usuario?.uid;
                          const souSolicitado =
                            t.solicitadoId === usuario?.uid;
                          const isBusy = processingTrocaId === t.id;
                          const podeCancelar =
                            (souSolicitante || souSolicitado) &&
                            t.status !== "aprovado" &&
                            t.status !== "cancelado";

                          return (
                            <TableRow key={t.id}>
                              <TableCell className="align-top">
                                <div className="space-y-1">
                                  <span className="inline-flex rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                                    {t.tipo}
                                  </span>
                                  {t.escalaNome && (
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                      {t.escalaNome}
                                    </p>
                                  )}
                                </div>
                              </TableCell>

                              <TableCell className="align-top text-xs">
                                {t.tipo === "5x2" ? (
                                  <div className="space-y-0.5">
                                    <p className="font-medium text-zinc-900 dark:text-zinc-100">
                                      {t.solicitanteNome}
                                    </p>
                                    <p className="text-zinc-500 dark:text-zinc-400">
                                      Troca de Home Office
                                    </p>
                                  </div>
                                ) : (
                                  <div className="space-y-0.5">
                                    <p className="font-medium text-zinc-900 dark:text-zinc-100">
                                      {t.solicitanteNome}{" "}
                                      {souSolicitante && (
                                        <span className="text-zinc-500">
                                          (Você)
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-zinc-500 dark:text-zinc-400">
                                      Com: {t.solicitadoNome || "—"}{" "}
                                      {souSolicitado && "(Você)"}
                                    </p>
                                  </div>
                                )}
                              </TableCell>

                              <TableCell className="align-top text-xs">
                                {t.tipo === "5x2" ? (
                                  <div className="space-y-0.5">
                                    <p className="text-zinc-700 dark:text-zinc-300">
                                      HO atual:{" "}
                                      <strong className="font-medium">
                                        {formatDateBr(t.dataFolgaSolicitante)}
                                      </strong>
                                    </p>
                                    <p className="text-sky-700 dark:text-sky-300">
                                      Novo HO:{" "}
                                      <strong className="font-medium">
                                        {formatDateBr(t.dataFolgaColega)}
                                      </strong>
                                    </p>
                                  </div>
                                ) : (
                                  <div className="space-y-0.5">
                                    <p className="text-zinc-700 dark:text-zinc-300">
                                      Folga solicitante:{" "}
                                      <strong className="font-medium">
                                        {formatDateBr(t.dataFolgaSolicitante)}
                                      </strong>
                                    </p>
                                    <p className="text-zinc-700 dark:text-zinc-300">
                                      Folga colega:{" "}
                                      <strong className="font-medium">
                                        {t.dataFolgaColega
                                          ? formatDateBr(t.dataFolgaColega)
                                          : "A definir"}
                                      </strong>
                                    </p>
                                  </div>
                                )}
                              </TableCell>

                              <TableCell className="align-top">
                                <span
                                  className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${getTrocaStatusBadgeClass(
                                    t.status
                                  )}`}
                                >
                                  {STATUS_TROCA_LABELS[t.status] || t.status}
                                </span>
                              </TableCell>

                              <TableCell className="align-top text-xs text-zinc-600 dark:text-zinc-400">
                                {t.aprovadoPorNome ? (
                                  <div>
                                    <p className="font-medium text-zinc-800 dark:text-zinc-200">
                                      {t.aprovadoPorNome}
                                    </p>
                                    <p>{formatDateBr(t.aprovadoEm)}</p>
                                  </div>
                                ) : (
                                  "—"
                                )}
                              </TableCell>

                              <TableCell className="align-top text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {t.status === "aguardando solicitado" &&
                                    souSolicitado && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled={isBusy}
                                        onClick={() => {
                                          setTrocaParaResponder(t);
                                          setRespostaDataColega("");
                                        }}
                                      >
                                        Responder
                                      </Button>
                                    )}

                                  {t.status === "aguardando solicitante" &&
                                    souSolicitante && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled={
                                          isBusy || !podeSolicitarTrocas
                                        }
                                        onClick={() =>
                                          handleConfirmarSolicitante(t)
                                        }
                                      >
                                        {isBusy ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <CheckCircle2 className="h-3.5 w-3.5" />
                                        )}
                                        Concordar
                                      </Button>
                                    )}

                                  {podeCancelar && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      disabled={isBusy}
                                      onClick={() => handleCancelarTroca(t)}
                                    >
                                      Cancelar
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </>
      )}

      {/* Sheet: Solicitar Nova Troca */}
      <Sheet open={sheetTrocaOpen} onOpenChange={setSheetTrocaOpen}>
        <SheetContent onClose={() => setSheetTrocaOpen(false)}>
          <form
            onSubmit={handleCriarTroca}
            className="flex h-full flex-col justify-between"
          >
            <div className="space-y-6">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <ArrowLeftRight className="h-5 w-5" />
                  Solicitar Troca de Escala
                </SheetTitle>
                <SheetDescription>
                  No regime 12x36 você escolhe sua folga e o colega do grupo{" "}
                  <code className="font-mono text-xs">trocaCom</code>. No 5x2,
                  você solicita a troca do dia de Home Office direto para o
                  supervisor.
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-5">
                {/* Seleção da data de origem */}
                <div className="space-y-2">
                  <Label htmlFor="troca-data-origem">
                    {avaliacaoNovaOrigem?.escala?.tipo === "5x2"
                      ? "Dia de Home Office que deseja trocar"
                      : "Seu dia de folga (ou Home Office no 5x2)"}
                  </Label>
                  <Input
                    id="troca-data-origem"
                    type="date"
                    value={novaDataOrigem}
                    onChange={(e) => {
                      setNovaDataOrigem(e.target.value);
                      setNovaDataDestino("");
                    }}
                    required
                  />

                  {sugestoesOrigemMes.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Sugestões em {MESES_PT[currentMonth]}:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {sugestoesOrigemMes.slice(0, 10).map((s) => (
                          <button
                            key={s.dateKey}
                            type="button"
                            onClick={() => {
                              setNovaDataOrigem(s.dateKey);
                              setNovaDataDestino("");
                            }}
                            className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                              novaDataOrigem === s.dateKey
                                ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                                : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {novaDataOrigem && avaliacaoNovaOrigem && (
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
                      {avaliacaoNovaOrigem.escala ? (
                        <p className="text-zinc-700 dark:text-zinc-300">
                          Escala:{" "}
                          <strong>{avaliacaoNovaOrigem.escala.nome}</strong> (
                          {avaliacaoNovaOrigem.escala.tipo}) • Status neste dia:{" "}
                          <strong>{avaliacaoNovaOrigem.label}</strong>
                        </p>
                      ) : (
                        <p className="text-amber-700 dark:text-amber-300">
                          Você não possui vínculo ativo nesta data.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Campos específicos 12x36 */}
                {avaliacaoNovaOrigem?.escala?.tipo === "12x36" && (
                  <div className="space-y-2">
                    <Label htmlFor="troca-colega">
                      Funcionário para trocar (trocaCom)
                    </Label>
                    {opcoesColegasTroca.length === 0 ? (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
                        Nenhum colaborador configurado no mapa{" "}
                        <code className="font-mono">trocaCom</code> do seu
                        usuário. Solicite à gerência a liberação dos colegas
                        elegíveis.
                      </div>
                    ) : (
                      <SearchableSelect
                        id="troca-colega"
                        value={novoColegaId}
                        onValueChange={setNovoColegaId}
                        options={opcoesColegasTroca}
                        icon={Users}
                        placeholder="Selecione o colega..."
                        searchPlaceholder="Buscar colaborador pelo nome..."
                        emptyMessage="Nenhum colega disponível."
                      />
                    )}
                  </div>
                )}

                {/* Campos específicos 5x2 */}
                {avaliacaoNovaOrigem?.escala?.tipo === "5x2" && (
                  <div className="space-y-2">
                    <Label htmlFor="troca-data-destino">
                      Novo dia desejado para Home Office
                    </Label>
                    <Input
                      id="troca-data-destino"
                      type="date"
                      value={novaDataDestino}
                      onChange={(e) => setNovaDataDestino(e.target.value)}
                      required
                    />

                    {sugestoesDestino5x2Mes.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          Dias presenciais disponíveis em{" "}
                          {MESES_PT[currentMonth]}:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {sugestoesDestino5x2Mes.slice(0, 12).map((s) => (
                            <button
                              key={s.dateKey}
                              type="button"
                              onClick={() => setNovaDataDestino(s.dateKey)}
                              className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                                novaDataDestino === s.dateKey
                                  ? "border-sky-600 bg-sky-600 text-white"
                                  : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                              }`}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-800 dark:text-sky-300">
                      Na escala 5x2 a troca de Home Office não passa por outro
                      funcionário: ela é enviada diretamente para aprovação do
                      supervisor.
                    </div>
                  </div>
                )}
              </div>
            </div>

            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetTrocaOpen(false)}
                disabled={submittingTroca}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={submittingTroca}>
                {submittingTroca ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Enviar Solicitação
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Sheet: Colega Solicitado Escolhe Sua Folga (12x36) */}
      <Sheet
        open={Boolean(trocaParaResponder)}
        onOpenChange={(open) => {
          if (!open) setTrocaParaResponder(null);
        }}
      >
        <SheetContent onClose={() => setTrocaParaResponder(null)}>
          {trocaParaResponder && (
            <form
              onSubmit={handleEnviarRespostaColega}
              className="flex h-full flex-col justify-between"
            >
              <div className="space-y-6">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <CalendarCheck2 className="h-5 w-5" />
                    Responder Solicitação de Troca
                  </SheetTitle>
                  <SheetDescription>
                    Escolha o seu dia de folga que entrará na troca com{" "}
                    <strong>{trocaParaResponder.solicitanteNome}</strong>.
                  </SheetDescription>
                </SheetHeader>

                <div className="space-y-4">
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm space-y-1.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                    <p className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Resumo da solicitação recebida
                    </p>
                    <p className="text-zinc-800 dark:text-zinc-200">
                      Solicitante:{" "}
                      <strong>{trocaParaResponder.solicitanteNome}</strong>
                    </p>
                    <p className="text-zinc-800 dark:text-zinc-200">
                      Folga oferecida pelo solicitante:{" "}
                      <strong>
                        {formatDateBr(trocaParaResponder.dataFolgaSolicitante)}
                      </strong>
                    </p>
                    {trocaParaResponder.escalaNome && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Escala: {trocaParaResponder.escalaNome} (
                        {trocaParaResponder.tipo})
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="resposta-folga-colega">
                      Selecione o seu dia de folga para trocar
                    </Label>
                    <Input
                      id="resposta-folga-colega"
                      type="date"
                      value={respostaDataColega}
                      onChange={(e) => setRespostaDataColega(e.target.value)}
                      required
                    />

                    {sugestoesFolgaColegaMes.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          Suas folgas em {MESES_PT[currentMonth]}:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {sugestoesFolgaColegaMes.slice(0, 12).map((s) => (
                            <button
                              key={s.dateKey}
                              type="button"
                              onClick={() => setRespostaDataColega(s.dateKey)}
                              className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                                respostaDataColega === s.dateKey
                                  ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                                  : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                              }`}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <SheetFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleCancelarTroca(trocaParaResponder)}
                  disabled={processingTrocaId === trocaParaResponder.id}
                >
                  <XCircle className="h-4 w-4" />
                  Recusar Solicitação
                </Button>
                <Button
                  type="submit"
                  disabled={processingTrocaId === trocaParaResponder.id}
                >
                  {processingTrocaId === trocaParaResponder.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Enviar Proposta
                </Button>
              </SheetFooter>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
