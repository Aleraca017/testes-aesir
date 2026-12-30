import "server-only";
import { adminDb } from "@/lib/firebase";
import {
  RATING_MAX_CATEGORIA_LENGTH,
  RATING_MAX_PERGUNTA_LENGTH,
  RATING_MAX_ROTULO_LENGTH,
  RATING_PERGUNTA_SLOTS,
  createEmptyRatingPerguntas,
  isInteligenciaDiretoria,
  isRatingConfigComplete,
  normalizeRatingPerguntas,
  normalizeUenKey,
  toSafeUenMapKey,
} from "@/lib/agente-rating";

export const RATING_CONFIG_COLLECTION = "config_rating_uens";
export const RATING_BANCO_COLLECTION = "config_rating_perguntas";

const DIPS_UEN_FALLBACK_NAMES = new Set(["NS", "NST"]);

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") {
    const d = ts.toDate();
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (ts instanceof Date) {
    return Number.isNaN(ts.getTime()) ? null : ts.toISOString();
  }
  if (typeof ts === "string") {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

function formatRatingConfigDoc(docId, data = {}) {
  const perguntas = normalizeRatingPerguntas(data.perguntas);
  const uenId =
    typeof data.uenId === "string" && data.uenId.trim()
      ? data.uenId.trim()
      : docId;
  const uenNome =
    typeof data.uenNome === "string" ? data.uenNome.trim() : "";
  const uenNomeNormalizado =
    typeof data.uenNomeNormalizado === "string" && data.uenNomeNormalizado.trim()
      ? data.uenNomeNormalizado.trim()
      : normalizeUenKey(uenNome);

  return {
    id: docId,
    uenId,
    uenNome,
    uenNomeNormalizado,
    perguntas,
    configured: isRatingConfigComplete(perguntas),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
    atualizadoPorUid:
      typeof data.atualizadoPorUid === "string" ? data.atualizadoPorUid : "",
    atualizadoPorNome:
      typeof data.atualizadoPorNome === "string" ? data.atualizadoPorNome : "",
  };
}

/**
 * Carrega todas as configurações de Rating por UEN e devolve mapas de lookup
 * por `uenId` e por `uenNomeNormalizado`.
 */
export async function loadAllRatingConfigs() {
  const byUenId = new Map();
  const byUenNomeKey = new Map();
  const list = [];

  if (!adminDb) {
    return { list, byUenId, byUenNomeKey };
  }

  const snap = await adminDb.collection(RATING_CONFIG_COLLECTION).get();
  snap.forEach((doc) => {
    const formatted = formatRatingConfigDoc(doc.id, doc.data() || {});
    list.push(formatted);
    if (formatted.uenId) {
      byUenId.set(formatted.uenId, formatted);
    }
    byUenId.set(doc.id, formatted);
    if (formatted.uenNomeNormalizado) {
      byUenNomeKey.set(formatted.uenNomeNormalizado, formatted);
    }
  });

  return { list, byUenId, byUenNomeKey };
}

/**
 * Carrega apenas as diretorias e UENs vinculadas à Diretoria de Inteligência (DIPS).
 */
export async function loadInteligenciaDiretoriasAndUens() {
  const diretorias = [];
  const uens = [];
  const dipsDiretoriaIds = new Set();
  const diretoriaNomeMap = new Map();

  if (!adminDb) {
    return { diretorias, uens, dipsDiretoriaIds, diretoriaNomeMap };
  }

  const [diretoriasSnap, uensSnap] = await Promise.all([
    adminDb.collection("diretorias").select("nome").get(),
    adminDb
      .collection("uens")
      .select("nome", "diretoriaID", "diretoriaId")
      .get(),
  ]);

  diretoriasSnap.forEach((doc) => {
    const nome = String(doc.data()?.nome || "").trim();
    diretoriaNomeMap.set(doc.id, nome);
    if (isInteligenciaDiretoria(nome)) {
      dipsDiretoriaIds.add(doc.id);
      diretorias.push({ id: doc.id, nome });
    }
  });
  diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  uensSnap.forEach((doc) => {
    const d = doc.data() || {};
    const nome = String(d.nome || "").trim();
    const diretoriaID = String(d.diretoriaID || d.diretoriaId || "").trim();
    const diretoriaNome = diretoriaNomeMap.get(diretoriaID) || "";
    const pertenceDips =
      (diretoriaID && dipsDiretoriaIds.has(diretoriaID)) ||
      isInteligenciaDiretoria(diretoriaNome);

    if (!pertenceDips) return;

    uens.push({
      id: doc.id,
      nome,
      diretoriaID,
      diretoriaNome,
    });
  });
  uens.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return { diretorias, uens, dipsDiretoriaIds, diretoriaNomeMap };
}

/**
 * Formata um documento do banco reutilizável de perguntas.
 */
export function formatBancoPerguntaDoc(docId, data = {}) {
  return {
    id: docId,
    rotuloCurto:
      typeof data.rotuloCurto === "string"
        ? data.rotuloCurto.trim().slice(0, RATING_MAX_ROTULO_LENGTH)
        : "",
    pergunta:
      typeof data.pergunta === "string"
        ? data.pergunta.trim().slice(0, RATING_MAX_PERGUNTA_LENGTH)
        : "",
    categoria:
      typeof data.categoria === "string"
        ? data.categoria.trim().slice(0, RATING_MAX_CATEGORIA_LENGTH)
        : "",
    criadoEm: serializeTimestamp(data.criadoEm),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
    criadoPorNome:
      typeof data.criadoPorNome === "string" ? data.criadoPorNome : "",
  };
}

/**
 * Lista todas as perguntas cadastradas no Banco de Perguntas reutilizável.
 */
export async function listBancoPerguntas() {
  if (!adminDb) return [];
  const snap = await adminDb.collection(RATING_BANCO_COLLECTION).get();
  const list = [];
  snap.forEach((doc) => {
    const formatted = formatBancoPerguntaDoc(doc.id, doc.data() || {});
    if (formatted.pergunta) {
      list.push(formatted);
    }
  });
  list.sort((a, b) => {
    const catCmp = (a.categoria || "ZZZ").localeCompare(
      b.categoria || "ZZZ",
      "pt-BR"
    );
    if (catCmp !== 0) return catCmp;
    const rotCmp = (a.rotuloCurto || a.pergunta).localeCompare(
      b.rotuloCurto || b.pergunta,
      "pt-BR"
    );
    if (rotCmp !== 0) return rotCmp;
    return a.pergunta.localeCompare(b.pergunta, "pt-BR");
  });
  return list;
}

/**
 * Resolve a configuração de 5 perguntas de Rating para uma UEN (por uenId e/ou uenNome).
 * Por ora, o Rating é obrigatório apenas para UENs da Diretoria de Inteligência (DIPS).
 */
export async function resolveRatingConfigForUen({
  uenId = "",
  uenNome = "",
  diretoriaId = "",
  diretoriaNome = "",
} = {}) {
  const cleanUenId = typeof uenId === "string" ? uenId.trim() : "";
  const cleanUenNome = typeof uenNome === "string" ? uenNome.trim() : "";
  const cleanDirId = typeof diretoriaId === "string" ? diretoriaId.trim() : "";
  let resolvedDirNome =
    typeof diretoriaNome === "string" ? diretoriaNome.trim() : "";
  const normNome = normalizeUenKey(cleanUenNome);

  const notRequiredResult = {
    required: false,
    configured: false,
    uenId: cleanUenId,
    uenNome: cleanUenNome,
    uenNomeNormalizado: normNome,
    diretoriaNome: resolvedDirNome,
    perguntas: [],
    atualizadoEm: null,
    atualizadoPorNome: "",
  };

  if (!adminDb || (!cleanUenId && !normNome)) {
    return {
      ...notRequiredResult,
      required: false,
    };
  }

  // Determina se a UEN/pagamento pertence à Diretoria de Inteligência (DIPS)
  let required = false;
  if (resolvedDirNome) {
    required = isInteligenciaDiretoria(resolvedDirNome);
  } else if (cleanDirId) {
    const dirSnap = await adminDb.collection("diretorias").doc(cleanDirId).get();
    if (dirSnap.exists) {
      resolvedDirNome = String(dirSnap.data()?.nome || "").trim();
      required = isInteligenciaDiretoria(resolvedDirNome);
    }
  }

  let matchedUenId = cleanUenId;
  let matchedUenNome = cleanUenNome;

  if (!resolvedDirNome) {
    let uenData = null;
    if (matchedUenId) {
      const uenSnap = await adminDb.collection("uens").doc(matchedUenId).get();
      if (uenSnap.exists) {
        uenData = uenSnap.data() || {};
        matchedUenNome =
          String(uenData.nome || "").trim() || matchedUenNome;
      }
    }

    if (!uenData && normNome) {
      const uensSnap = await adminDb
        .collection("uens")
        .select("nome", "diretoriaID", "diretoriaId")
        .get();
      for (const uenDoc of uensSnap.docs) {
        const d = uenDoc.data() || {};
        const rawNome = String(d.nome || "").trim();
        if (normalizeUenKey(rawNome) === normNome) {
          matchedUenId = uenDoc.id;
          matchedUenNome = rawNome;
          uenData = d;
          break;
        }
      }
    }

    if (uenData) {
      const uenDirId = String(
        uenData.diretoriaID || uenData.diretoriaId || ""
      ).trim();
      if (uenDirId) {
        const dirSnap = await adminDb
          .collection("diretorias")
          .doc(uenDirId)
          .get();
        if (dirSnap.exists) {
          resolvedDirNome = String(dirSnap.data()?.nome || "").trim();
          required = isInteligenciaDiretoria(resolvedDirNome);
        }
      }
    }
  }

  // Fallback para UENs conhecidas de Inteligência quando a diretoria ainda não estiver resolvida
  if (!resolvedDirNome && DIPS_UEN_FALLBACK_NAMES.has(normNome)) {
    required = true;
  }

  if (!required) {
    return {
      ...notRequiredResult,
      uenId: matchedUenId,
      uenNome: matchedUenNome,
      uenNomeNormalizado: normalizeUenKey(matchedUenNome),
      diretoriaNome: resolvedDirNome,
    };
  }

  const emptyResult = {
    required: true,
    configured: false,
    uenId: matchedUenId,
    uenNome: matchedUenNome,
    uenNomeNormalizado: normalizeUenKey(matchedUenNome),
    diretoriaNome: resolvedDirNome,
    perguntas: createEmptyRatingPerguntas(),
    atualizadoEm: null,
    atualizadoPorNome: "",
  };

  // 1. Busca direta por uenId
  if (matchedUenId) {
    const directSnap = await adminDb
      .collection(RATING_CONFIG_COLLECTION)
      .doc(matchedUenId)
      .get();
    if (directSnap.exists) {
      const cfg = formatRatingConfigDoc(directSnap.id, directSnap.data() || {});
      return {
        ...cfg,
        required: true,
        diretoriaNome: resolvedDirNome,
        uenNome: cfg.uenNome || matchedUenNome,
        uenNomeNormalizado: cfg.uenNomeNormalizado || normalizeUenKey(matchedUenNome),
      };
    }
  }

  // 2. Busca por uenNomeNormalizado
  const targetNorm = normalizeUenKey(matchedUenNome);
  if (targetNorm) {
    const byNameSnap = await adminDb
      .collection(RATING_CONFIG_COLLECTION)
      .where("uenNomeNormalizado", "==", targetNorm)
      .limit(1)
      .get();
    if (!byNameSnap.empty) {
      const doc = byNameSnap.docs[0];
      return {
        ...formatRatingConfigDoc(doc.id, doc.data() || {}),
        required: true,
        diretoriaNome: resolvedDirNome,
      };
    }
  }

  return emptyResult;
}

/**
 * Monta o payload de atualização atômica de Rating no documento `agentes_campo/{agenteId}`.
 * Incrementa `ratingTotal`, `ratingQuantidade` e o detalhamento por UEN (`ratingPorUen`).
 */
export function buildAgenteRatingTransactionUpdate(
  existingAgenteData = {},
  avaliacaoAgente,
  nowTimestamp
) {
  const prevTotal = Number(existingAgenteData?.ratingTotal);
  const prevQty = Number(existingAgenteData?.ratingQuantidade);
  const safePrevTotal = Number.isFinite(prevTotal) && prevTotal >= 0 ? prevTotal : 0;
  const safePrevQty = Number.isInteger(prevQty) && prevQty > 0 ? prevQty : 0;

  const mediaAvaliacao = Number(avaliacaoAgente?.media) || 0;
  const nextTotal = Math.round((safePrevTotal + mediaAvaliacao) * 100) / 100;
  const nextQuantidade = safePrevQty + 1;

  const existingPorUen =
    existingAgenteData?.ratingPorUen &&
    typeof existingAgenteData.ratingPorUen === "object" &&
    !Array.isArray(existingAgenteData.ratingPorUen)
      ? existingAgenteData.ratingPorUen
      : {};

  const nextPorUen = {};
  for (const [key, value] of Object.entries(existingPorUen)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      nextPorUen[key] = {
        ...value,
        perguntas:
          value.perguntas &&
          typeof value.perguntas === "object" &&
          !Array.isArray(value.perguntas)
            ? { ...value.perguntas }
            : {},
      };
    }
  }

  const uenKey =
    avaliacaoAgente?.uenKey ||
    toSafeUenMapKey(avaliacaoAgente?.uenNome) ||
    avaliacaoAgente?.uenId ||
    "GERAL";

  const currentUenEntry = nextPorUen[uenKey] || {
    uenId: avaliacaoAgente?.uenId || "",
    uenNome: avaliacaoAgente?.uenNome || uenKey,
    total: 0,
    quantidade: 0,
    perguntas: {},
  };

  const prevUenTotal = Number(currentUenEntry.total);
  const prevUenQty = Number(currentUenEntry.quantidade);
  const nextUenPerguntas = { ...(currentUenEntry.perguntas || {}) };

  const detalhes = Array.isArray(avaliacaoAgente?.perguntas)
    ? avaliacaoAgente.perguntas
    : [];

  for (let i = 0; i < RATING_PERGUNTA_SLOTS.length; i += 1) {
    const slotId = RATING_PERGUNTA_SLOTS[i];
    const item = detalhes.find((d) => d?.id === slotId) || detalhes[i];
    if (!item) continue;

    const nota = Number(item.nota) || 0;
    const prevSlot =
      nextUenPerguntas[slotId] && typeof nextUenPerguntas[slotId] === "object"
        ? nextUenPerguntas[slotId]
        : { total: 0, quantidade: 0 };

    const prevSlotTotal = Number(prevSlot.total);
    const prevSlotQty = Number(prevSlot.quantidade);

    nextUenPerguntas[slotId] = {
      total:
        Math.round(
          ((Number.isFinite(prevSlotTotal) && prevSlotTotal >= 0
            ? prevSlotTotal
            : 0) +
            nota) *
            100
        ) / 100,
      quantidade:
        (Number.isInteger(prevSlotQty) && prevSlotQty > 0 ? prevSlotQty : 0) + 1,
      rotuloCurto:
        typeof item.rotuloCurto === "string" ? item.rotuloCurto.trim() : "",
      pergunta: typeof item.pergunta === "string" ? item.pergunta.trim() : "",
    };
  }

  nextPorUen[uenKey] = {
    uenId: avaliacaoAgente?.uenId || currentUenEntry.uenId || "",
    uenNome: avaliacaoAgente?.uenNome || currentUenEntry.uenNome || uenKey,
    total:
      Math.round(
        ((Number.isFinite(prevUenTotal) && prevUenTotal >= 0
          ? prevUenTotal
          : 0) +
          mediaAvaliacao) *
          100
      ) / 100,
    quantidade:
      (Number.isInteger(prevUenQty) && prevUenQty > 0 ? prevUenQty : 0) + 1,
    perguntas: nextUenPerguntas,
    atualizadoEm: nowTimestamp,
  };

  return {
    ratingTotal: nextTotal,
    ratingQuantidade: nextQuantidade,
    ratingPorUen: nextPorUen,
    ratingAtualizadoEm: nowTimestamp,
    atualizadoEm: nowTimestamp,
  };
}
