import "server-only";
import { randomUUID } from "node:crypto";
import { adminDb, GeoPoint, Timestamp } from "@/lib/firebase";
import { serializeGeoPoint, parseCoordinateNumber } from "@/lib/geopoint";
import { normalizeUf } from "@/constants/brasil-ufs";
import {
  APOIO_STATUS_MAP,
  APOIO_SUBSTATUS_BY_STATUS,
  APOIO_SUBSTATUS_MAP,
  CATEGORIAS_RECRUTAMENTO,
  CATEGORIAS_RECRUTAMENTO_MAP,
  CRITICIDADES_MAP,
  CRITICIDADES_RECRUTAMENTO,
} from "@/constants/recrutamento";

export const APOIO_COLLECTION = "solicitacoes_apoio_recrutamento";
export const APOIO_QUERY_LIMIT = 40;

const CATEGORIAS_VALIDAS = new Set(CATEGORIAS_RECRUTAMENTO.map((c) => c.id));
const CRITICIDADES_VALIDAS = new Set(CRITICIDADES_RECRUTAMENTO.map((c) => c.id));
const STATUS_VALIDOS = new Set(Object.keys(APOIO_STATUS_MAP));

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

export function sanitizeApoioCategorias(raw) {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((c) => (typeof c === "string" ? c.trim() : ""))
        .filter((c) => CATEGORIAS_VALIDAS.has(c))
    )
  );
}

export function serializeApoioHistorico(rawHistorico) {
  if (!Array.isArray(rawHistorico)) return [];
  return rawHistorico
    .map((entry, idx) => ({
      id: typeof entry?.id === "string" && entry.id ? entry.id : `hist-${idx}`,
      tipo: typeof entry?.tipo === "string" ? entry.tipo : "tratativa",
      statusAnterior: entry?.statusAnterior || null,
      statusNovo: entry?.statusNovo || null,
      substatusNovo: entry?.substatusNovo || null,
      descricao: typeof entry?.descricao === "string" ? entry.descricao : "",
      autorUid: typeof entry?.autorUid === "string" ? entry.autorUid : "",
      autorNome:
        typeof entry?.autorNome === "string" && entry.autorNome
          ? entry.autorNome
          : "Operador",
      criadoEm: serializeTimestamp(entry?.criadoEm),
    }))
    .sort((a, b) => {
      const tA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const tB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return tB - tA;
    });
}

export function validateApoioStatusAndSubstatus(statusRaw, substatusRaw) {
  const status = typeof statusRaw === "string" ? statusRaw.trim() : "";
  if (!STATUS_VALIDOS.has(status)) {
    return {
      ok: false,
      error:
        "Status inválido. Utilize: solicitado, em_buscas, recrutado ou insucesso.",
    };
  }

  const allowedSubs = APOIO_SUBSTATUS_BY_STATUS[status] || null;
  const substatus =
    typeof substatusRaw === "string" ? substatusRaw.trim() : "";

  if (allowedSubs) {
    const validSubIds = new Set(allowedSubs.map((s) => s.id));
    if (!validSubIds.has(substatus)) {
      const labels = allowedSubs.map((s) => s.label).join(" ou ");
      return {
        ok: false,
        error: `Para o status "${APOIO_STATUS_MAP[status]?.label}", selecione o substatus: ${labels}.`,
      };
    }
    return { ok: true, status, substatus };
  }

  return { ok: true, status, substatus: null };
}

