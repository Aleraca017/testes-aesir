import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  fetchOctadeskMessages,
  isValidOctadeskChatId,
  sendOctadeskMessage,
} from "@/lib/octadesk-server";

const ROTA_OCTADESK = "inteligencia-telecom-plantao-octadesk";

async function resolveAgentEmail(access) {
  const fromAccess =
    typeof access?.email === "string" ? access.email.trim() : "";
  if (fromAccess) return fromAccess;
  const session = await getSession().catch(() => null);
  return typeof session?.email === "string" ? session.email.trim() : "";
}
const MAX_BODY_LENGTH = 10000;
const MAX_ATTACHMENTS = 5;
const MAX_BASE64_LENGTH = 14 * 1024 * 1024; // ~10 MB em binário

function sanitizeAttachmentUrl(rawUrl) {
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

const MIME_BY_EXTENSION = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  avif: "image/avif",
  pdf: "application/pdf",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/opus",
  wav: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
};

const MIME_TYPE_RE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}$/i;

function extractMimeFromDataUrl(rawBase64) {
  if (typeof rawBase64 !== "string") return "";
  const match = rawBase64.trim().match(/^data:([^;,]+);base64,/i);
  return match ? match[1].trim().toLowerCase() : "";
}

function resolveAttachmentMimeType(providedMime, rawBase64, fileName) {
  const candidates = [
    typeof providedMime === "string" ? providedMime.trim().toLowerCase() : "",
    extractMimeFromDataUrl(rawBase64),
  ];

  for (const candidate of candidates) {
    if (candidate && MIME_TYPE_RE.test(candidate)) {
      return candidate;
    }
  }

  const cleanName = String(fileName || "").split("?")[0].split("#")[0];
  const lastDot = cleanName.lastIndexOf(".");
  const ext = lastDot !== -1 ? cleanName.slice(lastDot + 1).toLowerCase() : "";
  return MIME_BY_EXTENSION[ext] || "application/octet-stream";
}

function stripDataUrlPrefix(rawBase64) {
  if (typeof rawBase64 !== "string") return "";
  const trimmed = rawBase64.trim();
  const commaIdx = trimmed.indexOf(",");
  const withoutPrefix =
    trimmed.startsWith("data:") && commaIdx !== -1
      ? trimmed.slice(commaIdx + 1)
      : trimmed;
  return withoutPrefix.replace(/\s+/g, "");
}

function sanitizeOutgoingAttachments(rawAttachments) {
  if (!Array.isArray(rawAttachments)) return { ok: true, items: [] };
  if (rawAttachments.length > MAX_ATTACHMENTS) {
    return {
      ok: false,
      error: `É permitido enviar no máximo ${MAX_ATTACHMENTS} anexos por mensagem.`,
    };
  }

  const items = [];
  for (let i = 0; i < rawAttachments.length; i += 1) {
    const item = rawAttachments[i];
    if (!item || typeof item !== "object") continue;

    const name =
      typeof item.name === "string" && item.name.trim()
        ? item.name.trim().slice(0, 200)
        : `anexo-${i + 1}`;
    const base64 = stripDataUrlPrefix(item.base64);
    const url = sanitizeAttachmentUrl(item.url);
    const mimeType = resolveAttachmentMimeType(
      item.mimeType || item.contentType || item.type,
      item.base64,
      name
    );

    if (item.url && !url) {
      return {
        ok: false,
        error: `URL inválida no anexo "${name}". Utilize apenas http:// ou https://.`,
      };
    }

    if (base64.length > MAX_BASE64_LENGTH) {
      return {
        ok: false,
        error: `O anexo "${name}" excede o limite de 10 MB.`,
      };
    }

    if (!base64 && !url) {
      return {
        ok: false,
        error: `O anexo "${name}" precisa de arquivo (base64) ou URL válida.`,
      };
    }

    const sanitized = { name, mimeType };
    if (base64) sanitized.base64 = base64;
    if (url) sanitized.url = url;
    items.push(sanitized);
  }

  return { ok: true, items };
}

