"use client";

import { useState, useMemo } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flag,
  Home,
  Info,
  Loader2,
  Moon,
  Sun,
  Users,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
  toDateKey,
} from "@/lib/escalas-utils";

const DIAS_SEMANA_HEADER = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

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

function isTrabalho12x36(status) {
  return status === "trabalho_12x36_dia" || status === "trabalho_12x36_noite";
}

function getInitialYearMonth(troca) {
  const solKey = isoToLocalDateKey(troca?.dataFolgaSolicitante);
  const parts = parseDateParts(solKey);
  if (parts) {
    return { year: parts.year, monthIndex: parts.monthIndex };
  }
  const mesMatch = /^(\d{4})-(\d{2})$/.exec(troca?.mesReferencia || "");
  if (mesMatch) {
    return { year: Number(mesMatch[1]), monthIndex: Number(mesMatch[2]) - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

function resolverDiaColaborador({
  escalas,
  userUid,
  year,
  monthIndex,
  day,
  trocasAprovadas,
  feriadosMap,
}) {
  const dateKey = toDateKey(year, monthIndex, day);

  let baseInfo = null;
  for (const escala of escalas || []) {
    const vinculo = getMatchingVinculo(escala, dateKey);
    if (vinculo) {
      baseInfo = {
        dateKey,
        ...avaliarDiaNaEscala(escala, year, monthIndex, day, feriadosMap),
        vinculo,
      };
      break;
    }
  }

  if (!baseInfo) {
    baseInfo = {
      dateKey,
      status: "fora_vinculo",
      label: "Sem vínculo ativo",
      shortLabel: "Sem vínculo",
      horario: "",
      escala: null,
      vinculo: null,
    };
  }

  if (!userUid || !Array.isArray(trocasAprovadas) || trocasAprovadas.length === 0) {
    return baseInfo;
  }

  let resolved = { ...baseInfo };

  for (const t of trocasAprovadas) {
    if (t.status !== "aprovado") continue;
    const solKey = isoToLocalDateKey(t.dataFolgaSolicitante);
    const colKey = isoToLocalDateKey(t.dataFolgaColega);
    if (solKey !== dateKey && colKey !== dateKey) continue;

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
          shortLabel: "Presencial",
          label: "Presencial (Troca aprovada)",
          horario,
        };
      } else if (dateKey === colKey) {
        resolved = {
          ...resolved,
          status: "home_office",
          shortLabel: "Home Office",
          label: "Home Office (Troca aprovada)",
          horario,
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

      if (t.solicitanteId === userUid) {
        if (dateKey === solKey) {
          resolved = {
            ...resolved,
            status: "folga",
            shortLabel: "Folga",
            label: "Folga (Troca aprovada)",
            horario: "",
          };
        } else if (dateKey === colKey) {
          resolved = {
            ...resolved,
            status: trabalhoStatus,
            shortLabel: trabalhoShort,
            label: noturno
              ? "Plantão Noturno (Troca)"
              : "Plantão Diurno (Troca)",
            horario,
          };
        }
      } else if (t.solicitadoId === userUid) {
        if (dateKey === colKey) {
          resolved = {
            ...resolved,
            status: "folga",
            shortLabel: "Folga",
            label: "Folga (Troca aprovada)",
            horario: "",
          };
        } else if (dateKey === solKey) {
          resolved = {
            ...resolved,
            status: trabalhoStatus,
            shortLabel: trabalhoShort,
            label: noturno
              ? "Plantão Noturno (Troca)"
              : "Plantão Diurno (Troca)",
            horario,
          };
        }
      }
    }
  }

  return resolved;
}

function aplicarSimulacaoTroca(info, troca, userUid, aplicarDepois) {
  if (!info || !troca) return { ...info, isTargetDay: false, changeTag: null };

  const solKey = isoToLocalDateKey(troca.dataFolgaSolicitante);
  const colKey = isoToLocalDateKey(troca.dataFolgaColega);
  const { dateKey } = info;

  const isTargetDay =
    (troca.tipo === "5x2" &&
      troca.solicitanteId === userUid &&
      (dateKey === solKey || dateKey === colKey)) ||
    (troca.tipo === "12x36" &&
      (troca.solicitanteId === userUid || troca.solicitadoId === userUid) &&
      (dateKey === solKey || (Boolean(colKey) && dateKey === colKey)));

  if (!isTargetDay) {
    return { ...info, isTargetDay: false, changeTag: null };
  }

  if (!aplicarDepois) {
    return {
      ...info,
      isTargetDay: true,
      changeTag: {
        text: "Afetado",
        cls: "bg-zinc-900/80 text-white dark:bg-zinc-100 dark:text-zinc-950",
      },
    };
  }

  if (troca.tipo === "5x2" && troca.solicitanteId === userUid) {
    const horario =
      info.horario || formatHorario(info.escala?.entrada, info.escala?.saida);
    if (dateKey === solKey) {
      return {
        ...info,
        status: "presencial",
        shortLabel: "Presencial",
        label: "Presencial (Após troca)",
        horario,
        isTargetDay: true,
        anteriorShort: info.shortLabel,
        changeType: "vira_presencial",
        changeTag: {
          text: "Presencial",
          cls: "bg-amber-500 text-zinc-950 dark:bg-amber-400 dark:text-zinc-950",
        },
      };
    }
    if (dateKey === colKey) {
      return {
        ...info,
        status: "home_office",
        shortLabel: "Home Office",
        label: "Home Office (Após troca)",
        horario,
        isTargetDay: true,
        anteriorShort: info.shortLabel,
        changeType: "vira_ho",
        changeTag: {
          text: "Novo HO",
          cls: "bg-sky-600 text-white dark:bg-sky-500 dark:text-zinc-950",
        },
      };
    }
  }

  if (troca.tipo === "12x36") {
    const horario =
      info.horario ||
      troca.escalaHorario ||
      formatHorario(info.escala?.entrada, info.escala?.saida);
    const noturno = isTurnoNoturno12x36(info.escala?.entrada);
    const trabalhoStatus = noturno
      ? "trabalho_12x36_noite"
      : "trabalho_12x36_dia";
    const trabalhoShort = noturno ? "Noturno" : "Diurno";

    const viraFolga =
      (troca.solicitanteId === userUid && dateKey === solKey) ||
      (troca.solicitadoId === userUid && dateKey === colKey);

    if (viraFolga) {
      return {
        ...info,
        status: "folga",
        shortLabel: "Folga",
        label: "Folga (Após troca)",
        horario: "",
        isTargetDay: true,
        anteriorShort: info.shortLabel,
        changeType: "vira_folga",
        changeTag: {
          text: "Nova Folga",
          cls: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950",
        },
      };
    }

    return {
      ...info,
      status: trabalhoStatus,
      shortLabel: trabalhoShort,
      label: noturno ? "Plantão Noturno (Após troca)" : "Plantão Diurno (Após troca)",
      horario,
      isTargetDay: true,
      anteriorShort: info.shortLabel,
      changeType: "vira_plantao",
      changeTag: {
        text: "Vai cobrir",
        cls: "bg-amber-500 text-zinc-950 dark:bg-amber-400 dark:text-zinc-950",
      },
    };
  }

  return { ...info, isTargetDay: false, changeTag: null };
}

function getPreviewCellStyles(status, changeType, isTargetDay, aplicarDepois) {
  let base;
  switch (status) {
    case "folga":
      // Ênfase clara nas folgas
      base = {
        cell: "border-teal-500/40 bg-teal-500/[0.10] dark:border-teal-500/35 dark:bg-teal-500/[0.13]",
        badge:
          "bg-teal-600/15 text-teal-800 border-teal-500/40 dark:bg-teal-500/25 dark:text-teal-200 dark:border-teal-500/40",
        Icon: CalendarOff,
      };
      break;
    case "home_office":
      base = {
        cell: "border-sky-500/40 bg-sky-500/[0.09] dark:border-sky-500/35 dark:bg-sky-500/[0.12]",
        badge:
          "bg-sky-500/15 text-sky-800 border-sky-500/35 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/35",
        Icon: Home,
      };
      break;
    case "presencial":
      base = {
        cell: "border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800/80 dark:bg-zinc-900/40",
        badge:
          "bg-zinc-200/60 text-zinc-700 border-zinc-300/70 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
        Icon: Building2,
      };
      break;
    case "trabalho_12x36_dia":
      base = {
        cell: "border-yellow-500/25 bg-yellow-500/[0.04] dark:border-yellow-500/20 dark:bg-yellow-500/[0.06]",
        badge:
          "bg-yellow-500/12 text-yellow-800 border-yellow-500/30 dark:bg-yellow-500/15 dark:text-yellow-300 dark:border-yellow-500/25",
        Icon: Sun,
      };
      break;
    case "trabalho_12x36_noite":
      base = {
        cell: "border-purple-500/25 bg-purple-500/[0.04] dark:border-purple-500/20 dark:bg-purple-500/[0.06]",
        badge:
          "bg-purple-500/12 text-purple-800 border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/25",
        Icon: Moon,
      };
      break;
    case "feriado":
      base = {
        cell: "border-rose-500/35 bg-rose-500/[0.07] dark:border-rose-500/30 dark:bg-rose-500/[0.10]",
        badge:
          "bg-rose-500/15 text-rose-700 border-rose-500/35 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/35",
        Icon: Flag,
      };
      break;
    default:
      base = {
        cell: "border-dashed border-zinc-200 bg-transparent dark:border-zinc-800/70",
        badge:
          "bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-500 dark:border-zinc-800",
        Icon: Info,
      };
      break;
  }

  let ring = "";
  if (isTargetDay) {
    if (!aplicarDepois) {
      ring =
        "ring-2 ring-zinc-900/70 ring-offset-1 ring-offset-white dark:ring-zinc-100/70 dark:ring-offset-zinc-950";
    } else if (changeType === "vira_folga") {
      ring =
        "border-dashed ring-2 ring-emerald-500 ring-offset-1 ring-offset-white bg-emerald-500/15 dark:ring-emerald-400 dark:ring-offset-zinc-950 dark:bg-emerald-500/20";
    } else if (changeType === "vira_ho") {
      ring =
        "border-dashed ring-2 ring-sky-500 ring-offset-1 ring-offset-white bg-sky-500/15 dark:ring-sky-400 dark:ring-offset-zinc-950 dark:bg-sky-500/20";
    } else if (
      changeType === "vira_plantao" ||
      changeType === "vira_presencial"
    ) {
      ring =
        "border-dashed ring-2 ring-amber-500 ring-offset-1 ring-offset-white bg-amber-500/15 dark:ring-amber-400 dark:ring-offset-zinc-950 dark:bg-amber-500/20";
    }
  }

  return { ...base, ring };
}

function detectarSequencias(cellsMes, tipoTroca) {
  if (tipoTroca !== "12x36") {
    return { plantoesSeguidos: [], folgasSeguidas: [] };
  }

  const dias = cellsMes.filter((c) => c.isCurrentMonth && c.info);
  const plantoesSeguidos = [];
  const folgasSeguidas = [];

  let i = 0;
  while (i < dias.length) {
    const status = dias[i].info.status;
    if (isTrabalho12x36(status)) {
      const run = [dias[i]];
      let j = i + 1;
      while (j < dias.length && isTrabalho12x36(dias[j].info.status)) {
        run.push(dias[j]);
        j++;
      }
      if (run.length >= 2 && run.some((c) => c.info.isTargetDay)) {
        plantoesSeguidos.push(run);
      }
      i = j;
    } else if (status === "folga") {
      const run = [dias[i]];
      let j = i + 1;
      while (j < dias.length && dias[j].info.status === "folga") {
        run.push(dias[j]);
        j++;
      }
      if (run.length >= 2 && run.some((c) => c.info.isTargetDay)) {
        folgasSeguidas.push(run);
      }
      i = j;
    } else {
      i++;
    }
  }

  return { plantoesSeguidos, folgasSeguidas };
}

function CalendarioColaboradorPreview({
  tituloPapel,
  nome,
  cargo,
  userUid,
  escalas,
  troca,
  trocasAprovadasBase,
  year,
  monthIndex,
  aplicarDepois,
  feriadosMap,
}) {
  const { cells, resumo, sequencias } = useMemo(() => {
    const firstWeekDay = new Date(year, monthIndex, 1).getDay();
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();
    const prevLastDay = new Date(year, monthIndex, 0).getDate();

    const list = [];
    for (let i = firstWeekDay - 1; i >= 0; i--) {
      const d = prevLastDay - i;
      const dt = new Date(year, monthIndex - 1, d);
      list.push({
        isCurrentMonth: false,
        day: d,
        dateKey: toDateKey(dt.getFullYear(), dt.getMonth(), d),
        info: null,
      });
    }

    let folgas = 0;
    let plantoes = 0;
    let homeOffice = 0;
    let presencial = 0;

    for (let day = 1; day <= totalDays; day++) {
      const base = resolverDiaColaborador({
        escalas,
        userUid,
        year,
        monthIndex,
        day,
        trocasAprovadas: trocasAprovadasBase,
        feriadosMap,
      });
      const finalInfo = aplicarSimulacaoTroca(
        base,
        troca,
        userUid,
        aplicarDepois
      );

      if (finalInfo.status === "folga") folgas++;
      else if (isTrabalho12x36(finalInfo.status)) plantoes++;
      else if (finalInfo.status === "home_office") homeOffice++;
      else if (finalInfo.status === "presencial") presencial++;

      list.push({
        isCurrentMonth: true,
        day,
        dateKey: finalInfo.dateKey,
        info: finalInfo,
      });
    }

    const rem = list.length % 7;
    if (rem !== 0) {
      for (let i = 1; i <= 7 - rem; i++) {
        const dt = new Date(year, monthIndex + 1, i);
        list.push({
          isCurrentMonth: false,
          day: i,
          dateKey: toDateKey(dt.getFullYear(), dt.getMonth(), i),
          info: null,
        });
      }
    }

    const seq = detectarSequencias(list, troca?.tipo);

    return {
      cells: list,
      resumo: { folgas, plantoes, homeOffice, presencial },
      sequencias: seq,
    };
  }, [
    escalas,
    userUid,
    year,
    monthIndex,
    trocasAprovadasBase,
    feriadosMap,
    troca,
    aplicarDepois,
  ]);

  const escalaPrincipal =
    escalas?.find((e) => e.id === troca?.escalaId) ||
    escalas?.find((e) => e.ativoNaEscala) ||
    escalas?.[0] ||
    null;

  return (
    <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/40 space-y-3">
      {/* Cabeçalho do colaborador */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                tituloPapel === "Solicitante"
                  ? "border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : "border-purple-500/35 bg-purple-500/15 text-purple-700 dark:text-purple-300"
              }`}
            >
              {tituloPapel}
            </span>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {nome || "Colaborador"}
            </h3>
            {cargo && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                • {cargo}
              </span>
            )}
          </div>
          {escalaPrincipal && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {escalaPrincipal.nome} ({escalaPrincipal.tipo})
              {escalaPrincipal.entrada && escalaPrincipal.saida
                ? ` • ${escalaPrincipal.entrada} – ${escalaPrincipal.saida}`
                : ""}
            </p>
          )}
        </div>

        {/* Contadores rápidos com ênfase em folgas */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-md border border-teal-500/35 bg-teal-500/15 px-2 py-0.5 font-semibold text-teal-800 dark:text-teal-200">
            <CalendarOff className="h-3 w-3" />
            {resumo.folgas} {resumo.folgas === 1 ? "folga" : "folgas"}
          </span>
          {troca?.tipo === "5x2" ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-medium text-sky-700 dark:text-sky-300">
                <Home className="h-3 w-3" />
                {resumo.homeOffice} HO
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                <Building2 className="h-3 w-3" />
                {resumo.presencial} Pres.
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {resumo.plantoes}{" "}
              {resumo.plantoes === 1 ? "plantão" : "plantões"}
            </span>
          )}
        </div>
      </div>

      {/* Alertas automáticos de sequência (12x36) na prévia */}
      {aplicarDepois &&
        (sequencias.plantoesSeguidos.length > 0 ||
          sequencias.folgasSeguidas.length > 0) && (
          <div className="flex flex-wrap gap-2 text-xs">
            {sequencias.plantoesSeguidos.map((run, idx) => (
              <span
                key={`p-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Gera {run.length} plantões seguidos (
                {run
                  .map((c) => `${pad2(c.day)}/${pad2(monthIndex + 1)}`)
                  .join(", ")}
                )
              </span>
            ))}
            {sequencias.folgasSeguidas.map((run, idx) => (
              <span
                key={`f-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/10 px-2.5 py-1 font-medium text-teal-800 dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300"
              >
                <CalendarOff className="h-3.5 w-3.5 shrink-0" />
                Gera {run.length} folgas seguidas (
                {run
                  .map((c) => `${pad2(c.day)}/${pad2(monthIndex + 1)}`)
                  .join(", ")}
                )
              </span>
            ))}
          </div>
        )}

      {/* Cabeçalho dos dias */}
      <div className="grid grid-cols-7 gap-1">
        {DIAS_SEMANA_HEADER.map((d) => (
          <div
            key={d}
            className="py-1 text-center text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Grade do calendário */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((cell) => {
          if (!cell.isCurrentMonth || !cell.info) {
            return (
              <div
                key={cell.dateKey}
                className="min-h-[58px] rounded-lg border border-zinc-100 bg-zinc-50/40 p-1 opacity-40 dark:border-zinc-900 dark:bg-zinc-950/40 sm:min-h-[74px] sm:p-1.5"
              >
                <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-600">
                  {cell.day}
                </span>
              </div>
            );
          }

          const { info } = cell;
          const styles = getPreviewCellStyles(
            info.status,
            info.changeType,
            info.isTargetDay,
            aplicarDepois
          );
          const StatusIcon = styles.Icon;

          return (
            <Tooltip
              key={cell.dateKey}
              delay={90}
              className="flex h-full w-full"
              content={
                info.anteriorShort
                  ? `${formatDateBr(cell.dateKey)}: ${info.anteriorShort} → ${info.shortLabel}`
                  : `${formatDateBr(cell.dateKey)}: ${info.label}`
              }
            >
              <div
                className={`flex min-h-[58px] w-full flex-col justify-between rounded-lg border p-1 transition-all sm:min-h-[74px] sm:p-1.5 ${styles.cell} ${styles.ring}`}
              >
                <div className="flex items-start justify-between gap-0.5">
                  <span
                    className={`text-xs font-semibold ${
                      info.status === "folga"
                        ? "text-teal-900 dark:text-teal-100"
                        : "text-zinc-900 dark:text-zinc-100"
                    }`}
                  >
                    {cell.day}
                  </span>
                  {info.changeTag && (
                    <span
                      className={`truncate rounded px-1 py-0.5 text-[8px] font-bold leading-none sm:text-[9px] ${info.changeTag.cls}`}
                    >
                      {info.changeTag.text}
                    </span>
                  )}
                </div>

                <div className="mt-1 space-y-0.5">
                  <div
                    className={`inline-flex w-full items-center gap-1 rounded border px-1 py-0.5 text-[9px] font-semibold sm:text-[10px] ${styles.badge}`}
                  >
                    <StatusIcon className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" />
                    <span className="truncate">{info.shortLabel}</span>
                  </div>

                  {aplicarDepois && info.anteriorShort ? (
                    <p className="hidden truncate text-[9px] font-medium text-zinc-600 dark:text-zinc-300 sm:block">
                      Era {info.anteriorShort}
                    </p>
                  ) : info.status === "feriado" && info.feriado?.name ? (
                    <p className="hidden truncate text-[9px] font-medium text-rose-700 dark:text-rose-300 sm:block">
                      {info.feriado.name}
                    </p>
                  ) : null}
                </div>
              </div>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
}

function TrocaPreviewContent({
  troca,
  todasTrocas,
  previewData,
  loadingPreview,
  feriadosMap,
  podeAprovarTrocas,
  processing,
  onAvaliar,
  onClose,
}) {
  const initial = getInitialYearMonth(troca);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.monthIndex);
  const [modoVisualizacao, setModoVisualizacao] = useState("depois");
  const [filtroPessoa, setFiltroPessoa] = useState("ambos");

  const navegarMes = (delta) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  // Trocas já aprovadas (excluindo a troca atual em avaliação para simular Antes vs Depois fielmente)
  const trocasAprovadasBase = useMemo(
    () =>
      (todasTrocas || []).filter(
        (t) => t.status === "aprovado" && t.id !== troca.id
      ),
    [todasTrocas, troca.id]
  );

  const aplicarDepois = modoVisualizacao === "depois";
  const is5x2 = troca.tipo === "5x2";
  const aguardandoSupervisor = troca.status === "aguardando supervisor";
  const temColega = !is5x2 && Boolean(troca.solicitadoId);

  return (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-5">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${
                is5x2
                  ? "border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : "border-purple-500/30 bg-purple-500/15 text-purple-700 dark:text-purple-300"
              }`}
            >
              {is5x2 ? "5x2 • Home Office" : "12x36 • Plantão"}
            </span>
            <span
              className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${getTrocaStatusBadgeClass(
                troca.status
              )}`}
            >
              {STATUS_TROCA_LABELS[troca.status] || troca.status}
            </span>
          </div>

          <SheetTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            Pré-visualização da Escala
          </SheetTitle>

          <SheetDescription>
            Compare o calendário antes e depois da aprovação com destaque nas{" "}
            <strong>folgas</strong> e nos dias alterados por esta troca.
          </SheetDescription>
        </SheetHeader>

        {/* Resumo compacto das datas da troca */}
        <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
          {is5x2 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {troca.solicitanteNome}:
              </span>
              <span className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 dark:border-zinc-700 dark:bg-zinc-950">
                HO original:{" "}
                <strong>{formatDateBr(troca.dataFolgaSolicitante)}</strong>{" "}
                (vira Presencial)
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
              <span className="rounded-md border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-sky-800 dark:text-sky-200">
                Novo HO:{" "}
                <strong>{formatDateBr(troca.dataFolgaColega)}</strong>
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-800 dark:text-emerald-200">
                <strong>{troca.solicitanteNome}</strong> folga em{" "}
                <strong>{formatDateBr(troca.dataFolgaSolicitante)}</strong>
              </span>
              <ArrowLeftRight className="h-3.5 w-3.5 text-zinc-400" />
              <span className="rounded-md border border-purple-500/35 bg-purple-500/15 px-2 py-0.5 text-purple-800 dark:text-purple-200">
                <strong>{troca.solicitadoNome || "Colega"}</strong> folga em{" "}
                <strong>
                  {troca.dataFolgaColega
                    ? formatDateBr(troca.dataFolgaColega)
                    : "A definir"}
                </strong>
              </span>
            </div>
          )}
        </div>

        {/* Barra de controles: Antes vs Como vai ficar + Mês + Pessoa (12x36) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Toggle Antes / Como vai ficar */}
          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setModoVisualizacao("antes")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                modoVisualizacao === "antes"
                  ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              Antes da troca
            </button>
            <button
              type="button"
              onClick={() => setModoVisualizacao("depois")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                modoVisualizacao === "depois"
                  ? "bg-emerald-600 text-white shadow-2xs dark:bg-emerald-500 dark:text-zinc-950"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Como vai ficar
            </button>
          </div>

          {/* Navegação do mês */}
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navegarMes(-1)}
              aria-label="Mês anterior"
              className="h-8 w-8 p-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="inline-flex min-w-[140px] items-center justify-center gap-1.5 text-xs font-semibold capitalize text-zinc-900 dark:text-zinc-100">
              <CalendarDays className="h-3.5 w-3.5 text-zinc-500" />
              {MESES_PT[viewMonth]} {viewYear}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navegarMes(1)}
              aria-label="Próximo mês"
              className="h-8 w-8 p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Filtro de colaborador quando 12x36 */}
        {temColega && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <Users className="h-3.5 w-3.5" />
              Visualizar:
            </span>
            {[
              { id: "ambos", label: "Ambos os colaboradores" },
              { id: "solicitante", label: troca.solicitanteNome },
              { id: "colega", label: troca.solicitadoNome || "Colega" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFiltroPessoa(opt.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  filtroPessoa === opt.id
                    ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Legenda focada em Folgas & Alterações */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-zinc-100 bg-zinc-50/70 px-3 py-2 text-[11px] dark:border-zinc-800/80 dark:bg-zinc-900/40">
          <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />
            Folga (em destaque)
          </span>
          {is5x2 ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                Home Office
              </span>
              <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-400" />
                Presencial
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                Feriado (SP)
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" />
                Plantão Diurno
              </span>
              <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <span className="h-2.5 w-2.5 rounded-full bg-purple-500" />
                Plantão Noturno
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-emerald-500" />
            Alterado pela troca
          </span>
        </div>

        {/* Conteúdo dos calendários */}
        {loadingPreview ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-zinc-200/80 py-16 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-xs">
              Montando pré-visualização das escalas...
            </span>
          </div>
        ) : !previewData ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-12 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            Não foi possível carregar os dados da escala para esta troca.
          </div>
        ) : (
          <div className="space-y-4">
            {(!temColega ||
              filtroPessoa === "ambos" ||
              filtroPessoa === "solicitante") && (
              <CalendarioColaboradorPreview
                tituloPapel="Solicitante"
                nome={troca.solicitanteNome}
                cargo={troca.solicitanteCargo}
                userUid={troca.solicitanteId}
                escalas={previewData.solicitante?.escalas || []}
                troca={troca}
                trocasAprovadasBase={trocasAprovadasBase}
                year={viewYear}
                monthIndex={viewMonth}
                aplicarDepois={aplicarDepois}
                feriadosMap={is5x2 ? feriadosMap : null}
              />
            )}

            {temColega &&
              (filtroPessoa === "ambos" || filtroPessoa === "colega") && (
                <CalendarioColaboradorPreview
                  tituloPapel="Colega na troca"
                  nome={troca.solicitadoNome}
                  cargo={troca.solicitadoCargo}
                  userUid={troca.solicitadoId}
                  escalas={previewData.colega?.escalas || []}
                  troca={troca}
                  trocasAprovadasBase={trocasAprovadasBase}
                  year={viewYear}
                  monthIndex={viewMonth}
                  aplicarDepois={aplicarDepois}
                  feriadosMap={null}
                />
              )}
          </div>
        )}
      </div>

      {/* Rodapé com decisão direta antes/após conferir a prévia */}
      <SheetFooter className="gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={processing}
        >
          Fechar
        </Button>

        {aguardandoSupervisor && (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={!podeAprovarTrocas || processing}
              onClick={() => onAvaliar(troca, "recusar")}
              className="border-red-500/30 text-red-600 hover:bg-red-500/10 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/15"
            >
              <XCircle className="h-4 w-4" />
              Recusar
            </Button>

            <Button
              type="button"
              disabled={!podeAprovarTrocas || processing}
              onClick={() => onAvaliar(troca, "aprovar")}
              title={
                !podeAprovarTrocas
                  ? "Permissão 'aprovar_trocas_wfm' necessária"
                  : "Aprovar troca"
              }
              className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Aprovar troca
            </Button>
          </>
        )}
      </SheetFooter>
    </div>
  );
}

export function TrocaPreviewSheet({
  open,
  onOpenChange,
  troca,
  todasTrocas,
  previewData,
  loadingPreview,
  feriadosMap,
  podeAprovarTrocas,
  processing,
  onAvaliar,
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        onClose={() => onOpenChange(false)}
        className="lg:w-[70%] xl:w-[62%] max-w-5xl"
      >
        {troca && (
          <TrocaPreviewContent
            key={troca.id}
            troca={troca}
            todasTrocas={todasTrocas}
            previewData={previewData}
            loadingPreview={loadingPreview}
            feriadosMap={feriadosMap}
            podeAprovarTrocas={podeAprovarTrocas}
            processing={processing}
            onAvaliar={onAvaliar}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