export function formatApoioResponse(id, data = {}) {
  const statusRaw =
    typeof data.status === "string" ? data.status : "solicitado";
  const status = STATUS_VALIDOS.has(statusRaw) ? statusRaw : "solicitado";
  const allowedSubs = APOIO_SUBSTATUS_BY_STATUS[status] || [];
  const substatusRaw =
    typeof data.substatus === "string" ? data.substatus : "";
  const substatus = allowedSubs.some((s) => s.id === substatusRaw)
    ? substatusRaw
    : null;

  return {
    id,
    protocolo: typeof data.protocolo === "string" ? data.protocolo : "",
    origem: typeof data.origem === "string" ? data.origem : "sgr",
    localizacao: serializeGeoPoint(data.localizacao),
    uf: typeof data.uf === "string" ? data.uf : "",
    cidade: typeof data.cidade === "string" ? data.cidade : "",
    enderecoReferencia:
      typeof data.enderecoReferencia === "string"
        ? data.enderecoReferencia
        : "",
    referenciaItem:
      typeof data.referenciaItem === "string" ? data.referenciaItem : "",
    criticidade: CRITICIDADES_VALIDAS.has(data.criticidade)
      ? data.criticidade
      : "media",
    categorias: sanitizeApoioCategorias(data.categorias),
    prazoDesejado:
      typeof data.prazoDesejado === "string" ? data.prazoDesejado : "",
    observacoes:
      typeof data.observacoes === "string" ? data.observacoes : "",
    status,
    substatus,
    solicitadoPorUid:
      typeof data.solicitadoPorUid === "string" ? data.solicitadoPorUid : "",
    solicitadoPorNome:
      typeof data.solicitadoPorNome === "string"
        ? data.solicitadoPorNome
        : "Operador",
    solicitadoPorEmail:
      typeof data.solicitadoPorEmail === "string"
        ? data.solicitadoPorEmail
        : "",
    historico: serializeApoioHistorico(data.historico),
    criadoEm: serializeTimestamp(data.criadoEm),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
  };
}

export function validateCreateApoioPayload(body) {
  const lat = parseCoordinateNumber(
    body?.latitude ?? body?.localizacao?.latitude
  );
  const lng = parseCoordinateNumber(
    body?.longitude ?? body?.localizacao?.longitude
  );

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    (lat === 0 && lng === 0)
  ) {
    return {
      ok: false,
      title: "Coordenadas inválidas",
      error: "Informe uma localização válida no mapa para solicitar apoio.",
    };
  }

  const ufRaw = typeof body?.uf === "string" ? body.uf.trim() : "";
  const uf = ufRaw ? normalizeUf(ufRaw) : "";
  if (ufRaw && !uf) {
    return {
      ok: false,
      title: "UF inválida",
      error: "A UF informada não é válida.",
    };
  }

  const cidade = typeof body?.cidade === "string" ? body.cidade.trim() : "";
  const enderecoReferencia =
    typeof body?.enderecoReferencia === "string"
      ? body.enderecoReferencia.trim()
      : "";
  const referenciaItem =
    typeof body?.referenciaItem === "string" ? body.referenciaItem.trim() : "";

  const criticidadeRaw =
    typeof body?.criticidade === "string" ? body.criticidade.trim() : "media";
  const criticidade = CRITICIDADES_VALIDAS.has(criticidadeRaw)
    ? criticidadeRaw
    : "media";

  const categorias = sanitizeApoioCategorias(body?.categorias);
  const prazoDesejado =
    typeof body?.prazoDesejado === "string" ? body.prazoDesejado.trim() : "";
  const observacoes =
    typeof body?.observacoes === "string" ? body.observacoes.trim() : "";

  return {
    ok: true,
    fields: {
      localizacao: new GeoPoint(lat, lng),
      uf,
      cidade,
      enderecoReferencia,
      referenciaItem,
      criticidade,
      categorias: categorias.length > 0 ? categorias : ["pronta_resposta"],
      prazoDesejado,
      observacoes,
    },
  };
}

export async function resolveOperadorNome(uid, session) {
  try {
    if (adminDb && uid) {
      const userSnap = await adminDb.collection("usuarios").doc(uid).get();
      if (userSnap.exists) {
        const data = userSnap.data() || {};
        if (typeof data.nome === "string" && data.nome.trim()) {
          return data.nome.trim();
        }
      }
    }
  } catch {
    // Fallback para dados da sessão
  }
  return session?.name || session?.email || "Operador";
}

export async function gerarProtocoloApoioUnico() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");

  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const candidato = `APO-${yy}${mm}-${rand}`;
    if (!adminDb) return candidato;
    const snap = await adminDb
      .collection(APOIO_COLLECTION)
      .where("protocolo", "==", candidato)
      .limit(1)
      .get();
    if (snap.empty) return candidato;
  }

  return `APO-${yy}${mm}-${Date.now().toString().slice(-6)}`;
}

