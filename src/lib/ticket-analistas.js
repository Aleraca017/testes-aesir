export const PERMISSAO_ADMIN_TICKETS_GERAL = "admin_tickets_geral";
export const PERMISSAO_CONTROLAR_STATUS_SOLICITACOES =
  "controlar_status_solicitacoes";

/**
 * Utilitário compartilhado (backend + frontend) para gerenciar múltiplos analistas
 * responsáveis pela tratativa de um ticket, com retrocompatibilidade total para
 * documentos legados que possuem apenas `tratadoPorUid` e `tratadoPorNome`.
 */

function normalizeNameKey(str) {
  if (typeof str !== "string") return "";
  return str
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function toIsoOrNull(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") {
    const d = val.toDate();
    return d instanceof Date && !isNaN(d.getTime()) ? d.toISOString() : null;
  }
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (typeof val === "string") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

/**
 * Normaliza a lista de analistas de um ticket (novo formato `tratadoPor` ou legado).
 * Sempre retorna um array de objetos `{ uid, nome, assumidoEm }`.
 */
export function normalizeTicketAnalistas(ticketOrData) {
  if (!ticketOrData || typeof ticketOrData !== "object") {
    return [];
  }

  const rawList = ticketOrData.tratadoPor;
  if (Array.isArray(rawList) && rawList.length > 0) {
    const result = [];
    const seenUids = new Set();
    const seenNames = new Set();

    for (const item of rawList) {
      if (!item || typeof item !== "object") continue;
      const uid = typeof item.uid === "string" ? item.uid.trim() : "";
      const nome = typeof item.nome === "string" ? item.nome.trim() : "";
      if (!uid && !nome) continue;

      if (uid) {
        if (seenUids.has(uid)) continue;
        seenUids.add(uid);
      } else {
        const nameKey = normalizeNameKey(nome);
        if (seenNames.has(nameKey)) continue;
        seenNames.add(nameKey);
      }

      result.push({
        uid,
        nome: nome || "Analista",
        assumidoEm: toIsoOrNull(item.assumidoEm),
      });
    }

    if (result.length > 0) {
      return result;
    }
  }

  // Fallback para tickets legados que possuem apenas tratadoPorUid / tratadoPorNome
  const legacyUid =
    typeof ticketOrData.tratadoPorUid === "string"
      ? ticketOrData.tratadoPorUid.trim()
      : "";
  const legacyNome =
    typeof ticketOrData.tratadoPorNome === "string"
      ? ticketOrData.tratadoPorNome.trim()
      : "";

  if (legacyUid || legacyNome) {
    return [
      {
        uid: legacyUid,
        nome: legacyNome || "Analista",
        assumidoEm: null,
      },
    ];
  }

  return [];
}

/**
 * Indica se ao menos um analista já assumiu o ticket.
 */
export function hasAnyTicketAnalista(ticketOrData) {
  return normalizeTicketAnalistas(ticketOrData).length > 0;
}

/**
 * Indica se o usuário identificado por `uid` já está na lista de analistas do ticket.
 */
export function isUserInTicketAnalistas(ticketOrData, uid) {
  const cleanUid = typeof uid === "string" ? uid.trim() : "";
  if (!cleanUid) return false;
  return normalizeTicketAnalistas(ticketOrData).some((a) => a.uid === cleanUid);
}

/**
 * Adiciona um analista à lista (ou atualiza o nome caso o `uid` já exista, preservando `assumidoEm`).
 */
export function addAnalistaToList(currentList, { uid, nome, assumidoEm } = {}) {
  const list = Array.isArray(currentList)
    ? currentList.map((a) => ({
        uid: typeof a?.uid === "string" ? a.uid.trim() : "",
        nome: typeof a?.nome === "string" && a.nome.trim() ? a.nome.trim() : "Analista",
        assumidoEm: toIsoOrNull(a?.assumidoEm),
      }))
    : [];

  const cleanUid = typeof uid === "string" ? uid.trim() : "";
  const cleanNome = typeof nome === "string" ? nome.trim() : "";
  const cleanAssumidoEm = toIsoOrNull(assumidoEm);

  if (!cleanUid && !cleanNome) {
    return { list, added: false };
  }

  if (cleanUid) {
    const existingIdx = list.findIndex((a) => a.uid === cleanUid);
    if (existingIdx !== -1) {
      if (cleanNome) {
        list[existingIdx] = {
          ...list[existingIdx],
          nome: cleanNome,
        };
      }
      return { list, added: false };
    }
  } else {
    const targetNameKey = normalizeNameKey(cleanNome);
    const existingIdx = list.findIndex(
      (a) => !a.uid && normalizeNameKey(a.nome) === targetNameKey
    );
    if (existingIdx !== -1) {
      return { list, added: false };
    }
  }

  list.push({
    uid: cleanUid,
    nome: cleanNome || "Analista",
    assumidoEm: cleanAssumidoEm,
  });

  return { list, added: true };
}

/**
 * Remove o analista com o `uid` informado da lista.
 */
export function removeAnalistaFromList(currentList, uid) {
  const cleanUid = typeof uid === "string" ? uid.trim() : "";
  const normalized = Array.isArray(currentList)
    ? currentList.map((a) => ({
        uid: typeof a?.uid === "string" ? a.uid.trim() : "",
        nome: typeof a?.nome === "string" && a.nome.trim() ? a.nome.trim() : "Analista",
        assumidoEm: toIsoOrNull(a?.assumidoEm),
      }))
    : [];

  if (!cleanUid) {
    return { list: normalized, removed: false };
  }

  const nextList = normalized.filter((a) => a.uid !== cleanUid);
  return {
    list: nextList,
    removed: nextList.length !== normalized.length,
  };
}

/**
 * Monta os campos sincronizados para gravação no Firestore e retorno na API,
 * mantendo retrocompatibilidade com `tratadoPorUid` e `tratadoPorNome`.
 */
export function buildAnalistasUpdateFields(analistas) {
  const list = Array.isArray(analistas) ? analistas : [];
  return {
    tratadoPor: list,
    tratadoPorUids: list.map((a) => a.uid).filter(Boolean),
    tratadoPorUid: list[0]?.uid || null,
    tratadoPorNome:
      list.length > 0
        ? list.map((a) => a.nome).filter(Boolean).join(", ")
        : null,
  };
}
