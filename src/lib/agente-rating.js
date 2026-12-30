// Módulo compartilhado (client e server) de regras, normalização e cálculos de Rating de Agentes por UEN.

export const RATING_PERGUNTAS_COUNT = 5;
export const RATING_PERGUNTA_SLOTS = ["p1", "p2", "p3", "p4", "p5"];
export const RATING_MIN_SCORE = 1;
export const RATING_MAX_SCORE = 5;
export const RATING_MAX_ROTULO_LENGTH = 32;
export const RATING_MAX_PERGUNTA_LENGTH = 240;
export const RATING_MAX_CATEGORIA_LENGTH = 40;

export const RATING_SCORE_LABELS = {
  1: "Ruim",
  2: "Regular",
  3: "Bom",
  4: "Muito bom",
  5: "Excelente",
};

/**
 * Normaliza o nome de uma UEN para comparação consistente (sem acentos, maiúsculo, espaços colapsados).
 */
export function normalizeUenKey(value) {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .toUpperCase();
}

/**
 * Converte um nome ou ID de UEN em uma chave segura para mapas no Firestore.
 */
export function toSafeUenMapKey(value) {
  const norm = normalizeUenKey(value);
  if (!norm) return "";
  return norm.replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/**
 * Identifica se o nome de uma diretoria corresponde à Diretoria de Inteligência (DIPS).
 */
export function isInteligenciaDiretoria(diretoriaNome) {
  const norm = normalizeUenKey(diretoriaNome);
  if (!norm) return false;
  return (
    norm === "DIPS" ||
    norm.includes("DIPS") ||
    norm.includes("INTELIGENCIA")
  );
}

/**
 * Retorna a estrutura padrão com os 5 slots vazios de perguntas.
 */
export function createEmptyRatingPerguntas() {
  return RATING_PERGUNTA_SLOTS.map((id) => ({
    id,
    rotuloCurto: "",
    pergunta: "",
  }));
}

/**
 * Normaliza qualquer lista/mapa de perguntas para exatamente os 5 slots p1..p5.
 */
export function normalizeRatingPerguntas(raw) {
  const bySlot = new Map();

  if (Array.isArray(raw)) {
    raw.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const candidateId =
        typeof item.id === "string" && RATING_PERGUNTA_SLOTS.includes(item.id)
          ? item.id
          : RATING_PERGUNTA_SLOTS[index];
      if (candidateId && !bySlot.has(candidateId)) {
        bySlot.set(candidateId, item);
      }
    });
  } else if (raw && typeof raw === "object") {
    for (const slotId of RATING_PERGUNTA_SLOTS) {
      if (raw[slotId] && typeof raw[slotId] === "object") {
        bySlot.set(slotId, raw[slotId]);
      }
    }
  }

  return RATING_PERGUNTA_SLOTS.map((id) => {
    const item = bySlot.get(id) || {};
    const rotuloCurto =
      typeof item.rotuloCurto === "string"
        ? item.rotuloCurto.trim().slice(0, RATING_MAX_ROTULO_LENGTH)
        : "";
    const pergunta =
      typeof item.pergunta === "string"
        ? item.pergunta.trim().slice(0, RATING_MAX_PERGUNTA_LENGTH)
        : "";
    const bancoPerguntaId =
      typeof item.bancoPerguntaId === "string" && item.bancoPerguntaId.trim()
        ? item.bancoPerguntaId.trim()
        : "";
    return {
      id,
      rotuloCurto,
      pergunta,
      ...(bancoPerguntaId ? { bancoPerguntaId } : {}),
    };
  });
}

/**
 * Retorna true apenas se existirem os 5 slots p1..p5 e todos tiverem o texto da pergunta preenchido.
 */
export function isRatingConfigComplete(perguntas) {
  if (!Array.isArray(perguntas) || perguntas.length !== RATING_PERGUNTAS_COUNT) {
    return false;
  }
  const normalized = normalizeRatingPerguntas(perguntas);
  return normalized.every((item) => item.pergunta.trim().length > 0);
}

/**
 * Obtém o rótulo exibido no eixo do gráfico radar para um critério.
 */
export function getRadarAxisLabel(item, index = 0) {
  const rotulo =
    typeof item?.rotuloCurto === "string" ? item.rotuloCurto.trim() : "";
  if (rotulo) return rotulo;

  const pergunta =
    typeof item?.pergunta === "string" ? item.pergunta.trim() : "";
  if (pergunta) {
    return pergunta.length > 20 ? `${pergunta.slice(0, 19).trimEnd()}…` : pergunta;
  }

  return `Critério ${index + 1}`;
}