export function buildApoioHistoricoEntry({
  tipo,
  descricao,
  autorUid,
  autorNome,
  statusAnterior = null,
  statusNovo = null,
  substatusNovo = null,
  criadoEm,
}) {
  return {
    id: randomUUID(),
    tipo,
    statusAnterior,
    statusNovo,
    substatusNovo,
    descricao,
    autorUid,
    autorNome,
    criadoEm,
  };
}

function isMissingIndexError(err) {
  const code = err?.code;
  const msg = String(err?.message || "").toLowerCase();
  return code === 9 || msg.includes("index") || msg.includes("precondition");
}

/**
 * Executa query no Firestore para solicitações de apoio com limite máximo de 40 documentos.
 * Utiliza filtros diretos no Firestore (.where) com fallback resiliente caso algum índice composto ainda não exista.
 */
export async function queryApoioSolicitacoes(filters = {}) {
  const status =
    typeof filters.status === "string" && STATUS_VALIDOS.has(filters.status)
      ? filters.status
      : "";
  const substatus =
    typeof filters.substatus === "string" && APOIO_SUBSTATUS_MAP[filters.substatus]
      ? filters.substatus
      : "";
  const uf = filters.uf ? normalizeUf(filters.uf) : "";
  const criticidade =
    typeof filters.criticidade === "string" &&
    CRITICIDADES_VALIDAS.has(filters.criticidade)
      ? filters.criticidade
      : "";
  const categoria =
    typeof filters.categoria === "string" &&
    CATEGORIAS_VALIDAS.has(filters.categoria)
      ? filters.categoria
      : "";
  const q = typeof filters.q === "string" ? filters.q.trim().toLowerCase() : "";

  const matchesInMemory = (item) => {
    if (status && item.status !== status) return false;
    if (substatus && item.substatus !== substatus) return false;
    if (uf && item.uf !== uf) return false;
    if (criticidade && item.criticidade !== criticidade) return false;
    if (categoria && !(item.categorias || []).includes(categoria)) return false;
    if (!q) return true;

    return (
      item.protocolo.toLowerCase().includes(q) ||
      item.cidade.toLowerCase().includes(q) ||
      item.uf.toLowerCase().includes(q) ||
      item.enderecoReferencia.toLowerCase().includes(q) ||
      item.referenciaItem.toLowerCase().includes(q) ||
      item.observacoes.toLowerCase().includes(q) ||
      item.solicitadoPorNome.toLowerCase().includes(q)
    );
  };

  let docsList = [];

  try {
    let ref = adminDb.collection(APOIO_COLLECTION);
    if (status) ref = ref.where("status", "==", status);
    if (substatus) ref = ref.where("substatus", "==", substatus);
    if (uf) ref = ref.where("uf", "==", uf);
    if (criticidade) ref = ref.where("criticidade", "==", criticidade);
    if (categoria) ref = ref.where("categorias", "array-contains", categoria);

    const fetchLimit = q ? 120 : APOIO_QUERY_LIMIT;
    const snap = await ref.orderBy("criadoEm", "desc").limit(fetchLimit).get();
    snap.forEach((doc) => {
      docsList.push(formatApoioResponse(doc.id, doc.data()));
    });
  } catch (err) {
    if (!isMissingIndexError(err)) {
      throw err;
    }

    // Fallback sem índice composto: aplica o filtro mais seletivo em campo único e refina em memória
    let fallbackRef = adminDb.collection(APOIO_COLLECTION);
    if (substatus) {
      fallbackRef = fallbackRef.where("substatus", "==", substatus);
    } else if (status) {
      fallbackRef = fallbackRef.where("status", "==", status);
    } else if (uf) {
      fallbackRef = fallbackRef.where("uf", "==", uf);
    } else if (criticidade) {
      fallbackRef = fallbackRef.where("criticidade", "==", criticidade);
    } else if (categoria) {
      fallbackRef = fallbackRef.where("categorias", "array-contains", categoria);
    } else {
      fallbackRef = fallbackRef.orderBy("criadoEm", "desc");
    }

    const fallbackLimit =
      status || substatus || uf || criticidade || categoria || q
        ? 120
        : APOIO_QUERY_LIMIT;
    const snap = await fallbackRef.limit(fallbackLimit).get();
    snap.forEach((doc) => {
      docsList.push(formatApoioResponse(doc.id, doc.data()));
    });
  }

  const filtrados = docsList.filter(matchesInMemory);
  filtrados.sort((a, b) => {
    const tA = new Date(a.criadoEm || a.atualizadoEm || 0).getTime();
    const tB = new Date(b.criadoEm || b.atualizadoEm || 0).getTime();
    return tB - tA;
  });

  const solicitacoes = filtrados.slice(0, APOIO_QUERY_LIMIT);

  return {
    solicitacoes,
    totalRetornado: solicitacoes.length,
    limite: APOIO_QUERY_LIMIT,
  };
}

