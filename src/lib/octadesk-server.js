import "server-only";
import { createHash } from "node:crypto";

const CHAT_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;
const CHATS_CACHE_TTL_MS = 2000;
const MESSAGES_CACHE_TTL_MS = 1800;
const MAX_CHATS_CACHE_ENTRIES = 50;
const MAX_MESSAGE_CACHE_ENTRIES = 80;
const GET_TIMEOUT_MS = 15000;
const POST_TIMEOUT_MS = 25000;

// Cache curto + deduplicação de requisições simultâneas em memória (por instância Cloud Run)
// Escopado por octa-agent-email para respeitar visibilidade do agente sem multiplicar chamadas.
const chatsCache = new Map();
const chatsInFlight = new Map();

const messagesCache = new Map();
const messagesInFlight = new Map();

export function extractAgentEmailFromAccess(access) {
  return typeof access?.email === "string" ? access.email.trim() : "";
}

export function getOctadeskConfig() {
  const rawUrl = process.env.OCTADESK_URL?.trim() || "";
  const apiKey = process.env.OCTADESK_KEY?.trim() || "";
  const baseUrl = rawUrl.replace(/\/+$/, "");

  if (!baseUrl || !apiKey) {
    return null;
  }

  return { baseUrl, apiKey };
}

export function isValidOctadeskChatId(chatId) {
  return typeof chatId === "string" && CHAT_ID_RE.test(chatId.trim());
}

export function computePayloadFingerprint(value) {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex")
    .slice(0, 24);
}

function extractCollection(payload, keys) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    for (const key of keys) {
      if (Array.isArray(payload[key])) return payload[key];
    }
  }
  return [];
}

function pickFirstString(...candidates) {
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }
  return "";
}

const INLINE_HTML_TAG_RE =
  /<\/?(?:p|br|div|span|strong|b|em|i|u|s|del|ul|ol|li|a|h[1-6]|blockquote|code|pre|hr)\b[^>]*>/i;

function decodeBasicHtmlEntities(text) {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

function stripInvisibleChars(text) {
  if (typeof text !== "string") return "";
  return text.replace(/[\u200B-\u200D\uFEFF]/g, "");
}

function stripInlineHtmlToText(rawText) {
  if (typeof rawText !== "string" || !rawText) return "";
  const visible = stripInvisibleChars(rawText);
  if (!INLINE_HTML_TAG_RE.test(visible)) return visible.trim();

  const cleaned = visible
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr)>/gi, " ")
    .replace(/<[^>]+>/g, "");

  return decodeBasicHtmlEntities(cleaned).replace(/\s+/g, " ").trim();
}

function sanitizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

