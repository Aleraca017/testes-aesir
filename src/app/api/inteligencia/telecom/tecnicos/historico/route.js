import { NextResponse } from "next/server";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const ACESSOS_COLLECTION = "acessos_tecnicos";
const TECNICOS_COLLECTION = "tecnicos";
const DASHBOARD_MAX_DOCS = 5000;
const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000;
const YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_TURNOS = ["Madrugada", "Manhã", "Tarde", "Noite"];

const MESES_ABREV_PT = [
  "JAN",
  "FEV",
  "MAR",
  "ABR",
  "MAI",
  "JUN",
  "JUL",
  "AGO",
  "SET",
  "OUT",
  "NOV",
  "DEZ",
];

const MESES_FULL_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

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

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function toMillis(ts) {
  if (!ts) return null;
  if (typeof ts?.toMillis === "function") return ts.toMillis();
  if (typeof ts?.toDate === "function") return ts.toDate().getTime();
  if (ts instanceof Date) {
    const ms = ts.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof ts === "string") {
    const ms = new Date(ts).getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}

function toBrDateParts(date) {
  const shifted = new Date(date.getTime() - BRAZIL_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return {
    year,
    month,
    day,
    hour,
    ymd: `${year}-${mm}-${dd}`,
    ym: `${year}-${mm}`,
  };
}

function getTodayBrYmd() {
  return toBrDateParts(new Date()).ymd;
}

function shiftYmd(ymd, deltaDays) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function diffYmdDays(startYmd, endYmd) {
  const [sy, sm, sd] = startYmd.split("-").map(Number);
  const [ey, em, ed] = endYmd.split("-").map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd, 12, 0, 0);
  const endMs = Date.UTC(ey, em - 1, ed, 12, 0, 0);
  return Math.round((endMs - startMs) / 86400000);
}

function formatBrShortDate(ymd) {
  if (!ymd || !YMD_REGEX.test(ymd)) return "";
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

function formatBrFullDate(ymd) {
  if (!ymd || !YMD_REGEX.test(ymd)) return "";
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

function getTurnoFromHour(hour) {
  if (hour < 6) return "Madrugada";
  if (hour < 12) return "Manhã";
  if (hour < 18) return "Tarde";
  return "Noite";
}

function parseAccessFilters(searchParams) {
  const rawTurno = (searchParams.get("turno") || "").trim();
  return {
    siteId: (searchParams.get("siteId") || "").trim(),
    tecnicoId: (searchParams.get("tecnicoId") || "").trim(),
    msan: (searchParams.get("msan") || "").trim().toLowerCase(),
    credencial: (searchParams.get("credencial") || "").trim().toLowerCase(),
    tipoCredencial: (searchParams.get("tipoCredencial") || "").trim(),
    tipoServico: (searchParams.get("tipoServico") || "").trim(),
    empresa: (searchParams.get("empresa") || "").trim(),
    turno: VALID_TURNOS.includes(rawTurno) ? rawTurno : "",
    aprovado: (searchParams.get("aprovado") || "").trim(),
    erro: (searchParams.get("erro") || "").trim(),
    emAndamento: (searchParams.get("emAndamento") || "").trim(),
  };
}

function hasSecondaryFilters(f) {
  return Boolean(
    f.siteId ||
      f.tecnicoId ||
      f.msan ||
      f.credencial ||
      f.tipoCredencial ||
      f.tipoServico ||
      f.empresa ||
      f.turno ||
      f.aprovado === "true" ||
      f.aprovado === "false" ||
      f.erro === "true" ||
      f.erro === "false" ||
      f.emAndamento === "true" ||
      f.emAndamento === "false"
  );
}

function hasInMemoryOnlyFilters(f) {
  return Boolean(
    f.msan ||
      f.credencial ||
      f.tipoCredencial ||
      f.tipoServico ||
      f.empresa ||
      f.turno ||
      f.erro === "true" ||
      f.erro === "false" ||
      f.emAndamento === "true" ||
      f.emAndamento === "false"
  );
}

function isAcessoEmAndamento(data) {
  return (
    toMillis(data?.dataSaida) === null &&
    Boolean(data?.aprovado) &&
    !Boolean(data?.erro)
  );
}

function matchesAccessFilters(rawData, f) {
  const data = rawData || {};
  const docSiteId = typeof data.siteId === "string" ? data.siteId : "";
  const docTecnicoId = typeof data.tecnicoId === "string" ? data.tecnicoId : "";
  const docTipoCred =
    typeof data.tipoCredencial === "string" ? data.tipoCredencial.trim() : "";
  const docCodCred =
    typeof data.codigoCredencial === "string"
      ? data.codigoCredencial.trim()
      : "";
  const docTipoServico =
    typeof data.tipoServico === "string" ? data.tipoServico.trim() : "";
  const docEmpresa =
    typeof data.empresa === "string" ? data.empresa.trim() : "";
  const docAprovado = Boolean(data.aprovado);
  const docErro = Boolean(data.erro);

  if (f.siteId && docSiteId !== f.siteId) return false;
  if (f.tecnicoId && docTecnicoId !== f.tecnicoId) return false;
  if (f.msan) {
    const docSiteMsan =
      typeof data.siteMsan === "string"
        ? data.siteMsan.trim().toLowerCase()
        : "";
    if (!docSiteMsan.includes(f.msan)) return false;
  }
  if (f.aprovado === "true" && !docAprovado) return false;
  if (f.aprovado === "false" && docAprovado) return false;
  if (f.erro === "true" && !docErro) return false;
  if (f.erro === "false" && docErro) return false;

  if (f.emAndamento === "true" || f.emAndamento === "false") {
    const emAndamento = isAcessoEmAndamento(data);
    if (f.emAndamento === "true" && !emAndamento) return false;
    if (f.emAndamento === "false" && emAndamento) return false;
  }

  if (f.credencial) {
    const matchCred =
      docCodCred.toLowerCase().includes(f.credencial) ||
      docTipoCred.toLowerCase().includes(f.credencial);
    if (!matchCred) return false;
  }

  if (f.tipoCredencial && (docTipoCred || "Outro") !== f.tipoCredencial) {
    return false;
  }

  if (f.tipoServico && (docTipoServico || "Não informado") !== f.tipoServico) {
    return false;
  }

  if (f.empresa && (docEmpresa || "Não informada") !== f.empresa) {
    return false;
  }

  if (f.turno) {
    const entradaMs = toMillis(data.dataEntrada);
    if (entradaMs === null) return false;
    const turno = getTurnoFromHour(toBrDateParts(new Date(entradaMs)).hour);
    if (turno !== f.turno) return false;
  }

  return true;
}

function buildDashboardBuckets(startYmd, endYmd, granularidade) {
  const buckets = [];
  if (granularidade === "dia") {
    const totalDays = diffYmdDays(startYmd, endYmd);
    for (let i = 0; i <= totalDays; i += 1) {
      const ymd = shiftYmd(startYmd, i);
      buckets.push({
        key: ymd,
        startYmd: ymd,
        endYmd: ymd,
        label: formatBrShortDate(ymd),
        fullLabel: formatBrFullDate(ymd),
        total: 0,
        aprovados: 0,
        naoAprovados: 0,
        comErro: 0,
      });
    }
    return buckets;
  }

  if (granularidade === "semana") {
    const totalDays = diffYmdDays(startYmd, endYmd);
    for (let offset = 0; offset <= totalDays; offset += 7) {
      const blockStart = shiftYmd(startYmd, offset);
      const blockEnd = shiftYmd(startYmd, Math.min(offset + 6, totalDays));
      buckets.push({
        key: blockStart,
        startYmd: blockStart,
        endYmd: blockEnd,
        label: formatBrShortDate(blockStart),
        fullLabel:
          blockStart === blockEnd
            ? formatBrFullDate(blockStart)
            : `${formatBrShortDate(blockStart)} – ${formatBrShortDate(blockEnd)}`,
        total: 0,
        aprovados: 0,
        naoAprovados: 0,
        comErro: 0,
      });
    }
    return buckets;
  }

  // granularidade === "mes"
  let [curY, curM] = startYmd.split("-").map(Number);
  const [endY, endM] = endYmd.split("-").map(Number);
  while (curY < endY || (curY === endY && curM <= endM)) {
    const mmStr = String(curM).padStart(2, "0");
    const ym = `${curY}-${mmStr}`;
    const lastDay = new Date(Date.UTC(curY, curM, 0)).getUTCDate();
    const rawMonthStart = `${ym}-01`;
    const rawMonthEnd = `${ym}-${String(lastDay).padStart(2, "0")}`;
    const clampedStart = rawMonthStart < startYmd ? startYmd : rawMonthStart;
    const clampedEnd = rawMonthEnd > endYmd ? endYmd : rawMonthEnd;
    const mesAbrev = MESES_ABREV_PT[curM - 1] || "";
    const mesFull = MESES_FULL_PT[curM - 1] || "";
    buckets.push({
      key: ym,
      startYmd: clampedStart,
      endYmd: clampedEnd,
      label: `${mesAbrev}/${String(curY).slice(-2)}`,
      fullLabel: `${mesFull} de ${curY}`,
      total: 0,
      aprovados: 0,
      naoAprovados: 0,
      comErro: 0,
    });
    if (curM === 12) {
      curM = 1;
      curY += 1;
    } else {
      curM += 1;
    }
  }
  return buckets;
}

function parseTimestampInput(raw) {
  if (!raw || typeof raw !== "string") return null;
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) return null;
  return Timestamp.fromDate(parsed);
}

function formatAcessoResponse(id, data = {}) {
  return {
    id,
    aprovado: Boolean(data.aprovado),
    erro: Boolean(data.erro),
    tipoCredencial:
      typeof data.tipoCredencial === "string" ? data.tipoCredencial : "",
    codigoCredencial:
      typeof data.codigoCredencial === "string" ? data.codigoCredencial : "",
    dataEntrada: serializeTimestamp(data.dataEntrada),
    dataSaida: serializeTimestamp(data.dataSaida),
    siteId: typeof data.siteId === "string" ? data.siteId : "",
    siteNome: typeof data.siteNome === "string" ? data.siteNome : "",
    siteMsan: typeof data.siteMsan === "string" ? data.siteMsan : "",
    siteEndereco:
      typeof data.siteEndereco === "string" ? data.siteEndereco : "",
    tecnicoId: typeof data.tecnicoId === "string" ? data.tecnicoId : "",
    tecnicoNome: typeof data.tecnicoNome === "string" ? data.tecnicoNome : "",
    tecnicoDocumento:
      typeof data.tecnicoDocumento === "string" ? data.tecnicoDocumento : "",
    empresa: typeof data.empresa === "string" ? data.empresa : "",
    tipoServico: typeof data.tipoServico === "string" ? data.tipoServico : "",
    registradoPor:
      typeof data.registradoPor === "string" ? data.registradoPor : "",
    criadoEm: serializeTimestamp(data.criadoEm),
  };
}

// GET /api/inteligencia/telecom/tecnicos/historico
// - padrão (sem filtros): retorna os últimos 30 acessos ordenados por dataEntrada desc
// - com filtros: exige dataInicio e dataFim, monta query no Firestore e traz até 'limit' (30 por bloco)
// - ?scope=sites / ?scope=tecnicos: carrega auxiliares sob demanda
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");

    if (scope === "sites") {
      if (!adminDb) {
        return NextResponse.json(
          { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
          { status: 503 }
        );
      }
      const sitesSnap = await adminDb.collection("sites_odeen").get();
      const sites = [];
      sitesSnap.forEach((doc) => {
        const data = doc.data() || {};
        const endereco =
          data.endereco && typeof data.endereco === "object"
            ? data.endereco
            : {};
        sites.push({
          id: doc.id,
          nome: typeof data.nome === "string" ? data.nome : "",
          msan: typeof data.msan === "string" ? data.msan : "",
          endereco:
            typeof endereco.extenso === "string" ? endereco.extenso : "",
        });
      });
      sites.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ sites });
    }

    if (!centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados ('centrais') indisponível.",
        },
        { status: 503 }
      );
    }

    if (scope === "tecnicos") {
      const tecSnap = await centraisDb.collection(TECNICOS_COLLECTION).get();
      const tecnicos = [];
      tecSnap.forEach((doc) => {
        const data = doc.data() || {};
        tecnicos.push({
          id: doc.id,
          nome: typeof data.nome === "string" ? data.nome : "",
          documento: typeof data.documento === "string" ? data.documento : "",
        });
      });
      tecnicos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ tecnicos });
    }

    if (scope === "dashboard") {
      const filters = parseAccessFilters(searchParams);
      const dataInicioParam = (searchParams.get("dataInicio") || "").trim();
      const dataFimParam = (searchParams.get("dataFim") || "").trim();
      const daysParam = (searchParams.get("days") || "").trim().toLowerCase();
      const isAllPeriod =
        !dataInicioParam && !dataFimParam && daysParam === "all";

      let resolvedInicio = null;
      let resolvedFim = null;
      let dias = 0;
      let inicioTs = null;
      let fimTs = null;

      if (!isAllPeriod) {
        if (dataInicioParam || dataFimParam) {
          if (
            !dataInicioParam ||
            !dataFimParam ||
            !YMD_REGEX.test(dataInicioParam) ||
            !YMD_REGEX.test(dataFimParam)
          ) {
            return NextResponse.json(
              {
                code: "INVALID_INPUT",
                error: "Informe data inicial e final válidas (AAAA-MM-DD).",
              },
              { status: 400 }
            );
          }
          resolvedInicio = dataInicioParam;
          resolvedFim = dataFimParam;
        } else {
          const parsedDays = Number.parseInt(daysParam || "30", 10);
          const days = [7, 30, 90].includes(parsedDays) ? parsedDays : 30;
          resolvedFim = getTodayBrYmd();
          resolvedInicio = shiftYmd(resolvedFim, -(days - 1));
        }

        const inicioDate = new Date(`${resolvedInicio}T00:00:00.000-03:00`);
        const fimDate = new Date(`${resolvedFim}T23:59:59.999-03:00`);

        if (
          Number.isNaN(inicioDate.getTime()) ||
          Number.isNaN(fimDate.getTime()) ||
          inicioDate.getTime() > fimDate.getTime()
        ) {
          return NextResponse.json(
            {
              code: "INVALID_INPUT",
              error: "Período inválido. Verifique as datas informadas.",
            },
            { status: 400 }
          );
        }

        dias = Math.max(1, diffYmdDays(resolvedInicio, resolvedFim) + 1);
        inicioTs = Timestamp.fromDate(inicioDate);
        fimTs = Timestamp.fromDate(fimDate);
      }

      let docsQuery = centraisDb.collection(ACESSOS_COLLECTION);
      if (!isAllPeriod && inicioTs && fimTs) {
        docsQuery = docsQuery
          .where("dataEntrada", ">=", inicioTs)
          .where("dataEntrada", "<=", fimTs);
      }

      const [docsSnap, activeSnap] = await Promise.all([
        docsQuery
          .orderBy("dataEntrada", "desc")
          .select(
            "dataEntrada",
            "dataSaida",
            "aprovado",
            "erro",
            "tipoCredencial",
            "codigoCredencial",
            "tipoServico",
            "siteId",
            "siteNome",
            "siteMsan",
            "tecnicoId",
            "tecnicoNome",
            "empresa"
          )
          .limit(DASHBOARD_MAX_DOCS + 1)
          .get(),
        centraisDb
          .collection(ACESSOS_COLLECTION)
          .where("dataSaida", "==", null)
          .select("aprovado", "erro")
          .get()
          .catch(() => null),
      ]);

      const truncated = docsSnap.docs.length > DASHBOARD_MAX_DOCS;
      const rawDocs = truncated
        ? docsSnap.docs.slice(0, DASHBOARD_MAX_DOCS)
        : docsSnap.docs;

      const matched = [];
      let minYmd = null;
      let maxYmd = null;
      for (const doc of rawDocs) {
        const data = doc.data() || {};
        if (!matchesAccessFilters(data, filters)) continue;
        const entradaMs = toMillis(data.dataEntrada);
        const saidaMs = toMillis(data.dataSaida);
        const br = entradaMs !== null ? toBrDateParts(new Date(entradaMs)) : null;
        if (br) {
          if (!minYmd || br.ymd < minYmd) minYmd = br.ymd;
          if (!maxYmd || br.ymd > maxYmd) maxYmd = br.ymd;
        }
        matched.push({ data, entradaMs, saidaMs, br });
      }

      if (isAllPeriod) {
        resolvedInicio = minYmd;
        resolvedFim = maxYmd;
        dias =
          resolvedInicio && resolvedFim
            ? Math.max(1, diffYmdDays(resolvedInicio, resolvedFim) + 1)
            : 0;
      }

      const granularidade =
        dias === 0 ? "mes" : dias <= 35 ? "dia" : dias <= 120 ? "semana" : "mes";
      const evolucao =
        resolvedInicio && resolvedFim
          ? buildDashboardBuckets(resolvedInicio, resolvedFim, granularidade)
          : [];
      const bucketMap = new Map(evolucao.map((b) => [b.key, b]));

      let total = 0;
      let aprovados = 0;
      let naoAprovados = 0;
      let comErro = 0;
      let emAndamentoNoPeriodo = 0;
      let finalizados = 0;
      let duracaoSumMin = 0;
      let duracaoCount = 0;

      const tecnicosSet = new Set();
      const sitesSet = new Set();
      const credencialMap = new Map();
      const siteMap = new Map();
      const servicoMap = new Map();
      const empresaMap = new Map();
      const tecnicoMap = new Map();

      const turnoBuckets = [
        { label: "Madrugada", faixa: "00h–06h", total: 0 },
        { label: "Manhã", faixa: "06h–12h", total: 0 },
        { label: "Tarde", faixa: "12h–18h", total: 0 },
        { label: "Noite", faixa: "18h–00h", total: 0 },
      ];

      for (const { data, entradaMs, saidaMs, br } of matched) {
        const docSiteId = typeof data.siteId === "string" ? data.siteId : "";
        const docSiteNome =
          typeof data.siteNome === "string" ? data.siteNome : "";
        const docSiteMsan =
          typeof data.siteMsan === "string" ? data.siteMsan : "";
        const docTecnicoId =
          typeof data.tecnicoId === "string" ? data.tecnicoId : "";
        const docTecnicoNome =
          typeof data.tecnicoNome === "string" ? data.tecnicoNome : "";
        const docTipoCred =
          typeof data.tipoCredencial === "string"
            ? data.tipoCredencial.trim()
            : "";
        const docTipoServico =
          typeof data.tipoServico === "string" ? data.tipoServico.trim() : "";
        const docEmpresa =
          typeof data.empresa === "string" ? data.empresa.trim() : "";
        const docAprovado = Boolean(data.aprovado);
        const docErro = Boolean(data.erro);

        total += 1;
        if (docAprovado) aprovados += 1;
        else naoAprovados += 1;
        if (docErro) comErro += 1;

        if (saidaMs === null) {
          if (docAprovado && !docErro) {
            emAndamentoNoPeriodo += 1;
          }
        } else {
          finalizados += 1;
          if (entradaMs !== null) {
            const diffMin = (saidaMs - entradaMs) / 60000;
            if (diffMin > 0 && diffMin <= 10080) {
              duracaoSumMin += diffMin;
              duracaoCount += 1;
            }
          }
        }

        if (docTecnicoId || docTecnicoNome) {
          tecnicosSet.add(docTecnicoId || docTecnicoNome);
        }
        if (docSiteId || docSiteNome) {
          sitesSet.add(docSiteId || docSiteNome);
        }

        // Buckets de evolução temporal e turno no fuso UTC-3
        if (br && resolvedInicio) {
          let bucket = null;
          if (granularidade === "dia") {
            bucket = bucketMap.get(br.ymd);
          } else if (granularidade === "semana") {
            const dayOffset = diffYmdDays(resolvedInicio, br.ymd);
            const weekIdx = Math.floor(dayOffset / 7);
            if (weekIdx >= 0 && weekIdx < evolucao.length) {
              bucket = evolucao[weekIdx];
            }
          } else {
            bucket = bucketMap.get(br.ym);
          }

          if (bucket) {
            bucket.total += 1;
            if (docAprovado) bucket.aprovados += 1;
            else bucket.naoAprovados += 1;
            if (docErro) bucket.comErro += 1;
          }

          const turnoNome = getTurnoFromHour(br.hour);
          const turnoIdx = VALID_TURNOS.indexOf(turnoNome);
          if (turnoIdx >= 0) turnoBuckets[turnoIdx].total += 1;
        }

        // Credencial
        const credKey = docTipoCred || "Outro";
        credencialMap.set(credKey, (credencialMap.get(credKey) || 0) + 1);

        // Site
        const siteKey = docSiteId || docSiteNome || "Não informado";
        const prevSite = siteMap.get(siteKey);
        if (prevSite) {
          prevSite.total += 1;
          if (docErro) prevSite.comErro += 1;
        } else {
          siteMap.set(siteKey, {
            siteId: docSiteId,
            nome: docSiteNome || "Não informado",
            msan: docSiteMsan,
            total: 1,
            comErro: docErro ? 1 : 0,
          });
        }

        // Serviço
        const srvKey = docTipoServico || "Não informado";
        servicoMap.set(srvKey, (servicoMap.get(srvKey) || 0) + 1);

        // Empresa
        const empKey = docEmpresa || "Não informada";
        empresaMap.set(empKey, (empresaMap.get(empKey) || 0) + 1);

        // Técnico
        const tecKey = docTecnicoId || docTecnicoNome || "Não informado";
        const prevTec = tecnicoMap.get(tecKey);
        if (prevTec) {
          prevTec.total += 1;
          if (docErro) prevTec.comErro += 1;
        } else {
          tecnicoMap.set(tecKey, {
            tecnicoId: docTecnicoId,
            nome: docTecnicoNome || "Não informado",
            total: 1,
            comErro: docErro ? 1 : 0,
          });
        }
      }

      let emAndamentoAgora = emAndamentoNoPeriodo;
      if (activeSnap) {
        let countActive = 0;
        activeSnap.forEach((doc) => {
          const d = doc.data() || {};
          if (Boolean(d.aprovado) && !Boolean(d.erro)) {
            countActive += 1;
          }
        });
        emAndamentoAgora = countActive;
      }

      const calcPct = (val) => (total > 0 ? Math.round((val / total) * 100) : 0);

      const porCredencial = Array.from(credencialMap.entries())
        .map(([label, value]) => ({ label, value, pct: calcPct(value) }))
        .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));

      const topSites = Array.from(siteMap.values())
        .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"))
        .slice(0, 5);

      const topServicos = Array.from(servicoMap.entries())
        .map(([label, count]) => ({ label, total: count, pct: calcPct(count) }))
        .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "pt-BR"))
        .slice(0, 5);

      const empresas = Array.from(empresaMap.entries())
        .map(([label, count]) => ({ label, total: count }))
        .sort(
          (a, b) => b.total - a.total || a.label.localeCompare(b.label, "pt-BR")
        );

      const topEmpresas = empresas
        .map((e) => ({ ...e, pct: calcPct(e.total) }))
        .slice(0, 5);

      const topTecnicos = Array.from(tecnicoMap.values())
        .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"))
        .slice(0, 5);

      const porPeriodoDia = turnoBuckets.map((t) => ({
        ...t,
        pct: calcPct(t.total),
      }));

      return NextResponse.json({
        periodo: {
          todos: isAllPeriod,
          dataInicio: resolvedInicio,
          dataFim: resolvedFim,
          dias,
          granularidade,
          truncated,
          limite: DASHBOARD_MAX_DOCS,
        },
        kpis: {
          total,
          aprovados,
          naoAprovados,
          taxaAprovacao: calcPct(aprovados),
          comErro,
          taxaErro: calcPct(comErro),
          emAndamentoNoPeriodo,
          emAndamentoAgora,
          finalizados,
          tempoMedioMinutos:
            duracaoCount > 0 ? Math.round(duracaoSumMin / duracaoCount) : null,
          tecnicosUnicos: tecnicosSet.size,
          sitesUnicos: sitesSet.size,
        },
        evolucao,
        porCredencial,
        topSites,
        topServicos,
        topEmpresas,
        empresas,
        topTecnicos,
        porPeriodoDia,
      });
    }

    const filters = parseAccessFilters(searchParams);
    const dataInicio = (searchParams.get("dataInicio") || "").trim();
    const dataFim = (searchParams.get("dataFim") || "").trim();
    const allParam =
      (searchParams.get("all") || "").trim().toLowerCase() === "true";
    const limitRaw = Number.parseInt(searchParams.get("limit") || "30", 10);
    const resultLimit = Math.max(
      30,
      Math.min(500, Number.isFinite(limitRaw) ? limitRaw : 30)
    );

    if (Boolean(dataInicio) !== Boolean(dataFim)) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error:
            "Informe tanto a data inicial quanto a data final, ou limpe o período para buscar todos os acessos.",
        },
        { status: 400 }
      );
    }

    const hasDateRange = Boolean(dataInicio && dataFim);
    const hasSecondary = hasSecondaryFilters(filters);
    const hasAnyFilter = Boolean(allParam || hasDateRange || hasSecondary);

    if (!hasAnyFilter) {
      const snap = await centraisDb
        .collection(ACESSOS_COLLECTION)
        .orderBy("dataEntrada", "desc")
        .limit(30)
        .get();

      const acessos = [];
      snap.forEach((doc) => {
        acessos.push(formatAcessoResponse(doc.id, doc.data()));
      });

      return NextResponse.json({
        acessos,
        hasMore: false,
        totalFiltrado: acessos.length,
        minhasPermissoes: auth.access?.acoes || {},
      });
    }

    let docs = [];

    if (!hasDateRange) {
      const scanSnap = await centraisDb
        .collection(ACESSOS_COLLECTION)
        .orderBy("dataEntrada", "desc")
        .limit(DASHBOARD_MAX_DOCS)
        .get();
      docs = scanSnap.docs;
    } else {
      const inicioDate = new Date(`${dataInicio}T00:00:00.000-03:00`);
      const fimDate = new Date(`${dataFim}T23:59:59.999-03:00`);

      if (
        Number.isNaN(inicioDate.getTime()) ||
        Number.isNaN(fimDate.getTime()) ||
        inicioDate.getTime() > fimDate.getTime()
      ) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Período inválido. Verifique as datas informadas.",
          },
          { status: 400 }
        );
      }

      const inicioTs = Timestamp.fromDate(inicioDate);
      const fimTs = Timestamp.fromDate(fimDate);

      const useInMemoryScan = hasInMemoryOnlyFilters(filters);

      if (useInMemoryScan) {
        const scanSnap = await centraisDb
          .collection(ACESSOS_COLLECTION)
          .where("dataEntrada", ">=", inicioTs)
          .where("dataEntrada", "<=", fimTs)
          .orderBy("dataEntrada", "desc")
          .limit(DASHBOARD_MAX_DOCS)
          .get();
        docs = scanSnap.docs;
      } else {
        try {
          let query = centraisDb
            .collection(ACESSOS_COLLECTION)
            .where("dataEntrada", ">=", inicioTs)
            .where("dataEntrada", "<=", fimTs);

          if (filters.siteId)
            query = query.where("siteId", "==", filters.siteId);
          if (filters.tecnicoId)
            query = query.where("tecnicoId", "==", filters.tecnicoId);
          if (filters.aprovado === "true")
            query = query.where("aprovado", "==", true);
          if (filters.aprovado === "false")
            query = query.where("aprovado", "==", false);

          query = query.orderBy("dataEntrada", "desc").limit(resultLimit + 1);

          const snap = await query.get();
          docs = snap.docs;
        } catch (err) {
          if (err?.code === 9 || String(err?.message || "").includes("index")) {
            const fallbackSnap = await centraisDb
              .collection(ACESSOS_COLLECTION)
              .where("dataEntrada", ">=", inicioTs)
              .where("dataEntrada", "<=", fimTs)
              .orderBy("dataEntrada", "desc")
              .limit(hasSecondary ? resultLimit * 4 : resultLimit + 1)
              .get();
            docs = fallbackSnap.docs;
          } else {
            throw err;
          }
        }
      }
    }

    const filtrados = [];
    for (const doc of docs) {
      const raw = doc.data() || {};
      if (!matchesAccessFilters(raw, filters)) continue;
      filtrados.push(formatAcessoResponse(doc.id, raw));
    }

    const hasMore = filtrados.length > resultLimit;
    const acessos = filtrados.slice(0, resultLimit);

    return NextResponse.json({
      acessos,
      hasMore,
      totalFiltrado: filtrados.length,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[TELECOM_HISTORICO_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar histórico de acessos.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/telecom/tecnicos/historico
// Exige permissão estrita 'editar_acessos_tecnicos'
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      acao: "editar_acessos_tecnicos",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!centraisDb || !adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço de banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do acesso é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = centraisDb.collection(ACESSOS_COLLECTION).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro de acesso não encontrado." },
        { status: 404 }
      );
    }

    const tipoCredencial =
      typeof body?.tipoCredencial === "string"
        ? body.tipoCredencial.trim()
        : "";
    if (!TIPOS_CREDENCIAL.includes(tipoCredencial)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Tipo de credencial inválido." },
        { status: 400 }
      );
    }

    const codigoCredencial =
      tipoCredencial === "Lista Vertis"
        ? ""
        : typeof body?.codigoCredencial === "string"
        ? body.codigoCredencial.trim()
        : "";

    if (tipoCredencial !== "Lista Vertis" && !codigoCredencial) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Informe o código da credencial." },
        { status: 400 }
      );
    }

    const tipoServico =
      typeof body?.tipoServico === "string" ? body.tipoServico.trim() : "";
    if (!TIPOS_SERVICO.includes(tipoServico)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Tipo de serviço inválido." },
        { status: 400 }
      );
    }

    const dataEntradaTs = parseTimestampInput(body?.dataEntrada);
    if (!dataEntradaTs) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Data de entrada inválida." },
        { status: 400 }
      );
    }

    let dataSaidaTs = null;
    if (body?.dataSaida) {
      dataSaidaTs = parseTimestampInput(body.dataSaida);
      if (!dataSaidaTs) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Data de saída inválida." },
          { status: 400 }
        );
      }
      if (dataSaidaTs.toMillis() <= dataEntradaTs.toMillis()) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "A data de saída deve ser posterior à data de entrada.",
          },
          { status: 400 }
        );
      }
    }

    const existing = docSnap.data() || {};
    const updateData = {
      aprovado: Boolean(body?.aprovado),
      erro: Boolean(body?.erro),
      tipoCredencial,
      codigoCredencial,
      tipoServico,
      empresa: typeof body?.empresa === "string" ? body.empresa.trim() : "",
      dataEntrada: dataEntradaTs,
      dataSaida: dataSaidaTs,
      atualizadoEm: Timestamp.now(),
      atualizadoPorUid: auth.access.uid,
    };

    await docRef.update(updateData);

    await auditLog("acesso_tecnico_editado", {
      ip,
      uid: auth.access.uid,
      acessoId: id,
    });

    return NextResponse.json({
      success: true,
      acesso: formatAcessoResponse(id, { ...existing, ...updateData }),
    });
  } catch (error) {
    console.error("[TELECOM_HISTORICO_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível atualizar o acesso." },
      { status: 500 }
    );
  }
}

// DELETE /api/inteligencia/telecom/tecnicos/historico?id=...
// Exige permissão estrita 'excluir_acesso_tecnicos'
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      acao: "excluir_acesso_tecnicos",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do acesso é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = centraisDb.collection(ACESSOS_COLLECTION).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro de acesso não encontrado." },
        { status: 404 }
      );
    }

    await docRef.delete();

    await auditLog("acesso_tecnico_excluido", {
      ip,
      uid: auth.access.uid,
      acessoId: id,
    });

    return NextResponse.json({
      success: true,
      id,
      message: "Acesso excluído com sucesso.",
    });
  } catch (error) {
    console.error("[TELECOM_HISTORICO_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível excluir o acesso." },
      { status: 500 }
    );
  }
}