function formatDateTimeBr(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(",", "");
}

/**
 * Notifica o fluxo do Power Automate (URL_POWER_AUTOMATE_AGENTES) para envio no Teams
 * quando uma solicitação de apoio de agente é aberta no SGR.
 * Executado em melhor esforço para não bloquear a persistência no Firestore.
 */
export async function notificarPowerAutomateApoioAgentes(solicitacao) {
  const webhookUrl = process.env.URL_POWER_AUTOMATE_AGENTES?.trim();
  if (!webhookUrl) {
    console.warn(
      "[SGR_APOIO_WEBHOOK] URL_POWER_AUTOMATE_AGENTES não configurada."
    );
    return { sent: false, reason: "missing_url" };
  }

  const tipoDeAmbiente = process.env.AMBIENT_DEFAULT?.trim() || "";
  const lat =
    typeof solicitacao?.localizacao?.latitude === "number"
      ? solicitacao.localizacao.latitude
      : null;
  const lng =
    typeof solicitacao?.localizacao?.longitude === "number"
      ? solicitacao.localizacao.longitude
      : null;
  const hasCoords = lat !== null && lng !== null;

  const categoriasLista = (solicitacao?.categorias || []).map(
    (catId) => CATEGORIAS_RECRUTAMENTO_MAP[catId]?.label || catId
  );

  const payload = {
    tipoDeAmbiente,
    evento: "solicitacao_apoio",
    solicitacaoId: solicitacao?.id || "",
    protocolo: solicitacao?.protocolo || "",
    status: solicitacao?.status || "solicitado",
    statusLabel:
      APOIO_STATUS_MAP[solicitacao?.status]?.label || "Solicitado",
    substatus: solicitacao?.substatus || "",
    substatusLabel: solicitacao?.substatus
      ? APOIO_SUBSTATUS_MAP[solicitacao.substatus]?.label ||
        solicitacao.substatus
      : "",
    uf: solicitacao?.uf || "",
    cidade: solicitacao?.cidade || "",
    localidadeResumo:
      [solicitacao?.cidade, solicitacao?.uf].filter(Boolean).join(" / ") ||
      "Localidade por coordenadas",
    enderecoReferencia: solicitacao?.enderecoReferencia || "",
    referenciaItem: solicitacao?.referenciaItem || "",
    latitude: hasCoords ? lat : 0,
    longitude: hasCoords ? lng : 0,
    coordenadasTexto: hasCoords
      ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
      : "",
    googleMapsUrl: hasCoords
      ? `https://www.google.com/maps?q=${lat},${lng}`
      : "",
    criticidade: solicitacao?.criticidade || "media",
    criticidadeLabel:
      CRITICIDADES_MAP[solicitacao?.criticidade]?.label || "Média",
    categorias: categoriasLista.join(", "),
    categoriasLista,
    prazoDesejado: solicitacao?.prazoDesejado || "",
    observacoes: solicitacao?.observacoes || "",
    solicitadoPorNome: solicitacao?.solicitadoPorNome || "",
    solicitadoPorEmail: solicitacao?.solicitadoPorEmail || "",
    criadoEm: formatDateTimeBr(solicitacao?.criadoEm),
  };

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.error(
        "[SGR_APOIO_WEBHOOK] Falha HTTP ao acionar Power Automate:",
        response.status
      );
      return { sent: false, status: response.status };
    }

    return { sent: true, status: response.status };
  } catch (error) {
    console.error(
      "[SGR_APOIO_WEBHOOK] Erro ao acionar Power Automate:",
      error?.name || error?.message
    );
    return { sent: false, reason: "request_error" };
  }
}