export function normalizeChat(raw) {
  if (!raw || typeof raw !== "object") return null;

  const id = pickFirstString(
    typeof raw.id === "number" ? String(raw.id) : raw.id,
    typeof raw._id === "number" ? String(raw._id) : raw._id
  );
  if (!id) return null;

  const contactRaw =
    raw.contact && typeof raw.contact === "object" ? raw.contact : {};
  const firstPhoneContact = Array.isArray(contactRaw.phoneContacts)
    ? contactRaw.phoneContacts.find((p) => p?.number)
    : null;

  const contactName =
    pickFirstString(
      contactRaw.name,
      contactRaw.nome,
      raw.contactName,
      contactRaw.email
    ) || "Contato sem nome";

  const contactNumber = pickFirstString(
    contactRaw.number,
    contactRaw.phone,
    contactRaw.phoneNumber,
    firstPhoneContact?.number,
    raw.number && typeof raw.number === "string" ? raw.number : ""
  );

  const agentRaw =
    raw.agent && typeof raw.agent === "object" ? raw.agent : null;
  const agentNome = agentRaw
    ? pickFirstString(agentRaw.nome, agentRaw.name, agentRaw.email)
    : "";

  const status = pickFirstString(raw.status) || "open";
  const channel = pickFirstString(raw.channel, raw.origin) || "whatsapp";

  const lastMessageSource =
    raw.lastMessage ??
    raw.last_message ??
    raw.lastPublicMessage ??
    (Array.isArray(raw.messages) && raw.messages.length > 0
      ? raw.messages[raw.messages.length - 1]
      : null);

  const lastMessageRaw =
    lastMessageSource && typeof lastMessageSource === "object"
      ? lastMessageSource
      : null;

  const updatedAt =
    pickFirstString(
      lastMessageRaw?.time,
      lastMessageRaw?.createdAt,
      raw.lastMessageAt,
      raw.lastInteractionAt,
      raw.lastMessageDate,
      raw.updatedAt,
      raw.modifiedAt,
      raw.createdAt
    ) || null;

  const rawLastPreview = stripInlineHtmlToText(
    pickFirstString(
      typeof lastMessageSource === "string" ? lastMessageSource : "",
      lastMessageRaw?.body,
      lastMessageRaw?.text,
      lastMessageRaw?.content
    )
  );
  const lastMessageHasAttachments =
    Array.isArray(lastMessageRaw?.attachments) &&
    lastMessageRaw.attachments.length > 0;
  const lastMessagePreview =
    rawLastPreview || (lastMessageHasAttachments ? "[Anexo]" : "");
  const lastMessageId = pickFirstString(
    typeof lastMessageRaw?.id === "number"
      ? String(lastMessageRaw.id)
      : lastMessageRaw?.id,
    typeof lastMessageRaw?._id === "number"
      ? String(lastMessageRaw._id)
      : lastMessageRaw?._id
  );
  const lastMessageSenderType = pickFirstString(
    lastMessageRaw?.sentBy?.type,
    lastMessageRaw?.sender?.type
  ).toLowerCase();
  const lastMessageReadAt = pickFirstString(lastMessageRaw?.readAt) || null;
  const lastMessageStatus =
    pickFirstString(lastMessageRaw?.status).toLowerCase() || "";

  const unreadCountRaw =
    raw.unreadCount ?? raw.unreadMessagesCount ?? raw.unreadMessages;
  const unreadCount =
    typeof unreadCountRaw === "number" && Number.isFinite(unreadCountRaw)
      ? Math.max(0, unreadCountRaw)
      : 0;

  let lastMessageRead = null;
  if (unreadCount > 0 || raw.unread === true) {
    lastMessageRead = false;
  } else if (lastMessageRaw) {
    if (
      lastMessageStatus === "read" ||
      Boolean(lastMessageReadAt) ||
      lastMessageRaw.read === true
    ) {
      lastMessageRead = true;
    } else if (
      lastMessageRaw.read === false ||
      lastMessageRaw.readAt === null ||
      ["unread", "sent", "delivered", "received", "pending"].includes(
        lastMessageStatus
      )
    ) {
      lastMessageRead = false;
    }
  } else if (typeof raw.read === "boolean") {
    lastMessageRead = raw.read;
  } else if (typeof raw.unread === "boolean") {
    lastMessageRead = !raw.unread;
  } else if (typeof unreadCountRaw === "number" && unreadCountRaw === 0) {
    lastMessageRead = true;
  }

  return {
    id,
    contact: {
      name: contactName,
      number: contactNumber,
      email: pickFirstString(contactRaw.email),
      thumbUrl: sanitizeHttpUrl(contactRaw.thumbUrl || contactRaw.avatar),
    },
    agent: agentNome
      ? {
          nome: agentNome,
          email: pickFirstString(agentRaw?.email),
        }
      : null,
    status,
    channel,
    updatedAt,
    lastMessageId,
    lastMessageSenderType,
    lastMessagePreview,
    lastMessageReadAt,
    lastMessageStatus,
    lastMessageRead,
    unreadCount,
  };
}

export function normalizeAttachment(raw, index = 0) {
  if (!raw || typeof raw !== "object") return null;

  const url = sanitizeHttpUrl(raw.url || raw.fileUrl || raw.href);
  const name =
    pickFirstString(raw.name, raw.fileName, raw.filename) ||
    `anexo-${index + 1}`;
  const id =
    pickFirstString(
      typeof raw.id === "number" ? String(raw.id) : raw.id,
      typeof raw._id === "number" ? String(raw._id) : raw._id
    ) || `${name}-${index}`;

  if (!url && !name) return null;

  return {
    id,
    name,
    url,
    mimeType: pickFirstString(raw.mimeType, raw.contentType, raw.type),
  };
}

