const TIMEZONE = "America/Sao_Paulo";

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "bmp",
  "svg",
  "avif",
]);
const AUDIO_EXTENSIONS = new Set([
  "ogg",
  "oga",
  "opus",
  "mp3",
  "wav",
  "m4a",
  "aac",
  "weba",
]);
const VIDEO_EXTENSIONS = new Set(["mp4", "webm", "mov", "mkv", "avi", "m4v"]);

const STATUS_MAP = {
  started: {
    label: "Em atendimento",
    category: "active",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  talking: {
    label: "Conversando",
    category: "active",
    badgeClass:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300",
    dotClass: "bg-blue-500",
  },
  open: {
    label: "Aberto",
    category: "active",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  active: {
    label: "Ativo",
    category: "active",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  waiting: {
    label: "Aguardando",
    category: "waiting",
    badgeClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  pending: {
    label: "Pendente",
    category: "waiting",
    badgeClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  queued: {
    label: "Na fila",
    category: "waiting",
    badgeClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  bot: {
    label: "Bot",
    category: "active",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  closed: {
    label: "Encerrado",
    category: "closed",
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-400",
    dotClass: "bg-zinc-400 dark:bg-zinc-500",
  },
  finished: {
    label: "Finalizado",
    category: "closed",
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-400",
    dotClass: "bg-zinc-400 dark:bg-zinc-500",
  },
  resolved: {
    label: "Resolvido",
    category: "closed",
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-400",
    dotClass: "bg-zinc-400 dark:bg-zinc-500",
  },
  missed: {
    label: "Perdido",
    category: "closed",
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300",
    dotClass: "bg-red-500",
  },
  abandoned: {
    label: "Abandonado",
    category: "closed",
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300",
    dotClass: "bg-red-500",
  },
};

export function getStatusMeta(status) {
  const raw = typeof status === "string" ? status.trim() : "";
  const key = raw.toLowerCase();
  if (STATUS_MAP[key]) {
    return { ...STATUS_MAP[key], raw };
  }
  const fallbackLabel = raw
    ? raw.charAt(0).toUpperCase() + raw.slice(1)
    : "Sem status";
  return {
    label: fallbackLabel,
    raw,
    category: "other",
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    dotClass: "bg-zinc-400",
  };
}

export function formatPhoneDisplay(number) {
  if (typeof number !== "string") return "";
  const trimmed = number.trim();
  if (!trimmed) return "";

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("55")) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 12 && digits.startsWith("55")) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return trimmed;
}

export function getInitials(name) {
  if (typeof name !== "string" || !name.trim()) return "?";
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

export function getDateKey(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value || "";
  const month = parts.find((p) => p.type === "month")?.value || "";
  const day = parts.find((p) => p.type === "day")?.value || "";
  return year && month && day ? `${year}-${month}-${day}` : "";
}

export function formatMessageTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatFullDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(d);
}

export function formatDateDivider(iso) {
  if (!iso) return "";
  const key = getDateKey(iso);
  if (!key) return "";

  const now = new Date();
  const todayKey = getDateKey(now.toISOString());
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayKey = getDateKey(yesterday.toISOString());

  if (key === todayKey) return "Hoje";
  if (key === yesterdayKey) return "Ontem";

  const d = new Date(iso);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function formatChatListTime(iso) {
  if (!iso) return "";
  const key = getDateKey(iso);
  if (!key) return "";

  const now = new Date();
  const todayKey = getDateKey(now.toISOString());
  if (key === todayKey) return formatMessageTime(iso);

  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  if (key === getDateKey(yesterday.toISOString())) return "Ontem";

  const d = new Date(iso);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "2-digit",
  }).format(d);
}

export function isSafeHttpUrl(url) {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function extractExtension(source) {
  if (typeof source !== "string" || !source) return "";
  let target = source;
  try {
    if (source.startsWith("http://") || source.startsWith("https://")) {
      target = new URL(source).pathname;
    }
  } catch {
    // usa source bruto
  }
  const clean = target.split("?")[0].split("#")[0];
  const lastDot = clean.lastIndexOf(".");
  if (lastDot === -1) return "";
  return clean.slice(lastDot + 1).toLowerCase();
}

export function getAttachmentKind(attachment) {
  if (!attachment) return "file";
  const mime = String(attachment.mimeType || "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime === "application/pdf") return "pdf";

  const ext =
    extractExtension(attachment.name) || extractExtension(attachment.url);
  if (IMAGE_EXTENSIONS.has(ext)) return "image";
  if (AUDIO_EXTENSIONS.has(ext)) return "audio";
  if (VIDEO_EXTENSIONS.has(ext)) return "video";
  if (ext === "pdf") return "pdf";

  return "file";
}

export function formatFileSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return "";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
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
  weba: "audio/webm",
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

const EXT_BY_MIME = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/webm": "webm",
  "video/mp4": "mp4",
};

export function formatDurationSeconds(totalSeconds) {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao processar o áudio gravado."));
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = dataUrl.indexOf(",");
      resolve(commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.readAsDataURL(blob);
  });
}

export function inferMimeTypeFromName(fileName = "", fallback = "") {
  if (typeof fallback === "string" && fallback.trim()) {
    return fallback.trim().toLowerCase();
  }
  const ext = extractExtension(fileName);
  return MIME_BY_EXTENSION[ext] || "application/octet-stream";
}

export function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler arquivo selecionado."));
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = dataUrl.indexOf(",");
      const dataUrlMimeMatch = dataUrl.match(/^data:([^;,]+);base64,/i);
      const dataUrlMime = dataUrlMimeMatch ? dataUrlMimeMatch[1].trim() : "";
      const base64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;

      const mimeType = inferMimeTypeFromName(
        file.name,
        file.type || dataUrlMime
      );

      let resolvedName = (file.name || "").trim();
      if (!resolvedName) {
        const ext = EXT_BY_MIME[mimeType];
        resolvedName = ext ? `arquivo.${ext}` : "arquivo";
      } else if (!resolvedName.includes(".") && EXT_BY_MIME[mimeType]) {
        resolvedName = `${resolvedName}.${EXT_BY_MIME[mimeType]}`;
      }

      resolve({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: resolvedName,
        mimeType,
        size: file.size || 0,
        base64,
        previewUrl:
          mimeType.startsWith("image/") || mimeType.startsWith("audio/")
            ? dataUrl
            : "",
        url: "",
      });
    };
    reader.readAsDataURL(file);
  });
}

