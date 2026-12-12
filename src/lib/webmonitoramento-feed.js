import "server-only";
import { getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { app, adminDb, webmonitoramentoDb } from "@/lib/firebase";
import { getRequiredRoutePermission, hasPermission } from "@/lib/access";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";

const PERMISSAO_VISUALIZAR_INTERNO = "visualizar_webmonitoramento";
const PERMISSAO_EDITAR_SENTIMENTO = "editar_sentimento_webmonitoramento";

export const MODULO_FEED_CONFIG = {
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

export const WEBMONITORAMENTO_MODULOS = Object.keys(MODULO_FEED_CONFIG);

export const FEED_SELECT_FIELDS = [
  "cliente_id",
  "clienteId",
  "dataPublicacao",
  "timestampPublicacao",
  "recebidoEm",
  "criadoEm",
  "data",
  "firstSeen",
  "lastSeen",
  "titulo",
  "title",
  "resumo",
  "sentimento",
  "sentimentoEditado",
  "fonte",
  "plataforma",
  "redeSocial",
  "urlNoticia",
  "url",
  "uf",
  "cidade",
  "bairro",
  "endereco",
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
  "price",
  "previousPrice",
  "priceDropped",
  "currency",
  "imageUrl",
];

export function getWebmonFirestore() {
  if (webmonitoramentoDb) return webmonitoramentoDb;
  const activeApp = app || getApps()[0] || null;
  if (!activeApp) return null;
  try {
    return getFirestore(activeApp, "webmonitoramento");
  } catch (err) {
    console.error("[WEBMONITORAMENTO_FEED_DB_INIT]", err?.message || err);
    return null;
  }
}

export function getFeedRoutePermission() {
  return getRequiredRoutePermission("/webmonitoramento/feed") || null;
}

export function getModulosContratadosAtivos(modulosContratados) {
  if (!modulosContratados || typeof modulosContratados !== "object") {
    return [];
  }
  return WEBMONITORAMENTO_MODULOS.filter(
    (mod) => modulosContratados?.[mod]?.ativo === true
  );
}

export function parseTimestampMs(raw) {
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

export function normalizeSentimento(raw) {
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

function cleanHtmlEntities(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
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

const MARKETPLACE_FONTE_LABELS = {
  facebook: "Facebook Marketplace",
  olx: "OLX",
  mercadolivre: "Mercado Livre",
};

export function formatFonteLabel(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const mapped = MARKETPLACE_FONTE_LABELS[trimmed.toLowerCase()];
  return mapped || trimmed;
}

export function mapFeedDoc(docSnap, { includeFullText = false } = {}) {
  const data = docSnap.data() || {};

  const publishedMs =
    parseTimestampMs(data.dataPublicacao) ??
    parseTimestampMs(data.timestampPublicacao) ??
    parseTimestampMs(data.data) ??
    parseTimestampMs(data.criadoEm) ??
    parseTimestampMs(data.recebidoEm) ??
    parseTimestampMs(data.firstSeen) ??
    parseTimestampMs(data.lastSeen);

  const receivedMs =
    parseTimestampMs(data.recebidoEm) ??
    parseTimestampMs(data.lastSeen) ??
    publishedMs;

  const urlNoticia =
    (typeof data.urlNoticia === "string" && data.urlNoticia.trim()) ||
    (typeof data.url === "string" && data.url.trim()) ||
    "";

  const rawFonte =
    (typeof data.fonte === "string" && data.fonte.trim()) ||
    (typeof data.plataforma === "string" && data.plataforma.trim()) ||
    (typeof data.redeSocial === "string" && data.redeSocial.trim()) ||
    extractDomainFromUrl(urlNoticia) ||
    "Fonte não informada";
  const fonte = formatFonteLabel(rawFonte) || "Fonte não informada";

  const titulo =
    cleanHtmlEntities(data.titulo) ||
    cleanHtmlEntities(data.title) ||
    cleanHtmlEntities(data.resumo) ||
    "Publicação sem título";

  let resumo = cleanHtmlEntities(data.resumo);
  if (resumo && fonte && resumo.endsWith(fonte)) {
    const trimmed = resumo.slice(0, resumo.length - fonte.length).trim();
    if (trimmed.length > 10) resumo = trimmed;
  }
  if (resumo === titulo) {
    resumo = "";
  }

  const uf = typeof data.uf === "string" ? data.uf.trim().toUpperCase() : "";
  const cidade = typeof data.cidade === "string" ? data.cidade.trim() : "";
  const bairro = typeof data.bairro === "string" ? data.bairro.trim() : "";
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
    "Sem categoria";

  const marcas = normalizeStringList(
    data.marcasEncontradas ?? data.marcas ?? data.marca
  );

  const palavrasChave = normalizeStringList(
    data["palavras-chave"] ?? data.palavrasChave ?? data.keywords,
    { lowercase: true }
  );

  const hashtags = normalizeStringList(data.hashtags, {
    lowercase: true,
    stripPrefix: "#",
  }).map((h) => `#${h}`);

  const perfis = normalizeStringList(
    data.perfis ?? data.perfil ?? data.autor ?? data.username ?? data.usuario,
    { stripPrefix: "@" }
  );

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

  const mapped = {
    id: docSnap.id,
    ts: publishedMs,
    recebidoMs: receivedMs,
    titulo,
    resumo,
    sentimento: normalizeSentimento(data.sentimento),
    sentimentoEditado: Boolean(data.sentimentoEditado),
    fonte,
    urlNoticia,
    uf,
    cidade,
    bairro,
    cidadeUf,
    marketplaceLocation,
    classificacao,
    pesquisa,
    pesquisas,
    price,
    previousPrice,
    priceDropped,
    currency,
    imageUrl,
    marcas,
    palavrasChave,
    hashtags,
    perfis,
  };

  if (includeFullText) {
    const rawTexto =
      (typeof data.texto === "string" && data.texto.trim()) ||
      (typeof data.Texto === "string" && data.Texto.trim()) ||
      (typeof data.TEXTO === "string" && data.TEXTO.trim()) ||
      (typeof data.textoCompleto === "string" && data.textoCompleto.trim()) ||
      (typeof data.conteudo === "string" && data.conteudo.trim()) ||
      (typeof data.descricao === "string" && data.descricao.trim()) ||
      "";
    mapped.textoCompleto = rawTexto;
    mapped.endereco =
      typeof data.endereco === "string" ? data.endereco.trim() : "";
  }

  return mapped;
}

export async function resolveFeedUserContext(access) {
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
  const podeEditarSentimento = hasPermission(
    access,
    PERMISSAO_EDITAR_SENTIMENTO,
    { strict: true }
  );

  return {
    uid,
    nome: userData.nome || "",
    email: userData.email || "",
    isUsuarioCliente,
    userClienteId,
    podeVisualizarInterno,
    podeEditarSentimento,
  };
}