export function normalizeMessage(raw, fallbackChatId = "") {
  if (!raw || typeof raw !== "object") return null;

  const id =
    pickFirstString(
      typeof raw.id === "number" ? String(raw.id) : raw.id,
      typeof raw._id === "number" ? String(raw._id) : raw._id
    ) ||
    `${raw.time || raw.createdAt || "msg"}-${String(raw.body || "").slice(0, 16)}`;

  const sentByRaw =
    raw.sentBy && typeof raw.sentBy === "object"
      ? raw.sentBy
      : raw.sender && typeof raw.sender === "object"
        ? raw.sender
        : {};

  const sentByType =
    pickFirstString(sentByRaw.type).toLowerCase() || "agent";
  const sentByName =
    pickFirstString(sentByRaw.name, sentByRaw.nome, sentByRaw.email) ||
    (sentByType === "contact" ? "Contato" : "Agente");

  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments
        .map((att, idx) => normalizeAttachment(att, idx))
        .filter(Boolean)
    : [];

  const rawBody =
    typeof raw.body === "string"
      ? raw.body
      : typeof raw.content === "string"
        ? raw.content
        : "";

  const messageType =
    pickFirstString(raw.type).toLowerCase() === "internal"
      ? "internal"
      : "public";

  return {
    id,
    chatId: pickFirstString(raw.chatId, fallbackChatId),
    time: pickFirstString(raw.time, raw.createdAt, raw.sentAt) || null,
    type: messageType,
    body: rawBody,
    readAt: pickFirstString(raw.readAt) || null,
    status: pickFirstString(raw.status).toLowerCase() || "",
    errorMessage: pickFirstString(raw.errorMessage) || "",
    errorCode: pickFirstString(raw.errorCode) || "",
    attachments,
    sentBy: {
      id: pickFirstString(sentByRaw.id),
      name: sentByName,
      email: pickFirstString(sentByRaw.email),
      type: sentByType,
    },
  };
}

function flattenValidationMessages(value) {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          return pickFirstString(
            item.message,
            item.msg,
            item.error,
            item.detail
          );
        }
        return "";
      })
      .filter(Boolean);
    if (parts.length > 0) return parts.join("; ");
  }
  return "";
}

function parseOctadeskErrorMessage(status, rawText) {
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      const errorCode = pickFirstString(parsed?.code).toUpperCase();
      if (errorCode === "CHAT_CLOSE_NOT_ALLOWED") {
        return "Seu usuário no Octadesk não tem permissão para encerrar esta conversa (verifique se o atendimento está atribuído a você).";
      }
      const msg = pickFirstString(
        flattenValidationMessages(parsed?.message),
        flattenValidationMessages(parsed?.errors),
        flattenValidationMessages(parsed?.detail),
        flattenValidationMessages(parsed?.error)
      );
      if (msg) {
        if (/not allowed to close chat/i.test(msg)) {
          return "Seu usuário no Octadesk não tem permissão para encerrar esta conversa (verifique se o atendimento está atribuído a você).";
        }
        return msg;
      }
    } catch {
      const trimmed = rawText.trim();
      if (trimmed && trimmed.length <= 300) return trimmed;
    }
  }

  if (status === 401 || status === 403) {
    return "Credenciais da API Octadesk inválidas ou sem permissão.";
  }
  if (status === 404) {
    return "Conversa não encontrada no Octadesk.";
  }
  if (status === 429) {
    return "Limite de requisições do Octadesk atingido. Aguarde alguns segundos.";
  }
  return `Erro ao comunicar com o Octadesk (HTTP ${status}).`;
}

async function octadeskRequest(
  path,
  { method = "GET", body, timeoutMs = GET_TIMEOUT_MS, agentEmail = "" } = {}
) {
  const config = getOctadeskConfig();
  if (!config) {
    const err = new Error(
      "Integração Octadesk não configurada no servidor (OCTADESK_URL / OCTADESK_KEY)."
    );
    err.status = 503;
    err.code = "OCTADESK_NOT_CONFIGURED";
    throw err;
  }

  const headers = {
    Accept: "application/json",
    "x-api-key": config.apiKey,
  };
  const cleanAgentEmail =
    typeof agentEmail === "string" ? agentEmail.trim() : "";
  if (cleanAgentEmail) {
    headers["octa-agent-email"] = cleanAgentEmail;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    const err = new Error(
      isTimeout
        ? "Tempo limite excedido ao consultar o Octadesk."
        : "Não foi possível conectar ao servidor do Octadesk."
    );
    err.status = isTimeout ? 504 : 502;
    err.code = isTimeout ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNREACHABLE";
    throw err;
  }

  const rawText = await response.text().catch(() => "");

  if (!response.ok) {
    console.error(
      "[OCTADESK_UPSTREAM]",
      method,
      path,
      response.status,
      rawText.slice(0, 1000)
    );
    const err = new Error(parseOctadeskErrorMessage(response.status, rawText));
    err.status = response.status >= 400 && response.status < 600 ? response.status : 502;
    err.code = "OCTADESK_UPSTREAM_ERROR";
    throw err;
  }

  if (!rawText) return null;

  try {
    return JSON.parse(rawText);
  } catch {
    const err = new Error("Resposta inválida recebida do Octadesk.");
    err.status = 502;
    err.code = "OCTADESK_INVALID_JSON";
    throw err;
  }
}