/**
 * Calcula a média aritmética (com até 2 casas decimais) limitada ao intervalo [0, 5].
 */
export function calculateRatingAverage(total, quantidade) {
  const qty = Number(quantidade);
  const sum = Number(total);
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(sum)) {
    return null;
  }
  const avg = sum / qty;
  const clamped = Math.max(0, Math.min(RATING_MAX_SCORE, avg));
  return Math.round(clamped * 100) / 100;
}

/**
 * Arredonda uma média numérica para exibição em estrelas com incrementos de 0,5 (entre 0,5 e 5).
 * Retorna 0 quando não há avaliações válidas.
 */
export function roundRatingToHalfStar(media) {
  const num = Number(media);
  if (media === null || media === undefined || !Number.isFinite(num) || num <= 0) {
    return 0;
  }
  const rounded = Math.round(num * 2) / 2;
  return Math.max(0.5, Math.min(RATING_MAX_SCORE, rounded));
}

/**
 * Formata a média em padrão pt-BR (ex.: "4,3") ou "—".
 */
export function formatRatingMedia(media, digits = 1) {
  const num = Number(media);
  if (media === null || media === undefined || !Number.isFinite(num)) {
    return "—";
  }
  return num.toFixed(digits).replace(".", ",");
}

/**
 * Cria um objeto de respostas inicial vazio para os 5 slots.
 */
export function createEmptyAvaliacaoRespostas() {
  return {
    p1: 0,
    p2: 0,
    p3: 0,
    p4: 0,
    p5: 0,
  };
}

/**
 * Normaliza um objeto de respostas garantindo as chaves p1..p5 com inteiros [0..5].
 */
export function normalizeAvaliacaoRespostas(raw) {
  const result = createEmptyAvaliacaoRespostas();
  if (!raw || typeof raw !== "object") return result;

  for (const slotId of RATING_PERGUNTA_SLOTS) {
    const val = Number(raw[slotId]);
    if (
      Number.isInteger(val) &&
      val >= RATING_MIN_SCORE &&
      val <= RATING_MAX_SCORE
    ) {
      result[slotId] = val;
    } else {
      result[slotId] = 0;
    }
  }
  return result;
}

/**
 * Valida as 5 respostas de avaliação frente às perguntas configuradas para a UEN.
 */
export function validateAvaliacaoRespostas(rawRespostas, perguntas) {
  const normalizedPerguntas = normalizeRatingPerguntas(perguntas);
  if (!isRatingConfigComplete(normalizedPerguntas)) {
    return {
      ok: false,
      error:
        "A UEN deste pagamento ainda não possui as 5 perguntas configuradas em Recrutamento > Rating.",
      respostas: null,
      detalhes: [],
      media: null,
      estrelas: 0,
    };
  }

  const source =
    rawRespostas && typeof rawRespostas === "object" ? rawRespostas : {};
  const respostas = {};
  const detalhes = [];
  let soma = 0;

  for (let idx = 0; idx < RATING_PERGUNTA_SLOTS.length; idx += 1) {
    const slotId = RATING_PERGUNTA_SLOTS[idx];
    const perguntaItem = normalizedPerguntas[idx];
    const rawVal = source[slotId];
    const nota = typeof rawVal === "number" ? rawVal : Number(rawVal);

    if (
      !Number.isInteger(nota) ||
      nota < RATING_MIN_SCORE ||
      nota > RATING_MAX_SCORE
    ) {
      const label = perguntaItem.rotuloCurto || `Pergunta ${idx + 1}`;
      return {
        ok: false,
        error: `Avalie "${label}" com uma nota de ${RATING_MIN_SCORE} a ${RATING_MAX_SCORE} estrelas.`,
        respostas: null,
        detalhes: [],
        media: null,
        estrelas: 0,
      };
    }

    respostas[slotId] = nota;
    soma += nota;
    detalhes.push({
      id: slotId,
      rotuloCurto: perguntaItem.rotuloCurto,
      pergunta: perguntaItem.pergunta,
      nota,
    });
  }

  const media =
    Math.round((soma / RATING_PERGUNTAS_COUNT) * 100) / 100;
  const estrelas = roundRatingToHalfStar(media);

  return {
    ok: true,
    error: "",
    respostas,
    detalhes,
    media,
    estrelas,
  };
}

/**
 * Extrai o resumo completo de Rating de um documento 'agentes_campo',
 * calculando média geral, estrelas arredondadas a 0,5 e eixos do radar por UEN.
 */