// GET /api/inteligencia/telecom/plantao/octadesk/chats/[id]/messages
export async function GET(request, context) {
  try {
    const auth = await authorize({ rota: ROTA_OCTADESK, request });
    if (!auth.ok) return auth.response;

    const resolvedParams = await context.params;
    const chatId = typeof resolvedParams?.id === "string" ? resolvedParams.id.trim() : "";
    if (!isValidOctadeskChatId(chatId)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador de conversa inválido." },
        { status: 400 }
      );
    }

    const agentEmail = await resolveAgentEmail(auth.access);
    const { searchParams } = new URL(request.url);
    const force = searchParams.get("force") === "1";
    const clientFingerprint = (searchParams.get("fingerprint") || "").trim();

    const { messages, fingerprint } = await fetchOctadeskMessages(chatId, {
      force,
      agentEmail,
    });
    const serverTime = new Date().toISOString();

    if (clientFingerprint && clientFingerprint === fingerprint) {
      return NextResponse.json({
        unchanged: true,
        fingerprint,
        serverTime,
      });
    }

    return NextResponse.json({
      unchanged: false,
      messages,
      fingerprint,
      serverTime,
    });
  } catch (error) {
    const status =
      typeof error?.status === "number" && error.status >= 400 && error.status < 600
        ? error.status
        : 500;
    console.error("[OCTADESK_MESSAGES_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: error?.code || "SERVER_ERROR",
        error: error?.message || "Erro ao consultar mensagens da conversa.",
      },
      { status }
    );
  }
}

// POST /api/inteligencia/telecom/plantao/octadesk/chats/[id]/messages
export async function POST(request, context) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: ROTA_OCTADESK, request });
    if (!auth.ok) return auth.response;

    const resolvedParams = await context.params;
    const chatId = typeof resolvedParams?.id === "string" ? resolvedParams.id.trim() : "";
    if (!isValidOctadeskChatId(chatId)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador de conversa inválido." },
        { status: 400 }
      );
    }

    const payload = await request.json().catch(() => null);
    if (!payload || typeof payload !== "object") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Corpo da requisição inválido." },
        { status: 400 }
      );
    }

    const type = payload.type === "internal" ? "internal" : "public";
    const body = typeof payload.body === "string" ? payload.body.trim() : "";
    const channel =
      typeof payload.channel === "string" && payload.channel.trim()
        ? payload.channel.trim().toLowerCase().slice(0, 60)
        : "web";

    if (body.length > MAX_BODY_LENGTH) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: `A mensagem não pode ultrapassar ${MAX_BODY_LENGTH} caracteres.`,
        },
        { status: 400 }
      );
    }

    const attachmentsCheck = sanitizeOutgoingAttachments(payload.attachments);
    if (!attachmentsCheck.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: attachmentsCheck.error },
        { status: 400 }
      );
    }

    if (!body && attachmentsCheck.items.length === 0) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Digite uma mensagem ou anexe pelo menos um arquivo.",
        },
        { status: 400 }
      );
    }

    const agentEmail = await resolveAgentEmail(auth.access);
    const result = await sendOctadeskMessage(chatId, {
      type,
      body,
      attachments: attachmentsCheck.items,
      channel,
      agentEmail,
    });

    await auditLog("octadesk_mensagem_enviada", {
      ip,
      uid: auth.access.uid,
      chatId,
      type,
      channel,
      attachmentsCount: attachmentsCheck.items.length,
    });

    return NextResponse.json(
      {
        success: true,
        message: result.message,
      },
      { status: 201 }
    );
  } catch (error) {
    const status =
      typeof error?.status === "number" && error.status >= 400 && error.status < 600
        ? error.status
        : 500;
    console.error(
      "[OCTADESK_MESSAGES_POST]",
      status,
      error?.code || "SERVER_ERROR",
      error?.message || ""
    );
    return NextResponse.json(
      {
        code: error?.code || "SERVER_ERROR",
        error: error?.message || "Erro ao enviar mensagem no Octadesk.",
      },
      { status }
    );
  }
}
