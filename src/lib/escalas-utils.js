export const DIA_WEEK_TO_CODE = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];

export const STATUS_TROCA_LABELS = {
  "aguardando solicitado": "Aguardando Colega",
  "aguardando solicitante": "Aguardando Solicitante",
  "aguardando supervisor": "Aguardando Supervisor",
  aprovado: "Aprovado",
  cancelado: "Cancelado",
};

export function getTrocaStatusBadgeClass(status) {
  switch (status) {
    case "aprovado":
      return "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    case "aguardando supervisor":
      return "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300";
    case "aguardando solicitante":
      return "border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300";
    case "aguardando solicitado":
      return "border-purple-500/35 bg-purple-500/15 text-purple-700 dark:text-purple-300";
    case "cancelado":
    default:
      return "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400";
  }
}

export function pad2(num) {
  return String(num).padStart(2, "0");
}

export function toDateKey(year, monthIndex, day) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function parseDateParts(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(monthIndex) ||
    !Number.isInteger(day) ||
    monthIndex < 0 ||
    monthIndex > 11 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const check = new Date(Date.UTC(year, monthIndex, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== monthIndex ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, monthIndex, day };
}

export function isoToLocalDateKey(val) {
  if (!val || typeof val !== "string") return null;
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  // Para horários meio-dia UTC salvos nas trocas ou timestamps locais, o fuso de SP resolve na data exata
  return toDateKey(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );
}

export function formatDateBr(val) {
  const key = isoToLocalDateKey(val);
  if (!key) return "—";
  const parts = parseDateParts(key);
  if (!parts) return "—";
  return `${pad2(parts.day)}/${pad2(parts.monthIndex + 1)}/${parts.year}`;
}

export function formatHorario(entrada, saida) {
  if (entrada && saida) return `${entrada} – ${saida}`;
  if (entrada) return `Entrada ${entrada}`;
  if (saida) return `Saída ${saida}`;
  return "Horário não definido";
}

export function diffCalendarDays(startDateStr, year, monthIndex, day) {
  const parts = parseDateParts(startDateStr);
  if (!parts) return null;
  const startUtc = Date.UTC(parts.year, parts.monthIndex, parts.day);
  const targetUtc = Date.UTC(year, monthIndex, day);
  return Math.round((targetUtc - startUtc) / 86400000);
}

export function isTurnoNoturno12x36(entrada) {
  if (!entrada || typeof entrada !== "string") return false;
  const match = /^(\d{1,2}):(\d{2})/.exec(entrada.trim());
  if (!match) return false;
  const horas = Number(match[1]);
  if (!Number.isInteger(horas) || horas < 0 || horas > 23) return false;
  // 06:00 às 17:59 = Diurno; 18:00 às 05:59 = Noturno
  return horas >= 18 || horas < 6;
}

export function getMatchingVinculo(escala, dateKey) {
  const vinculos = Array.isArray(escala?.vinculos) ? escala.vinculos : [];
  if (vinculos.length === 0) {
    return escala?.ativoNaEscala ? { implicito: true } : null;
  }

  return (
    vinculos.find((v) => {
      const inicioKey = isoToLocalDateKey(v?.dataInicioVinculo);
      const fimKey = isoToLocalDateKey(v?.dataFimVinculo);
      if (inicioKey && dateKey < inicioKey) return false;
      if (fimKey && dateKey > fimKey) return false;
      return true;
    }) || null
  );
}

export function avaliarDiaNaEscala(escala, year, monthIndex, day) {
  const dateObj = new Date(year, monthIndex, day, 12, 0, 0);
  const weekDayIndex = dateObj.getDay();
  const dayCode = DIA_WEEK_TO_CODE[weekDayIndex];
  const horario = formatHorario(escala.entrada, escala.saida);

  if (escala.tipo === "12x36") {
    if (!escala.dataInicio) {
      return {
        status: "sem_definicao",
        label: "Sem início",
        shortLabel: "Indef.",
        horario: "",
        escala,
      };
    }

    const diff = diffCalendarDays(escala.dataInicio, year, monthIndex, day);
    if (diff === null) {
      return {
        status: "sem_definicao",
        label: "Data inválida",
        shortLabel: "Indef.",
        horario: "",
        escala,
      };
    }

    if (diff < 0) {
      return {
        status: "nao_iniciada",
        label: "Escala não iniciada",
        shortLabel: "Aguard.",
        horario: "",
        escala,
      };
    }

    if (diff % 2 === 0) {
      const noturno = isTurnoNoturno12x36(escala.entrada);
      return noturno
        ? {
            status: "trabalho_12x36_noite",
            label: "Plantão Noturno (12x36)",
            shortLabel: "Noturno",
            horario,
            escala,
          }
        : {
            status: "trabalho_12x36_dia",
            label: "Plantão Diurno (12x36)",
            shortLabel: "Diurno",
            horario,
            escala,
          };
    }

    return {
      status: "folga",
      label: "Folga (12x36)",
      shortLabel: "Folga",
      horario: "",
      escala,
    };
  }

  // Padrão 5x2: Segunda a Sexta são dias úteis; Sábado e Domingo são folga
  if (weekDayIndex === 0 || weekDayIndex === 6) {
    return {
      status: "folga",
      label: "Folga (Fim de semana)",
      shortLabel: "Folga",
      horario: "",
      escala,
    };
  }

  const homeOfficeSet = new Set(
    Array.isArray(escala.diasHomeOffice) ? escala.diasHomeOffice : []
  );
  if (homeOfficeSet.has(dayCode)) {
    return {
      status: "home_office",
      label: "Home Office",
      shortLabel: "Home Office",
      horario,
      escala,
    };
  }

  return {
    status: "presencial",
    label: "Presencial",
    shortLabel: "Presencial",
    horario,
    escala,
  };
}

export function resolverEscalaParaData(escalas, dateStr) {
  const parts = parseDateParts(dateStr);
  if (!parts || !Array.isArray(escalas)) return null;
  const dateKey = toDateKey(parts.year, parts.monthIndex, parts.day);

  for (const escala of escalas) {
    const vinculo = getMatchingVinculo(escala, dateKey);
    if (vinculo) {
      return {
        dateKey,
        vinculo,
        ...avaliarDiaNaEscala(escala, parts.year, parts.monthIndex, parts.day),
      };
    }
  }
  return null;
}

/**
 * Extrai os UIDs permitidos do campo `trocaCom` no documento do usuário.
 * Aceita map `{ uid: true | "nome" | {...} }` (ignorando valores `false`/`null`)
 * ou fallback em array.
 */
export function extractTrocaComUids(trocaCom, ownUid = "") {
  if (!trocaCom) return [];
  const uids = [];
  if (Array.isArray(trocaCom)) {
    for (const item of trocaCom) {
      if (typeof item === "string" && item.trim() && item.trim() !== ownUid) {
        uids.push(item.trim());
      }
    }
  } else if (typeof trocaCom === "object") {
    for (const [key, val] of Object.entries(trocaCom)) {
      const cleanKey = key.trim();
      if (!cleanKey || cleanKey === ownUid) continue;
      if (val !== false && val !== null && val !== undefined) {
        uids.push(cleanKey);
      }
    }
  }
  return Array.from(new Set(uids));
}
