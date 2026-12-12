import { NextResponse } from "next/server";
import { getApps } from "firebase-admin/app";
import { Filter, getFirestore } from "firebase-admin/firestore";
import { app, adminDb, webmonitoramentoDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getRequiredRoutePermission, hasPermission } from "@/lib/access";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";

const PERMISSAO_VISUALIZAR_INTERNO = "visualizar_webmonitoramento";

const SELECT_METADATA_FIELDS = [
  "cliente_id",
  "clienteId",
  "dataPublicacao",
  "timestampPublicacao",
  "recebidoEm",
  "criadoEm",
  "data",
  "firstSeen",
  "lastSeen",
  "sentimento",
  "fonte",
  "plataforma",
  "redeSocial",
  "urlNoticia",
  "url",
  "uf",
  "cidade",
  "location",
  "classificacao",
  "assunto",
  "marcasEncontradas",
  "marcas",
  "marca",
  "palavras-chave",
  "palavrasChave",
  "keywords",
  "hashtags",
  "perfis",
  "perfil",
  "autor",
  "username",
  "usuario",
  "pesquisa",
  "pesquisas",
  "titulo",
  "title",
  "resumo",
  "price",
  "previousPrice",
  "priceDropped",
  "currency",
  "imageUrl",
];

function getWebmonFirestore() {
  if (webmonitoramentoDb) return webmonitoramentoDb;
  const activeApp = app || getApps()[0] || null;
  if (!activeApp) return null;
  try {
    return getFirestore(activeApp, "webmonitoramento");
  } catch (err) {
    console.error("[WEBMONITORAMENTO_DB_INIT]", err?.message || err);
    return null;
  }
}

const MODULO_CONFIG = {
  monitoramentoWebSentimento: {
    configKey: "sentimento",
    collection: "webmonitoramento",
  },
  monitoramentoWebCargas: {
    configKey: "cargas",
    collection: "webmonitoramento_cargas",
  },
  monitoramentoWebRedesSociais: {
    configKey: "redesSociais",
    collection: "webmonitoramento_redesSociais",
  },
  monitoramentoWebMarketplace: {
    configKey: "marketplace",
    collection: "webmonitoramento_marketplace",
  },
};

const MARKETPLACE_FONTE_LABELS = {
  facebook: "Facebook Marketplace",
  olx: "OLX",
  mercadolivre: "Mercado Livre",
};

function formatFonteLabel(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return MARKETPLACE_FONTE_LABELS[trimmed.toLowerCase()] || trimmed;
}

const WEBMONITORAMENTO_MODULOS = Object.keys(MODULO_CONFIG);

function getRoutePermission() {
  return getRequiredRoutePermission("/webmonitoramento/dashboards") || null;
}

function getModulosContratadosAtivos(modulosContratados) {
  if (!modulosContratados || typeof modulosContratados !== "object") {
    return [];
  }
  return WEBMONITORAMENTO_MODULOS.filter(
    (mod) => modulosContratados?.[mod]?.ativo === true
  );
}

function parseTimestampMs(raw) {
  if (!raw) return null;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 1e11 ? raw * 1000 : raw;
  }
  if (typeof raw?.toMillis === "function") {
    return raw.toMillis();
  }
  if (typeof raw?.toDate === "function") {
    return raw.toDate().getTime();
  }
  if (typeof raw === "object") {
    if (typeof raw._seconds === "number") {
      return raw._seconds * 1000 + Math.floor((raw._nanoseconds || 0) / 1e6);
    }
    if (typeof raw.seconds === "number") {
      return raw.seconds * 1000 + Math.floor((raw.nanoseconds || 0) / 1e6);
    }
    const mongoLong = raw?.$date?.$numberLong ?? raw?.$date;
    if (mongoLong !== undefined) {
      const parsed =
        typeof mongoLong === "number"
          ? mongoLong
          : Number.parseInt(String(mongoLong), 10);
      if (Number.isFinite(parsed)) return parsed;
      const d = new Date(mongoLong).getTime();
      if (Number.isFinite(d)) return d;
    }
  }
  if (typeof raw === "string") {
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && raw.trim() !== "") {
      return asNum < 1e11 ? asNum * 1000 : asNum;
    }
    const parsed = new Date(raw).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeSentimento(raw) {
  if (typeof raw !== "string") return "NEUTRO";
  const upper = raw.trim().toUpperCase();
  if (upper.startsWith("POS")) return "POSITIVO";
  if (upper.startsWith("NEG")) return "NEGATIVO";
  return "NEUTRO";
}