export function extractAgenteRatingSummary(agenteData = {}, configsLookup = {}) {
  const totalRaw = Number(agenteData?.ratingTotal);
  const qtyRaw = Number(agenteData?.ratingQuantidade);
  const total = Number.isFinite(totalRaw) && totalRaw >= 0 ? Math.round(totalRaw * 100) / 100 : 0;
  const quantidade = Number.isInteger(qtyRaw) && qtyRaw > 0 ? qtyRaw : 0;
  const media = calculateRatingAverage(total, quantidade);
  const estrelas = roundRatingToHalfStar(media);

  const byUenId =
    configsLookup?.byUenId instanceof Map ? configsLookup.byUenId : new Map();
  const byUenNomeKey =
    configsLookup?.byUenNomeKey instanceof Map
      ? configsLookup.byUenNomeKey
      : new Map();

  const rawPorUen =
    agenteData?.ratingPorUen &&
    typeof agenteData.ratingPorUen === "object" &&
    !Array.isArray(agenteData.ratingPorUen)
      ? agenteData.ratingPorUen
      : {};

  const porUen = [];

  for (const [uenKey, entry] of Object.entries(rawPorUen)) {
    if (!entry || typeof entry !== "object") continue;
    const uenQtyRaw = Number(entry.quantidade);
    const uenTotalRaw = Number(entry.total);
    const uenQty = Number.isInteger(uenQtyRaw) && uenQtyRaw > 0 ? uenQtyRaw : 0;
    const uenTotal =
      Number.isFinite(uenTotalRaw) && uenTotalRaw >= 0
        ? Math.round(uenTotalRaw * 100) / 100
        : 0;

    if (uenQty <= 0) continue;

    const uenId = typeof entry.uenId === "string" ? entry.uenId.trim() : "";
    const uenNome =
      typeof entry.uenNome === "string" && entry.uenNome.trim()
        ? entry.uenNome.trim()
        : uenKey;
    const uenNomeNorm = normalizeUenKey(uenNome);

    const cfg =
      (uenId && byUenId.get(uenId)) ||
      (uenNomeNorm && byUenNomeKey.get(uenNomeNorm)) ||
      null;
    const cfgPerguntas = cfg ? normalizeRatingPerguntas(cfg.perguntas) : null;

    const entryPerguntas =
      entry.perguntas &&
      typeof entry.perguntas === "object" &&
      !Array.isArray(entry.perguntas)
        ? entry.perguntas
        : {};

    const eixos = RATING_PERGUNTA_SLOTS.map((slotId, index) => {
      const pEntry =
        entryPerguntas[slotId] && typeof entryPerguntas[slotId] === "object"
          ? entryPerguntas[slotId]
          : {};
      const pTotal = Number(pEntry.total) || 0;
      const pQty = Number(pEntry.quantidade) || 0;
      const pMedia = calculateRatingAverage(pTotal, pQty) ?? 0;

      const cfgItem = cfgPerguntas?.[index];
      const rotuloCurto =
        (cfgItem?.rotuloCurto && cfgItem.rotuloCurto.trim()) ||
        (typeof pEntry.rotuloCurto === "string"
          ? pEntry.rotuloCurto.trim()
          : "");
      const pergunta =
        (cfgItem?.pergunta && cfgItem.pergunta.trim()) ||
        (typeof pEntry.pergunta === "string" ? pEntry.pergunta.trim() : "");

      return {
        id: slotId,
        rotuloCurto,
        pergunta,
        label: getRadarAxisLabel({ rotuloCurto, pergunta }, index),
        total: Math.round(pTotal * 100) / 100,
        quantidade: pQty,
        media: pMedia,
      };
    });

    const uenMedia = calculateRatingAverage(uenTotal, uenQty);
    const uenEstrelas = roundRatingToHalfStar(uenMedia);

    let atualizadoEm = null;
    if (entry.atualizadoEm) {
      if (typeof entry.atualizadoEm?.toDate === "function") {
        atualizadoEm = entry.atualizadoEm.toDate().toISOString();
      } else if (typeof entry.atualizadoEm === "string") {
        atualizadoEm = entry.atualizadoEm;
      }
    }

    porUen.push({
      uenKey,
      uenId,
      uenNome,
      total: uenTotal,
      quantidade: uenQty,
      media: uenMedia,
      estrelas: uenEstrelas,
      eixos,
      atualizadoEm,
    });
  }

  porUen.sort((a, b) => b.quantidade - a.quantidade);

  return {
    total,
    quantidade,
    media,
    estrelas,
    porUen,
  };
}