function pruneMapCache(map, maxEntries, now) {
  if (map.size < maxEntries) return;
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAt <= now) {
      map.delete(key);
    }
  }
  if (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
}

export function invalidateOctadeskCache(chatId = "") {
  chatsCache.clear();
  if (chatId) {
    const suffix = `:${chatId}`;
    for (const key of messagesCache.keys()) {
      if (key === chatId || key.endsWith(suffix)) {
        messagesCache.delete(key);
      }
    }
  } else {
    messagesCache.clear();
  }
}

export async function fetchOctadeskChats({ force = false, agentEmail = "" } = {}) {
  const cleanEmail = typeof agentEmail === "string" ? agentEmail.trim() : "";
  const cacheKey = cleanEmail.toLowerCase() || "__default__";
  const now = Date.now();
  const cached = chatsCache.get(cacheKey);
  if (!force && cached && cached.expiresAt > now) {
    return {
      chats: cached.data,
      fingerprint: cached.fingerprint,
    };
  }

  const activeRequest = !force ? chatsInFlight.get(cacheKey) : null;
  if (activeRequest) {
    return activeRequest;
  }

  const promise = (async () => {
    const payload = await octadeskRequest("/chat", {
      method: "GET",
      timeoutMs: GET_TIMEOUT_MS,
      agentEmail: cleanEmail,
    });

    const rawList = extractCollection(payload, [
      "items",
      "data",
      "chats",
      "results",
    ]);

    const chats = rawList.map(normalizeChat).filter(Boolean);
    const fingerprint = computePayloadFingerprint(chats);

    pruneMapCache(chatsCache, MAX_CHATS_CACHE_ENTRIES, Date.now());
    chatsCache.set(cacheKey, {
      expiresAt: Date.now() + CHATS_CACHE_TTL_MS,
      data: chats,
      fingerprint,
    });

    return { chats, fingerprint };
  })();

  chatsInFlight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    if (chatsInFlight.get(cacheKey) === promise) {
      chatsInFlight.delete(cacheKey);
    }
  }
}

export async function fetchOctadeskMessages(
  chatId,
  { force = false, agentEmail = "" } = {}
) {
  const cleanId = typeof chatId === "string" ? chatId.trim() : "";
  if (!isValidOctadeskChatId(cleanId)) {
    const err = new Error("Identificador de conversa inválido.");
    err.status = 400;
    err.code = "INVALID_CHAT_ID";
    throw err;
  }

  const cleanEmail = typeof agentEmail === "string" ? agentEmail.trim() : "";
  const cacheKey = `${cleanEmail.toLowerCase() || "__default__"}:${cleanId}`;
  const now = Date.now();
  const cached = messagesCache.get(cacheKey);
  if (!force && cached && cached.expiresAt > now) {
    return {
      messages: cached.data,
      fingerprint: cached.fingerprint,
    };
  }

  const activeRequest = !force ? messagesInFlight.get(cacheKey) : null;
  if (activeRequest) {
    return activeRequest;
  }

  const promise = (async () => {
    const payload = await octadeskRequest(
      `/chat/${encodeURIComponent(cleanId)}/messages`,
      {
        method: "GET",
        timeoutMs: GET_TIMEOUT_MS,
        agentEmail: cleanEmail,
      }
    );

    const rawList = extractCollection(payload, [
      "items",
      "data",
      "messages",
      "results",
    ]);

    const messages = rawList
      .map((item) => normalizeMessage(item, cleanId))
      .filter(Boolean)
      .sort((a, b) => {
        const ta = a.time ? Date.parse(a.time) : 0;
        const tb = b.time ? Date.parse(b.time) : 0;
        if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
          return ta - tb;
        }
        return 0;
      });

    const fingerprint = computePayloadFingerprint(messages);
    pruneMapCache(messagesCache, MAX_MESSAGE_CACHE_ENTRIES, Date.now());
    messagesCache.set(cacheKey, {
      expiresAt: Date.now() + MESSAGES_CACHE_TTL_MS,
      data: messages,
      fingerprint,
    });

    return { messages, fingerprint };
  })();

  messagesInFlight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    if (messagesInFlight.get(cacheKey) === promise) {
      messagesInFlight.delete(cacheKey);
    }
  }
}