function normalizeStringList(raw, { lowercase = false, stripPrefix = "" } = {}) {
  let items = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    items = raw.split(/[,;]+/);
  }

  const seen = new Set();
  const result = [];

  for (const entry of items) {
    if (typeof entry !== "string") continue;
    let val = entry.trim();
    if (stripPrefix) {
      while (val.startsWith(stripPrefix)) {
        val = val.slice(stripPrefix.length).trim();
      }
    }
    if (!val) continue;
    if (lowercase) val = val.toLocaleLowerCase("pt-BR");
    const key = val.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(val);
  }

  return result;
}

function extractDomainFromUrl(urlStr) {
  if (typeof urlStr !== "string" || !urlStr.trim()) return "";
  try {
    const u = new URL(urlStr.trim());
    return u.hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function parseDateParam(dateStr, isEndOfDay = false) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return null;
  }
  // Considera horário de Brasília (-03:00) para alinhar com os dias exibidos ao usuário
  const suffix = isEndOfDay ? "T23:59:59.999-03:00" : "T00:00:00.000-03:00";
  const ms = new Date(`${dateStr.trim()}${suffix}`).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function getDefaultDateRangeMs() {
  const now = Date.now();
  // Ajusta para o dia atual em -03:00
  const brOffsetMs = -3 * 60 * 60 * 1000;
  const brNow = new Date(now + brOffsetMs);
  const year = brNow.getUTCFullYear();
  const month = String(brNow.getUTCMonth() + 1).padStart(2, "0");
  const day = String(brNow.getUTCDate()).padStart(2, "0");
  const todayStr = `${year}-${month}-${day}`;

  const endMs = parseDateParam(todayStr, true) ?? now;
  const startDate = new Date(endMs - 6 * 24 * 60 * 60 * 1000 + brOffsetMs);
  const sYear = startDate.getUTCFullYear();
  const sMonth = String(startDate.getUTCMonth() + 1).padStart(2, "0");
  const sDay = String(startDate.getUTCDate()).padStart(2, "0");
  const startStr = `${sYear}-${sMonth}-${sDay}`;
  const startMs = parseDateParam(startStr, false) ?? endMs - 7 * 24 * 60 * 60 * 1000;

  return { startMs, endMs, startStr, endStr: todayStr };
}

async function resolveUserContext(access) {
  const uid = access.uid;
  const userSnap = await getUsuarioDocSnapshot(uid, { role: access.role });
  const userData = userSnap?.exists ? userSnap.data() || {} : {};

  const userClienteId =
    typeof userData.clienteId === "string" && userData.clienteId.trim()
      ? userData.clienteId.trim()
      : null;

  const isUsuarioCliente = Boolean(userClienteId);
  const podeVisualizarInterno =
    !isUsuarioCliente &&
    hasPermission(access, PERMISSAO_VISUALIZAR_INTERNO, {
      strict: true,
    });

  return {
    uid,
    nome: userData.nome || "",
    email: userData.email || "",
    userClienteId,
    isUsuarioCliente,
    podeVisualizarInterno,
  };
}

async function queryCollectionItems({
  db,
  collectionName,
  clienteId,
  fetchStartMs,
  fetchEndMs,
}) {
  const colRef = db.collection(collectionName);
  const startTs = Timestamp.fromMillis(fetchStartMs);
  const endTs = Timestamp.fromMillis(fetchEndMs);

  try {
    const snap = await colRef
      .where("clienteId", "==", clienteId)
      .where("dataPublicacao", ">=", startTs)
      .where("dataPublicacao", "<=", endTs)
      .select(...SELECT_METADATA_FIELDS)
      .limit(5000)
      .get();

    if (!snap.empty) {
      return { docs: snap.docs, usedDateFilterInQuery: true };
    }
  } catch (err) {
    const isMissingIndex =
      err?.code === 9 ||
      String(err?.message || "").includes("FAILED_PRECONDITION") ||
      String(err?.message || "").includes("requires an index");

    if (!isMissingIndex) throw err;
  }

  const unifiedSnap = await colRef
    .where(
      Filter.or(
        Filter.where("clienteId", "==", clienteId),
        Filter.where("cliente_id", "==", clienteId)
      )
    )
    .select(...SELECT_METADATA_FIELDS)
    .limit(4000)
    .get();

  return { docs: unifiedSnap.docs, usedDateFilterInQuery: false };
}

function normalizeDocument(docSnap, candidateTermsLower) {
  const data = docSnap.data() || {};

  const ts =
    parseTimestampMs(data.dataPublicacao) ??
    parseTimestampMs(data.timestampPublicacao) ??
    parseTimestampMs(data.data) ??
    parseTimestampMs(data.criadoEm) ??
    parseTimestampMs(data.recebidoEm) ??
    parseTimestampMs(data.firstSeen) ??
    parseTimestampMs(data.lastSeen);

  const sentimento = normalizeSentimento(data.sentimento);

  const rawFonte =
    (typeof data.fonte === "string" && data.fonte.trim()) ||
    (typeof data.plataforma === "string" && data.plataforma.trim()) ||
    (typeof data.redeSocial === "string" && data.redeSocial.trim()) ||
    extractDomainFromUrl(data.urlNoticia || data.url) ||
    "Não informada";
  const fonte = formatFonteLabel(rawFonte) || "Não informada";

  const uf =
    typeof data.uf === "string" ? data.uf.trim().toUpperCase() : "";
  const cidade =
    typeof data.cidade === "string" ? data.cidade.trim() : "";
  const cidadeUf = cidade && uf ? `${cidade} - ${uf}` : "";
  const marketplaceLocation =
    typeof data.location === "string" ? data.location.trim() : "";

  const pesquisas = normalizeStringList(data.pesquisas);
  const pesquisa =
    (typeof data.pesquisa === "string" && data.pesquisa.trim()) ||
    pesquisas[0] ||
    "";

  const classificacao =
    (typeof data.classificacao === "string" && data.classificacao.trim()) ||
    (typeof data["classificação"] === "string" && data["classificação"].trim()) ||
    (typeof data.assunto === "string" && data.assunto.trim()) ||
    pesquisa ||
    "Sem classificação";

  const marcas = normalizeStringList(
    data.marcasEncontradas ?? data.marcas ?? data.marca
  );

  const palavrasChave = normalizeStringList(
    data["palavras-chave"] ?? data.palavrasChave ?? data.keywords,
    { lowercase: true }
  );

  const rawHashtags = normalizeStringList(data.hashtags, {
    lowercase: true,
    stripPrefix: "#",
  }).map((h) => `#${h}`);

  const rawPerfis = normalizeStringList(
    data.perfis ?? data.perfil ?? data.autor ?? data.username ?? data.usuario,
    { stripPrefix: "@" }
  );

  // Verifica presença de termos configurados pelo cliente no documento (sem trafegar Texto completo para o front)
  const searchableBlob = [
    typeof data.titulo === "string" ? data.titulo : "",
    typeof data.title === "string" ? data.title : "",
    typeof data.resumo === "string" ? data.resumo : "",
    pesquisa,
    ...pesquisas,
    typeof data.Texto === "string" ? data.Texto : "",
    typeof data.texto === "string" ? data.texto : "",
    ...marcas,
    ...palavrasChave,
    ...rawHashtags,
    ...rawPerfis,
  ]
    .join(" ")
    .toLocaleLowerCase("pt-BR");

  // Extrai hashtags mencionadas no texto caso não exista campo hashtags explícito
  const extractedHashtags = new Set(rawHashtags);
  const hashMatches = searchableBlob.match(/#[\p{L}\p{N}_]+/gu);
  if (hashMatches) {
    for (const hm of hashMatches.slice(0, 30)) {
      extractedHashtags.add(hm.toLocaleLowerCase("pt-BR"));
    }
  }

  const matchedTerms = [];
  for (const term of candidateTermsLower) {
    if (!term) continue;
    const cleanTerm = term.replace(/^[#@]+/, "");
    if (!cleanTerm) continue;
    if (searchableBlob.includes(cleanTerm)) {
      matchedTerms.push(term);
    }
  }

  const titulo =
    (typeof data.titulo === "string" && data.titulo.trim()) ||
    (typeof data.title === "string" && data.title.trim()) ||
    (typeof data.resumo === "string" &&
      data.resumo.replace(/&nbsp;/gi, " ").trim()) ||
    "Publicação sem título";

  const urlNoticia =
    (typeof data.urlNoticia === "string" && data.urlNoticia.trim()) ||
    (typeof data.url === "string" && data.url.trim()) ||
    "";

  const price =
    typeof data.price === "number" && Number.isFinite(data.price)
      ? data.price
      : null;
  const previousPrice =
    typeof data.previousPrice === "number" && Number.isFinite(data.previousPrice)
      ? data.previousPrice
      : null;
  const priceDropped = Boolean(data.priceDropped);
  const currency =
    typeof data.currency === "string" && data.currency.trim()
      ? data.currency.trim()
      : "BRL";
  const imageUrl =
    typeof data.imageUrl === "string" && data.imageUrl.trim()
      ? data.imageUrl.trim()
      : null;

  return {
    id: docSnap.id,
    ts,
    titulo,
    urlNoticia,
    sentimento,
    fonte,
    uf,
    cidade,
    cidadeUf,
    marketplaceLocation,
    classificacao,
    marcas,
    palavrasChave,
    hashtags: Array.from(extractedHashtags),
    perfis: rawPerfis,
    pesquisa,
    pesquisas,
    price,
    previousPrice,
    priceDropped,
    currency,
    imageUrl,
    matchedTerms,
  };
}

export async function GET(request) {
  try {
    const auth = await authorize({ rota: getRoutePermission(), request });
    if (!auth.ok) return auth.response;

    const webmonDb = getWebmonFirestore();

    if (!adminDb || !webmonDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const ctx = await resolveUserContext(auth.access);

    // Usuário interno precisa explicitamente da permissão visualizar_webmonitoramento (strict: true, inclusive admin)
    if (!ctx.isUsuarioCliente && !ctx.podeVisualizarInterno) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui permissão para visualizar as dashboards de clientes.",
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";
    const queryModulo = searchParams.get("modulo")?.trim() || "";
    const onlyData = searchParams.get("onlyData") === "1";

    const defaultRange = getDefaultDateRangeMs();
    const deParam = searchParams.get("de")?.trim() || "";
    const ateParam = searchParams.get("ate")?.trim() || "";

    const startMs = parseDateParam(deParam, false) ?? defaultRange.startMs;
    const endMs = parseDateParam(ateParam, true) ?? defaultRange.endMs;
    const effectiveStartMs = Math.min(startMs, endMs);
    const effectiveEndMs = Math.max(startMs, endMs);

    let clientesDisponiveis = [];
    let targetClienteId = null;
    let targetClienteData = null;

    if (ctx.isUsuarioCliente) {
      targetClienteId = ctx.userClienteId;
      const clienteSnap = await adminDb
        .collection("clientes")
        .doc(targetClienteId)
        .get();

      if (!clienteSnap.exists) {
        return NextResponse.json(
          {
            code: "NOT_FOUND",
            error: "O cliente vinculado ao seu usuário não foi encontrado.",
          },
          { status: 404 }
        );
      }

      targetClienteData = clienteSnap.data() || {};
    } else {
      if (!onlyData) {
        const clientesSnap = await adminDb.collection("clientes").get();
        clientesSnap.forEach((doc) => {
          const data = doc.data() || {};
          const modulosAtivos = getModulosContratadosAtivos(
            data.modulosContratados
          );
          if (modulosAtivos.length === 0) return;

          clientesDisponiveis.push({
            id: doc.id,
            nome: data.nome || "Cliente sem nome",
            corSistema: data.corSistema || "#3b82f6",
            modulosAtivos,
          });
        });

        clientesDisponiveis.sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR")
        );
      }

      targetClienteId = queryClienteId || null;

      if (targetClienteId) {
        const clienteSnap = await adminDb
          .collection("clientes")
          .doc(targetClienteId)
          .get();

        if (!clienteSnap.exists) {
          return NextResponse.json(
            {
              code: "NOT_FOUND",
              error: "O cliente selecionado não foi encontrado.",
            },
            { status: 404 }
          );
        }

        targetClienteData = clienteSnap.data() || {};
      }
    }

    // Se usuário interno ainda não escolheu um cliente, retorna apenas a lista de clientes (zero leituras em webmonitoramentoDb)
    if (!targetClienteId || !targetClienteData) {
      return NextResponse.json({
        usuario: {
          uid: ctx.uid,
          nome: ctx.nome,
          isInterno: !ctx.isUsuarioCliente,
        },
        clientesDisponiveis,
        cliente: null,
        moduloAtivo: null,
        moduloConfig: null,
        periodo: {
          de: deParam || defaultRange.startStr,
          ate: ateParam || defaultRange.endStr,
          startMs: effectiveStartMs,
          endMs: effectiveEndMs,
        },
        items: [],
        serverNowMs: Date.now(),
      });
    }

    const modulosAtivos = getModulosContratadosAtivos(
      targetClienteData.modulosContratados
    );

    if (modulosAtivos.length === 0) {
      return NextResponse.json({
        usuario: {
          uid: ctx.uid,
          nome: ctx.nome,
          isInterno: !ctx.isUsuarioCliente,
        },
        ...(!onlyData ? { clientesDisponiveis } : {}),
        cliente: {
          id: targetClienteId,
          nome: targetClienteData.nome || "Cliente",
          corSistema: targetClienteData.corSistema || "#3b82f6",
          modulosAtivos: [],
        },
        moduloAtivo: null,
        moduloConfig: null,
        periodo: {
          de: deParam || defaultRange.startStr,
          ate: ateParam || defaultRange.endStr,
          startMs: effectiveStartMs,
          endMs: effectiveEndMs,
        },
        items: [],
        serverNowMs: Date.now(),
      });
    }

    const activeModulo = modulosAtivos.includes(queryModulo)
      ? queryModulo
      : modulosAtivos[0];

    const modInfo = MODULO_CONFIG[activeModulo];
    const rawModuloConfig =
      targetClienteData?.webmonitoramento?.config?.[modInfo.configKey] || {};

    let moduloConfig;
    if (modInfo.configKey === "redesSociais") {
      moduloConfig = {
        tipo: "redesSociais",
        hashtags: Array.isArray(rawModuloConfig.hashtags)
          ? rawModuloConfig.hashtags
          : [],
        keywords: Array.isArray(rawModuloConfig.keywords)
          ? rawModuloConfig.keywords
          : [],
        perfis: Array.isArray(rawModuloConfig.perfis)
          ? rawModuloConfig.perfis
          : [],
      };
    } else if (modInfo.configKey === "marketplace") {
      const cidadesMap = new Map();
      const buscasMap = new Map();
      const plataformasSet = new Set();

      for (const plat of ["facebook", "olx", "mercadolivre"]) {
        const list = Array.isArray(rawModuloConfig?.[plat])
          ? rawModuloConfig[plat]
          : [];
        for (const entry of list) {
          if (!entry || typeof entry !== "object" || entry.enabled === false) {
            continue;
          }
          plataformasSet.add(formatFonteLabel(plat));
          const q = typeof entry.query === "string" ? entry.query.trim() : "";
          if (q && !buscasMap.has(q.toLocaleLowerCase("pt-BR"))) {
            buscasMap.set(q.toLocaleLowerCase("pt-BR"), q);
          }
          const cid =
            typeof entry.cidade === "string" ? entry.cidade.trim() : "";
          const uf =
            typeof entry.uf === "string" ? entry.uf.trim().toUpperCase() : "";
          if (cid && uf) {
            const formatted = `${cid} - ${uf}`;
            if (!cidadesMap.has(formatted.toLocaleLowerCase("pt-BR"))) {
              cidadesMap.set(formatted.toLocaleLowerCase("pt-BR"), formatted);
            }
          }
        }
      }

      const buscas = Array.from(buscasMap.values());
      moduloConfig = {
        tipo: "marketplace",
        cidadesInteresse: Array.from(cidadesMap.values()),
        keywords: buscas,
        topKeywords: buscas.slice(0, 6),
        buscas,
        plataformas: Array.from(plataformasSet),
        query: buscas.map((b) => ({ classificacao: b, expressao: b })),
      };
    } else {
      moduloConfig = {
        tipo: modInfo.configKey,
        cidadesInteresse: Array.isArray(rawModuloConfig.cidadesInteresse)
          ? rawModuloConfig.cidadesInteresse
          : [],
        keywords: Array.isArray(rawModuloConfig.keywords)
          ? rawModuloConfig.keywords
          : [],
        topKeywords: Array.isArray(rawModuloConfig.topKeywords)
          ? rawModuloConfig.topKeywords
          : [],
        query: Array.isArray(rawModuloConfig.query)
          ? rawModuloConfig.query
          : [],
      };
    }

    // Termos configurados pelo cliente para detecção precisa nas notícias
    const candidateTermsLower = Array.from(
      new Set(
        [
          ...(moduloConfig.keywords || []),
          ...(moduloConfig.topKeywords || []),
          ...(moduloConfig.hashtags || []),
          ...(moduloConfig.perfis || []),
        ]
          .filter((t) => typeof t === "string" && t.trim())
          .map((t) => t.trim().toLocaleLowerCase("pt-BR"))
      )
    );

    const serverNowMs = Date.now();
    const last24hStartMs = serverNowMs - 24 * 60 * 60 * 1000;
    const periodLast24hStartMs = effectiveEndMs - 24 * 60 * 60 * 1000;
    const fetchStartMs = Math.min(
      effectiveStartMs,
      last24hStartMs,
      periodLast24hStartMs
    );
    const fetchEndMs = Math.max(effectiveEndMs, serverNowMs);

    const { docs } = await queryCollectionItems({
      db: webmonDb,
      collectionName: modInfo.collection,
      clienteId: targetClienteId,
      fetchStartMs,
      fetchEndMs,
    });

    const items = [];
    for (const docSnap of docs) {
      const normalized = normalizeDocument(docSnap, candidateTermsLower);
      if (!normalized.ts) continue;
      if (normalized.ts < fetchStartMs || normalized.ts > fetchEndMs) continue;
      items.push(normalized);
    }

    items.sort((a, b) => a.ts - b.ts);

    return NextResponse.json({
      usuario: {
        uid: ctx.uid,
        nome: ctx.nome,
        isInterno: !ctx.isUsuarioCliente,
      },
      ...(!onlyData ? { clientesDisponiveis } : {}),
      cliente: {
        id: targetClienteId,
        nome: targetClienteData.nome || "Cliente",
        corSistema: targetClienteData.corSistema || "#3b82f6",
        modulosAtivos,
      },
      moduloAtivo: activeModulo,
      moduloConfig,
      periodo: {
        de: deParam || defaultRange.startStr,
        ate: ateParam || defaultRange.endStr,
        startMs: effectiveStartMs,
        endMs: effectiveEndMs,
      },
      items,
      serverNowMs,
    });
  } catch (error) {
    console.error(
      "[WEBMONITORAMENTO_DASHBOARDS_GET]",
      error?.code,
      error?.message || error
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar os dados das dashboards.",
      },
      { status: 500 }
    );
  }
}