const URL_TOKEN_RE = /(https?:\/\/[^\s<>"']+)/gi;
const INLINE_HTML_TAG_RE =
  /<\/?(?:p|br|div|span|strong|b|em|i|u|s|del|ul|ol|li|a|h[1-6]|blockquote|code|pre|hr)\b[^>]*>/i;

export function containsInlineHtml(text) {
  return typeof text === "string" && INLINE_HTML_TAG_RE.test(text);
}

function decodeHtmlEntities(text) {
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

export function stripInlineHtmlToText(text) {
  if (typeof text !== "string" || !text) return "";
  const visible = text.replace(/[\u200B-\u200D\uFEFF]/g, "");
  if (!containsInlineHtml(visible)) return visible.trim();

  const cleaned = visible
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr)>/gi, " ")
    .replace(/<[^>]+>/g, "");

  return decodeHtmlEntities(cleaned).replace(/\s+/g, " ").trim();
}

export function splitTextWithLinks(text) {
  if (typeof text !== "string" || !text) return [];
  const parts = text.split(URL_TOKEN_RE);
  return parts
    .filter((part) => part.length > 0)
    .map((part) => {
      if (/^https?:\/\//i.test(part) && isSafeHttpUrl(part)) {
        return { type: "link", value: part };
      }
      return { type: "text", value: part };
    });
}