export async function sendOctadeskMessage(
  chatId,
  { type, body, attachments, channel, agentEmail = "" }
) {
  const cleanId = typeof chatId === "string" ? chatId.trim() : "";
  if (!isValidOctadeskChatId(cleanId)) {
    const err = new Error("Identificador de conversa inválido.");
    err.status = 400;
    err.code = "INVALID_CHAT_ID";
    throw err;
  }

  const cleanEmail = typeof agentEmail === "string" ? agentEmail.trim() : "";
  if (!cleanEmail) {
    const err = new Error(
      "E-mail do usuário logado não encontrado na sessão para envio ao Octadesk."
    );
    err.status = 400;
    err.code = "MISSING_AGENT_EMAIL";
    throw err;
  }

  const cleanBody = typeof body === "string" ? body.trim() : "";
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;

  const payload = {
    chatId: cleanId,
    type: type === "internal" ? "internal" : "public",
    // A API do Octadesk exige body não-vazio mesmo quando há apenas anexos
    body: cleanBody || (hasAttachments ? " " : ""),
    channel: pickFirstString(channel) || "web",
  };

  if (hasAttachments) {
    payload.attachments = attachments;
  }

  let responseData;
  try {
    responseData = await octadeskRequest(
      `/chat/${encodeURIComponent(cleanId)}/messages`,
      {
        method: "POST",
        body: payload,
        timeoutMs: POST_TIMEOUT_MS,
        agentEmail: cleanEmail,
      }
    );
  } catch (error) {
    // Caso o validador do Octadesk faça trim() em " " antes do @IsNotEmpty(), tenta com caractere invisível
    const isEmptyBodyError =
      !cleanBody &&
      hasAttachments &&
      error?.status === 400 &&
      /body should not be empty/i.test(String(error?.message || ""));

    if (isEmptyBodyError) {
      responseData = await octadeskRequest(
        `/chat/${encodeURIComponent(cleanId)}/messages`,
        {
          method: "POST",
          body: { ...payload, body: "\u200B" },
          timeoutMs: POST_TIMEOUT_MS,
          agentEmail: cleanEmail,
        }
      );
    } else {
      throw error;
    }
  }

  invalidateOctadeskCache(cleanId);

  const normalized =
    responseData && typeof responseData === "object"
      ? normalizeMessage(responseData, cleanId)
      : null;

  return {
    message: normalized,
  };
}

export async function closeOctadeskChat(chatId, { agentEmail = "" } = {}) {
  const cleanId = typeof chatId === "string" ? chatId.trim() : "";
  if (!isValidOctadeskChatId(cleanId)) {
    const err = new Error("Identificador de conversa inválido.");
    err.status = 400;
    err.code = "INVALID_CHAT_ID";
    throw err;
  }

  const cleanEmail = typeof agentEmail === "string" ? agentEmail.trim() : "";
  if (!cleanEmail) {
    const err = new Error(
      "E-mail do usuário logado não encontrado na sessão para encerrar no Octadesk."
    );
    err.status = 400;
    err.code = "MISSING_AGENT_EMAIL";
    throw err;
  }

  const endpoint = `/chat/${encodeURIComponent(cleanId)}/close`;
  let responseData;
  try {
    responseData = await octadeskRequest(endpoint, {
      method: "PUT",
      timeoutMs: GET_TIMEOUT_MS,
      agentEmail: cleanEmail,
    });
  } catch (error) {
    // Fallback defensivo caso algum ambiente/proxy Octadesk aceite apenas POST em /chat/{id}/close
    if (error?.status === 405) {
      responseData = await octadeskRequest(endpoint, {
        method: "POST",
        timeoutMs: GET_TIMEOUT_MS,
        agentEmail: cleanEmail,
      });
    } else {
      throw error;
    }
  }

  invalidateOctadeskCache(cleanId);

  const normalized =
    responseData && typeof responseData === "object"
      ? normalizeChat(responseData)
      : null;

  return {
    chat: normalized,
  };
}
