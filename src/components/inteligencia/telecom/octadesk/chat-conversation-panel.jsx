"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Headset,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  Paperclip,
  Phone,
  PhoneOff,
  RefreshCw,
  Send,
  Sparkles,
  Upload,
  X,
  ZoomIn,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AttachmentLightbox } from "./attachment-lightbox";
import { AudioRecorderBar } from "./audio-recorder-bar";
import {
  containsInlineHtml,
  formatDateDivider,
  formatFileSize,
  formatFullDateTime,
  formatMessageTime,
  formatPhoneDisplay,
  getAttachmentKind,
  getDateKey,
  getInitials,
  getStatusMeta,
  isSafeHttpUrl,
  readFileAsBase64,
  splitTextWithLinks,
  stripInlineHtmlToText,
} from "./octadesk-utils";

const MAX_ATTACHMENTS = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_INLINE_HTML_TAGS = [
  "p",
  "br",
  "div",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "ul",
  "ol",
  "li",
  "a",
  "blockquote",
  "code",
  "pre",
  "hr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
];

const BLOCKED_HTML_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "svg",
  "math",
  "template",
  "form",
  "input",
  "button",
  "select",
  "textarea",
  "link",
  "meta",
  "base",
]);

function renderLinkifiedPlainText(text, isOutgoingBlue, keyPrefix) {
  const tokens = splitTextWithLinks(text);
  return tokens.map((token, idx) =>
    token.type === "link" ? (
      <a
        key={`${keyPrefix}-link-${idx}`}
        href={token.value}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "underline underline-offset-2 break-all transition-opacity hover:opacity-80",
          isOutgoingBlue
            ? "text-blue-100"
            : "text-blue-600 dark:text-blue-400"
        )}
      >
        {token.value}
      </a>
    ) : (
      <React.Fragment key={`${keyPrefix}-txt-${idx}`}>
        {token.value}
      </React.Fragment>
    )
  );
}

function parseSanitizedHtmlDocument(rawHtml) {
  if (typeof window === "undefined") return null;

  // Preferência nativa pela Sanitizer API (Document.parseHTML) quando suportada
  if (typeof Document !== "undefined" && "parseHTML" in Document) {
    try {
      return Document.parseHTML(rawHtml, {
        sanitizer: {
          elements: ["html", "body", ...ALLOWED_INLINE_HTML_TAGS],
          attributes: ["href"],
        },
      });
    } catch {
      // fallback abaixo se a assinatura do sanitizer divergir no navegador
    }
  }

  if (typeof DOMParser !== "undefined") {
    try {
      return new DOMParser().parseFromString(rawHtml, "text/html");
    } catch {
      return null;
    }
  }

  return null;
}

function convertDomNodeToReact(node, isOutgoingBlue, keyPath, insideAnchor = false) {
  if (!node) return null;

  // Node.TEXT_NODE === 3
  if (node.nodeType === 3) {
    const value = node.textContent || "";
    if (!value) return null;
    if (insideAnchor) return value;
    return renderLinkifiedPlainText(value, isOutgoingBlue, keyPath);
  }

  // Node.ELEMENT_NODE === 1
  if (node.nodeType !== 1) return null;

  const tag = String(node.tagName || "").toLowerCase();
  if (BLOCKED_HTML_TAGS.has(tag)) return null;

  const childNodes = Array.from(node.childNodes || []);
  const children = childNodes
    .map((child, idx) =>
      convertDomNodeToReact(
        child,
        isOutgoingBlue,
        `${keyPath}-${idx}`,
        insideAnchor || tag === "a"
      )
    )
    .filter((item) => item !== null && item !== undefined);

  if (tag === "br") {
    return <br key={keyPath} />;
  }
  if (tag === "hr") {
    return (
      <hr
        key={keyPath}
        className={cn(
          "my-2 border-t",
          isOutgoingBlue
            ? "border-white/25"
            : "border-zinc-200 dark:border-zinc-700"
        )}
      />
    );
  }

  if (tag === "a") {
    const rawHref = node.getAttribute("href") || "";
    if (isSafeHttpUrl(rawHref)) {
      return (
        <a
          key={keyPath}
          href={rawHref}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "underline underline-offset-2 break-all transition-opacity hover:opacity-80",
            isOutgoingBlue
              ? "text-blue-100"
              : "text-blue-600 dark:text-blue-400"
          )}
        >
          {children.length > 0 ? children : rawHref}
        </a>
      );
    }
    return <React.Fragment key={keyPath}>{children}</React.Fragment>;
  }

  if (tag === "p") {
    // Evita parágrafos completamente vazios gerando grandes buracos verticais
    const textOnly = (node.textContent || "").replace(/\u00a0/g, "").trim();
    const hasLineBreak = childNodes.some(
      (c) => c.nodeType === 1 && String(c.tagName || "").toLowerCase() === "br"
    );
    if (!textOnly && !hasLineBreak && children.length === 0) {
      return null;
    }
    return (
      <p key={keyPath} className="mb-1.5 last:mb-0 leading-relaxed break-words">
        {children}
      </p>
    );
  }

  if (tag === "div") {
    return (
      <div key={keyPath} className="mb-1 last:mb-0 leading-relaxed break-words">
        {children}
      </div>
    );
  }

  if (tag === "span") {
    return <span key={keyPath}>{children}</span>;
  }

  if (tag === "strong" || tag === "b") {
    return (
      <strong key={keyPath} className="font-semibold">
        {children}
      </strong>
    );
  }

  if (tag === "em" || tag === "i") {
    return (
      <em key={keyPath} className="italic">
        {children}
      </em>
    );
  }

  if (tag === "u") {
    return (
      <u key={keyPath} className="underline underline-offset-2">
        {children}
      </u>
    );
  }

  if (tag === "s" || tag === "del") {
    return (
      <s key={keyPath} className="line-through">
        {children}
      </s>
    );
  }

  if (tag === "ul") {
    return (
      <ul key={keyPath} className="my-1.5 list-disc pl-5 space-y-0.5">
        {children}
      </ul>
    );
  }

  if (tag === "ol") {
    return (
      <ol key={keyPath} className="my-1.5 list-decimal pl-5 space-y-0.5">
        {children}
      </ol>
    );
  }

  if (tag === "li") {
    return (
      <li key={keyPath} className="leading-relaxed break-words">
        {children}
      </li>
    );
  }

  if (tag === "blockquote") {
    return (
      <blockquote
        key={keyPath}
        className={cn(
          "my-1.5 border-l-2 pl-3 italic opacity-90",
          isOutgoingBlue
            ? "border-white/40"
            : "border-zinc-300 dark:border-zinc-700"
        )}
      >
        {children}
      </blockquote>
    );
  }

  if (tag === "code") {
    return (
      <code
        key={keyPath}
        className={cn(
          "rounded px-1 py-0.5 font-mono text-[12px]",
          isOutgoingBlue
            ? "bg-white/15 text-white"
            : "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
        )}
      >
        {children}
      </code>
    );
  }

  if (tag === "pre") {
    return (
      <pre
        key={keyPath}
        className={cn(
          "my-1.5 overflow-x-auto rounded-lg p-2.5 font-mono text-[12px]",
          isOutgoingBlue
            ? "bg-blue-700/60 text-white"
            : "bg-zinc-100 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
        )}
      >
        {children}
      </pre>
    );
  }

  if (/^h[1-6]$/.test(tag)) {
    return (
      <p key={keyPath} className="mb-1 font-semibold leading-snug break-words">
        {children}
      </p>
    );
  }

  // Elementos desconhecidos fora da allowlist: preserva apenas texto/filhos permitidos sem a tag
  return <React.Fragment key={keyPath}>{children}</React.Fragment>;
}

function MessageText({ body, isOutgoingBlue }) {
  const isHtml = useMemo(() => containsInlineHtml(body), [body]);

  const renderedHtmlNodes = useMemo(() => {
    if (!isHtml || !body) return null;
    const doc = parseSanitizedHtmlDocument(body);
    if (!doc?.body) return null;
    const nodes = Array.from(doc.body.childNodes)
      .map((node, idx) =>
        convertDomNodeToReact(node, isOutgoingBlue, `html-${idx}`)
      )
      .filter((item) => item !== null && item !== undefined);
    return nodes.length > 0 ? nodes : null;
  }, [body, isHtml, isOutgoingBlue]);

  const plainTokens = useMemo(
    () => (isHtml ? [] : splitTextWithLinks(body)),
    [body, isHtml]
  );

  if (isHtml) {
    if (renderedHtmlNodes) {
      return (
        <div className="text-[13.5px] leading-relaxed break-words">
          {renderedHtmlNodes}
        </div>
      );
    }
    const fallbackText = stripInlineHtmlToText(body);
    if (!fallbackText) return null;
    return (
      <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
        {renderLinkifiedPlainText(fallbackText, isOutgoingBlue, "fallback")}
      </p>
    );
  }

  if (plainTokens.length === 0) return null;

  return (
    <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
      {plainTokens.map((token, idx) =>
        token.type === "link" ? (
          <a
            key={`${token.value}-${idx}`}
            href={token.value}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "underline underline-offset-2 break-all transition-opacity hover:opacity-80",
              isOutgoingBlue
                ? "text-blue-100"
                : "text-blue-600 dark:text-blue-400"
            )}
          >
            {token.value}
          </a>
        ) : (
          <React.Fragment key={idx}>{token.value}</React.Fragment>
        )
      )}
    </p>
  );
}

function MessageAttachmentItem({
  attachment,
  isOutgoingBlue,
  onPreviewImage,
}) {
  const kind = getAttachmentKind(attachment);
  const safeUrl = isSafeHttpUrl(attachment?.url) ? attachment.url : "";
  const label = attachment?.name || "Anexo";

  if (kind === "image" && safeUrl) {
    return (
      <div className="group/img relative overflow-hidden rounded-xl border border-black/10 dark:border-white/10 bg-black/5 dark:bg-black/30">
        <button
          type="button"
          onClick={() => onPreviewImage(attachment)}
          aria-label={`Ampliar imagem ${label}`}
          className="relative block max-w-[290px] sm:max-w-[340px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={safeUrl}
            alt={label}
            loading="lazy"
            className="max-h-72 w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
          />
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover/img:bg-black/30">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white opacity-0 transition-opacity group-hover/img:opacity-100">
              <ZoomIn className="h-4 w-4" />
            </span>
          </span>
        </button>
        <div
          className={cn(
            "flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]",
            isOutgoingBlue
              ? "bg-blue-700/60 text-blue-50"
              : "bg-zinc-100/90 text-zinc-700 dark:bg-zinc-950/70 dark:text-zinc-300"
          )}
        >
          <span className="truncate">{label}</span>
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir ${label} em nova aba`}
            className="shrink-0 opacity-80 hover:opacity-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  if (kind === "audio" && safeUrl) {
    return (
      <div
        className={cn(
          "rounded-xl border p-2.5 space-y-1.5 min-w-[230px] max-w-full",
          isOutgoingBlue
            ? "border-white/20 bg-blue-700/50 text-white"
            : "border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950/70 dark:text-zinc-200"
        )}
      >
        <audio
          controls
          preload="metadata"
          src={safeUrl}
          className="h-9 w-full max-w-[280px]"
        />
        <div className="flex items-center justify-between gap-2 text-[11px] opacity-85">
          <span className="truncate">{label}</span>
          <a
            href={safeUrl}
            download={label}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Baixar áudio ${label}`}
            className="shrink-0 hover:opacity-100"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  if (kind === "video" && safeUrl) {
    return (
      <div className="overflow-hidden rounded-xl border border-black/10 dark:border-white/10 bg-black max-w-[340px]">
        <video
          controls
          preload="metadata"
          src={safeUrl}
          className="max-h-64 w-full"
        />
        <div className="flex items-center justify-between gap-2 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-200">
          <span className="truncate">{label}</span>
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir vídeo ${label}`}
            className="shrink-0 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs max-w-[320px]",
        isOutgoingBlue
          ? "border-white/20 bg-blue-700/50 text-white"
          : "border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950/70 dark:text-zinc-200"
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
            isOutgoingBlue
              ? "bg-white/15 text-white"
              : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
          )}
        >
          <FileText className="h-4 w-4" />
        </span>
        <span className="truncate font-medium">{label}</span>
      </div>
      {safeUrl && (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir anexo ${label}`}
          className={cn(
            "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors",
            isOutgoingBlue
              ? "hover:bg-white/15 text-white"
              : "hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
          )}
        >
          <Download className="h-3.5 w-3.5" />
        </a>
      )}
    </div>
  );
}

function MessageStatusIcon({ status, readAt, errorMessage }) {
  if (status === "error") {
    return (
      <span
        title={errorMessage || "Falha ao entregar mensagem"}
        className="inline-flex items-center text-red-200"
      >
        <AlertCircle className="h-3.5 w-3.5" />
      </span>
    );
  }

  const isRead = status === "read" || Boolean(readAt);
  const isDelivered = status === "delivered" || status === "received";
  const title = readAt
    ? `Lida em ${formatFullDateTime(readAt)}`
    : status === "read"
      ? "Lida"
      : isDelivered
        ? "Entregue"
        : status === "sending"
          ? "Enviando..."
          : status === "sended" || status === "sent"
            ? "Enviada"
            : status
              ? `Status: ${status}`
              : "Enviada";

  if (isRead) {
    return (
      <span title={title} className="inline-flex items-center text-sky-200">
        <CheckCheck className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (isDelivered) {
    return (
      <span title={title} className="inline-flex items-center text-blue-200/90">
        <CheckCheck className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span title={title} className="inline-flex items-center text-blue-200/80">
      <Check className="h-3.5 w-3.5" />
    </span>
  );
}

function CloseChatConfirmDialog({ open, chat, closing, onCancel, onConfirm }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const formattedPhone = formatPhoneDisplay(chat?.contact?.number);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback para navegadores sem suporte nativo a <dialog closedby="any"> (ex.: Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype
    ) {
      return undefined;
    }

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e) => {
      if (pressedOutside && isOutside(e) && dialog.open && !closing) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [closing]);

  const handleNativeClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    onCancel?.();
  };

  return (
    <dialog
      ref={dialogRef}
      closedby={closing ? "none" : "any"}
      aria-labelledby={titleId}
      onClose={handleNativeClose}
      onCancel={(e) => {
        if (closing) e.preventDefault();
      }}
      className="m-auto w-[min(92vw,440px)] overflow-hidden rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-950 shadow-2xl open:flex open:flex-col backdrop:bg-black/70 backdrop:backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400">
            <PhoneOff className="h-5 w-5" />
          </span>
          <div className="space-y-1 min-w-0">
            <h1
              id={titleId}
              className="text-base font-bold text-zinc-950 dark:text-zinc-50"
            >
              Encerrar conversa?
            </h1>
            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              A conversa com{" "}
              <strong className="text-zinc-950 dark:text-zinc-100">
                {chat?.contact?.name || "este contato"}
              </strong>
              {formattedPhone ? ` (${formattedPhone})` : ""} será finalizada no
              Octadesk e movida para <strong>Encerradas</strong>.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <form method="dialog">
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={closing}
              autoFocus
              className="text-xs"
            >
              Cancelar
            </Button>
          </form>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={closing}
            onClick={onConfirm}
            className="text-xs"
          >
            {closing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <PhoneOff className="h-3.5 w-3.5" />
            )}
            Confirmar encerramento
          </Button>
        </div>
      </div>
    </dialog>
  );
}

export function ChatConversationPanel({
  chat,
  messages,
  loadingMessages,
  messagesError,
  sending,
  closingChat,
  onReloadMessages,
  onSendMessage,
  onCloseChat,
  onBackMobile,
  stats,
}) {
  const [bodyText, setBodyText] = useState("");
  const [messageType, setMessageType] = useState("public"); // "public" | "internal"
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [lightboxAttachment, setLightboxAttachment] = useState(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const [unseenCountBelow, setUnseenCountBelow] = useState(0);

  const formRef = useRef(null);
  const fileInputRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const prevChatIdRef = useRef("");
  const prevMsgCountRef = useRef(0);
  const dragDepthRef = useRef(0);

  const composerId = useId();

  const scrollToBottom = useCallback((behavior = "smooth") => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setShowScrollBottomBtn(false);
    setUnseenCountBelow(0);
  }, []);

  // Auto-scroll inteligente: rola ao trocar conversa ou ao chegar mensagem nova se o usuário estiver no final
  useEffect(() => {
    const currentChatId = chat?.id || "";
    const switchedChat = currentChatId !== prevChatIdRef.current;
    const prevCount = prevMsgCountRef.current;
    const nextCount = messages.length;

    prevChatIdRef.current = currentChatId;
    prevMsgCountRef.current = nextCount;

    if (!currentChatId) return;

    if (switchedChat) {
      requestAnimationFrame(() => scrollToBottom("auto"));
      return;
    }

    if (nextCount > prevCount) {
      if (isNearBottomRef.current) {
        requestAnimationFrame(() => scrollToBottom("smooth"));
      } else {
        setUnseenCountBelow((prev) => prev + (nextCount - prevCount));
        setShowScrollBottomBtn(true);
      }
    }
  }, [chat?.id, messages.length, scrollToBottom]);

  const handleScrollMessages = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowScrollBottomBtn(false);
      setUnseenCountBelow(0);
    } else if (distanceFromBottom > 260) {
      setShowScrollBottomBtn(true);
    }
  }, []);

  const addLocalFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const currentCount = pendingAttachments.length;
    const remainingSlots = MAX_ATTACHMENTS - currentCount;
    if (remainingSlots <= 0) {
      toast.error(`Limite de ${MAX_ATTACHMENTS} anexos por mensagem atingido.`);
      return;
    }

    const accepted = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      toast.info(
        `Apenas os primeiros ${remainingSlots} arquivo(s) foram adicionados (limite de ${MAX_ATTACHMENTS}).`
      );
    }

    const added = [];
    for (const file of accepted) {
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`"${file.name}" excede o limite de 10 MB.`);
        continue;
      }
      try {
        const encoded = await readFileAsBase64(file);
        added.push(encoded);
      } catch {
        toast.error(`Não foi possível ler o arquivo "${file.name}".`);
      }
    }

    if (added.length > 0) {
      setPendingAttachments((prev) => [...prev, ...added].slice(0, MAX_ATTACHMENTS));
    }
  }, [pendingAttachments.length]);

  const handleFileChange = async (e) => {
    await addLocalFiles(e.target.files);
    e.target.value = "";
  };

  const handlePaste = async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const files = items
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (files.length > 0) {
      e.preventDefault();
      await addLocalFiles(files);
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    if (e.dataTransfer?.types?.includes("Files")) {
      setIsDraggingFile(true);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    if (e.dataTransfer?.files?.length) {
      await addLocalFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveAttachment = (localId) => {
    setPendingAttachments((prev) =>
      prev.filter((item) => item.localId !== localId)
    );
  };

  const handleCopyPhone = async (phone) => {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      toast.success("Telefone copiado!");
    } catch {
      toast.error("Não foi possível copiar o telefone.");
    }
  };

  // IME-safe Enter-to-submit (prevents sending mid-IME composition including Safari keyCode 229)
  const handleTextareaKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (
        event.nativeEvent?.isComposing ||
        event.isComposing ||
        event.keyCode === 229
      ) {
        return;
      }
      formRef.current?.requestSubmit();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!chat || sending) return;

    const trimmedBody = bodyText.trim();
    if (!trimmedBody && pendingAttachments.length === 0) {
      return;
    }

    const attachmentsPayload = pendingAttachments.map((att) => ({
      name: att.name,
      base64: att.base64,
      mimeType: att.mimeType || "application/octet-stream",
    }));

    const ok = await onSendMessage({
      chatId: chat.id,
      type: messageType,
      body: trimmedBody,
      attachments: attachmentsPayload,
      channel: "web",
    });

    if (ok) {
      setBodyText("");
      setPendingAttachments([]);
      requestAnimationFrame(() => scrollToBottom("smooth"));
    }
  };

  const handleSendRecordedAudio = async ({ name, base64, mimeType }) => {
    if (!chat || sending) return false;
    const ok = await onSendMessage({
      chatId: chat.id,
      type: messageType,
      body: bodyText.trim(),
      attachments: [{ name, base64, mimeType }],
      channel: "web",
    });

    if (ok) {
      setIsRecordingAudio(false);
      setBodyText("");
      requestAnimationFrame(() => scrollToBottom("smooth"));
    }
    return ok;
  };

  // Agrupa mensagens com separadores de data
  const timelineEntries = useMemo(() => {
    const result = [];
    let lastDateKey = "";

    for (const msg of messages) {
      const dateKey = getDateKey(msg.time);
      if (dateKey && dateKey !== lastDateKey) {
        lastDateKey = dateKey;
        result.push({
          kind: "divider",
          key: `divider-${dateKey}`,
          label: formatDateDivider(msg.time),
        });
      }
      result.push({
        kind: "message",
        key: msg.id,
        message: msg,
      });
    }

    return result;
  }, [messages]);

  if (!chat) {
    return (
      <section className="flex h-full flex-col items-center justify-center bg-white px-6 text-center dark:bg-black">
        <div className="max-w-md space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <MessageSquare className="h-8 w-8" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Espelhamento Octadesk
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Selecione uma conversa na lista à esquerda para acompanhar o
              histórico em tempo real e responder diretamente pelo plantão.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2">
            <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-3">
              <p className="text-xl font-bold tabular-nums text-blue-700 dark:text-blue-300">
                {stats.active}
              </p>
              <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">
                Ativas
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
              <p className="text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300">
                {stats.unassigned}
              </p>
              <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                Nova mensagem
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 dark:border-zinc-800 dark:bg-zinc-950">
              <p className="text-xl font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                {stats.closed}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Encerradas
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const hasAgent = Boolean(chat.agent?.nome);
  const statusMeta = getStatusMeta(chat.status);
  const isClosed = statusMeta.category === "closed";
  const formattedPhone = formatPhoneDisplay(chat.contact?.number);
  const isInternalMode = messageType === "internal";
  const canSubmit =
    !sending && (bodyText.trim().length > 0 || pendingAttachments.length > 0);

  const handleConfirmClose = async () => {
    if (!chat || closingChat || !onCloseChat) return;
    const ok = await onCloseChat(chat.id);
    if (ok) {
      setConfirmCloseOpen(false);
    }
  };

  return (
    <section
      aria-label={`Conversa com ${chat.contact?.name || "contato"}`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex h-full min-h-0 flex-col bg-zinc-50/40 dark:bg-black"
    >
      {/* Cabeçalho da conversa selecionada */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800/90 dark:bg-zinc-950">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBackMobile}
            aria-label="Voltar para lista de conversas"
            className="h-8 w-8 md:hidden shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/10 text-xs font-bold text-blue-700 dark:text-blue-300">
            {getInitials(chat.contact?.name)}
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-zinc-950 dark:text-zinc-50">
              {chat.contact?.name || "Contato sem nome"}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                <Phone className="h-3 w-3 text-blue-500" />
                {formattedPhone || "Sem telefone"}
              </span>
              {chat.contact?.number && (
                <button
                  type="button"
                  onClick={() => handleCopyPhone(chat.contact.number)}
                  title="Copiar telefone"
                  aria-label="Copiar telefone"
                  className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasAgent ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Headset className="h-3 w-3" />
              {chat.agent.nome}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-300">
              <Sparkles className="h-3 w-3" />
              Nova mensagem
            </span>
          )}

          <span
            title={
              statusMeta.raw && statusMeta.raw !== statusMeta.label
                ? `Status: ${statusMeta.raw}`
                : undefined
            }
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
              statusMeta.badgeClass
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dotClass)} />
            {statusMeta.label}
          </span>

          <span className="hidden sm:inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            {chat.channel || "whatsapp"}
          </span>

          {!isClosed && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={closingChat}
              onClick={() => setConfirmCloseOpen(true)}
              title="Encerrar conversa no Octadesk"
              className="h-8 border-red-500/35 bg-red-500/10 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-600 hover:text-white dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-600 dark:hover:text-white"
            >
              {closingChat ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PhoneOff className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Encerrar</span>
            </Button>
          )}
        </div>
      </header>

      {/* Linha do tempo de mensagens */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={messagesContainerRef}
          onScroll={handleScrollMessages}
          className="h-full overflow-y-auto px-4 py-5 sm:px-6 space-y-3"
        >
          {loadingMessages && messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
              <span className="text-xs">Carregando mensagens da conversa...</span>
            </div>
          ) : messagesError && messages.length === 0 ? (
            <div className="mx-auto my-12 max-w-sm rounded-2xl border border-red-500/30 bg-red-500/5 p-5 text-center space-y-3">
              <AlertCircle className="mx-auto h-7 w-7 text-red-500" />
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Erro ao carregar mensagens
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {messagesError}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onReloadMessages}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tentar novamente
              </Button>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-zinc-500 dark:text-zinc-400">
              <MessageSquare className="h-8 w-8 text-blue-500/60" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Nenhuma mensagem nesta conversa ainda
              </p>
              <p className="text-xs">
                Envie uma mensagem ou registre uma anotação interna abaixo.
              </p>
            </div>
          ) : (
            timelineEntries.map((entry) => {
              if (entry.kind === "divider") {
                return (
                  <div
                    key={entry.key}
                    className="flex items-center justify-center py-2"
                  >
                    <span className="rounded-full border border-zinc-200/90 bg-white/90 px-3 py-0.5 text-[11px] font-medium text-zinc-500 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-400">
                      {entry.label}
                    </span>
                  </div>
                );
              }

              const msg = entry.message;
              const isContact = msg.sentBy?.type === "contact";
              const isSystem = msg.sentBy?.type === "system";
              const isInternal = msg.type === "internal";
              const isOutgoingBlue = !isContact && !isSystem && !isInternal;
              const hasAttachments =
                Array.isArray(msg.attachments) && msg.attachments.length > 0;
              const visibleBody =
                typeof msg.body === "string"
                  ? msg.body.replace(/[\u200B-\u200D\uFEFF]/g, "").trim()
                  : "";
              const hasBody = Boolean(visibleBody);

              if (isSystem) {
                return (
                  <div
                    key={entry.key}
                    className="flex justify-center py-1"
                  >
                    <div className="max-w-lg rounded-lg border border-zinc-200 bg-zinc-100/90 px-3 py-1.5 text-center text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                      <MessageText body={msg.body} isOutgoingBlue={false} />
                    </div>
                  </div>
                );
              }

              return (
                <motion.div
                  key={entry.key}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className={cn(
                    "flex w-full",
                    isContact ? "justify-start" : "justify-end"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[85%] sm:max-w-[74%] rounded-2xl px-3.5 py-2.5 shadow-2xs space-y-2",
                      isInternal
                        ? "rounded-tr-sm border border-amber-400/50 bg-amber-50 text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/45 dark:text-amber-100"
                        : isContact
                          ? "rounded-tl-sm border border-zinc-200/90 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-100"
                          : "rounded-tr-sm bg-blue-600 text-white dark:bg-blue-600/95"
                    )}
                  >
                    {/* Remetente + badge de nota interna */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-[11px] font-semibold",
                          isInternal
                            ? "text-amber-800 dark:text-amber-300"
                            : isContact
                              ? "text-blue-600 dark:text-blue-400"
                              : "text-blue-100"
                        )}
                      >
                        {msg.sentBy?.name || (isContact ? "Contato" : "Agente")}
                      </span>

                      {isInternal && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                          <Lock className="h-2.5 w-2.5" />
                          Anotação interna
                        </span>
                      )}
                    </div>

                    {/* Anexos */}
                    {hasAttachments && (
                      <div className="space-y-2">
                        {msg.attachments.map((att) => (
                          <MessageAttachmentItem
                            key={att.id}
                            attachment={att}
                            isOutgoingBlue={isOutgoingBlue}
                            onPreviewImage={setLightboxAttachment}
                          />
                        ))}
                      </div>
                    )}

                    {/* Texto da mensagem */}
                    {hasBody && (
                      <MessageText
                        body={msg.body}
                        isOutgoingBlue={isOutgoingBlue}
                      />
                    )}

                    {!hasBody && !hasAttachments && (
                      <p className="text-xs italic opacity-70">
                        Mensagem sem conteúdo de texto
                      </p>
                    )}

                    {/* Horário e recibo de leitura */}
                    <div
                      className={cn(
                        "flex items-center justify-end gap-1.5 text-[10px] tabular-nums",
                        isInternal
                          ? "text-amber-700/80 dark:text-amber-300/80"
                          : isContact
                            ? "text-zinc-400 dark:text-zinc-500"
                            : "text-blue-100/90"
                      )}
                    >
                      <span title={formatFullDateTime(msg.time)}>
                        {formatMessageTime(msg.time)}
                      </span>
                      {!isContact && !isInternal && (
                        <MessageStatusIcon
                          status={msg.status}
                          readAt={msg.readAt}
                          errorMessage={msg.errorMessage}
                        />
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>

        {/* Botão flutuante para rolar ao final / novas mensagens */}
        <AnimatePresence>
          {showScrollBottomBtn && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="absolute bottom-4 right-5 z-10"
            >
              <Button
                type="button"
                size="sm"
                onClick={() => scrollToBottom("smooth")}
                className="rounded-full bg-blue-600 text-white shadow-lg hover:bg-blue-700"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                {unseenCountBelow > 0
                  ? `${unseenCountBelow} nova${unseenCountBelow > 1 ? "s" : ""}`
                  : "Ir ao final"}
              </Button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Overlay de Drag & Drop de arquivos */}
        <AnimatePresence>
          {isDraggingFile && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-500/10 backdrop-blur-xs"
            >
              <Upload className="h-8 w-8 text-blue-600 dark:text-blue-400" />
              <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">
                Solte o arquivo para anexar à mensagem
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Compositor de mensagens */}
      <div
        className={cn(
          "border-t px-3 py-3 sm:px-4 transition-colors",
          isInternalMode
            ? "border-amber-500/40 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-950/20"
            : "border-zinc-200 bg-white dark:border-zinc-800/90 dark:bg-zinc-950"
        )}
      >
        {/* Barra superior do compositor: Tipo (Mensagem vs Anotação interna) */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label="Tipo de envio"
            className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!isInternalMode}
              onClick={() => setMessageType("public")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                !isInternalMode
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
            >
              <MessageSquare className="h-3 w-3" />
              Mensagem
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isInternalMode}
              onClick={() => setMessageType("internal")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                isInternalMode
                  ? "bg-amber-500 text-zinc-950 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
            >
              <Lock className="h-3 w-3" />
              Anotação interna
            </button>
          </div>

          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {isInternalMode
              ? "Visível apenas para agentes internos"
              : "Enter envia • Shift+Enter quebra linha"}
          </span>
        </div>

        {/* Preview dos anexos pendentes */}
        {pendingAttachments.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-2">
            {pendingAttachments.map((att) => {
              const isAudioPending =
                Boolean(att.previewUrl) &&
                String(att.mimeType || "").startsWith("audio/");
              const isImagePending =
                Boolean(att.previewUrl) &&
                String(att.mimeType || "").startsWith("image/");

              return (
                <div
                  key={att.localId}
                  className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {isImagePending ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="h-8 w-8 rounded-md object-cover shrink-0"
                    />
                  ) : isAudioPending ? (
                    <audio
                      controls
                      src={att.previewUrl}
                      className="h-8 w-44 shrink-0"
                    />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400">
                      <ImageIcon className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0 max-w-[160px]">
                    <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                      {att.name}
                    </p>
                    {att.size > 0 && (
                      <p className="text-[10px] text-zinc-500">
                        {formatFileSize(att.size)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(att.localId)}
                    aria-label={`Remover anexo ${att.name}`}
                    className="rounded-md p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Formulário de envio ou gravador de áudio */}
        {isRecordingAudio ? (
          <AudioRecorderBar
            isInternalMode={isInternalMode}
            sending={sending}
            onCancel={() => setIsRecordingAudio(false)}
            onSendAudio={handleSendRecordedAudio}
          />
        ) : (
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            className="flex items-end gap-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileChange}
              className="hidden"
              aria-hidden="true"
            />

            <div className="flex items-center gap-1 shrink-0 pb-0.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={sending || pendingAttachments.length >= MAX_ATTACHMENTS}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Anexar arquivo"
                title="Anexar arquivo (ou arraste / cole uma imagem)"
                className="h-9 w-9"
              >
                <Paperclip className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </Button>
            </div>

            <div className="flex-1 min-w-0">
              <label htmlFor={composerId} className="sr-only">
                {isInternalMode
                  ? "Escreva uma anotação interna"
                  : "Escreva uma mensagem para o contato"}
              </label>
              <textarea
                id={composerId}
                rows={1}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                onPaste={handlePaste}
                disabled={sending}
                placeholder={
                  isInternalMode
                    ? "Digite uma anotação interna para a equipe..."
                    : "Digite sua mensagem..."
                }
                style={{ fieldSizing: "content" }}
                className={cn(
                  "block w-full h-auto min-h-[38px] max-h-36 resize-none rounded-xl border px-3.5 py-2 text-sm leading-snug shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50",
                  isInternalMode
                    ? "border-amber-400/60 bg-white text-zinc-950 placeholder:text-amber-700/60 focus-visible:ring-amber-500 dark:border-amber-500/40 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-amber-300/50"
                    : "border-zinc-200 bg-zinc-50/70 text-zinc-950 placeholder:text-zinc-400 focus-visible:ring-blue-500 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-50 dark:placeholder:text-zinc-500"
                )}
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={sending}
              onClick={() => setIsRecordingAudio(true)}
              aria-label="Gravar mensagem de áudio"
              title="Gravar áudio pelo microfone"
              className="h-9.5 w-9.5 shrink-0 border-zinc-200 hover:border-blue-500/40 hover:bg-blue-500/10 dark:border-zinc-800 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/15"
            >
              <Mic className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </Button>

            <Button
              type="submit"
              disabled={!canSubmit}
              className={cn(
                "h-9.5 shrink-0 px-4 text-xs font-semibold",
                isInternalMode
                  ? "bg-amber-500 text-zinc-950 hover:bg-amber-600 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400"
                  : "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
              )}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {isInternalMode ? "Salvar anotação" : "Enviar"}
              </span>
            </Button>
          </form>
        )}
      </div>

      {/* Modal Lightbox nativo para imagens */}
      <AttachmentLightbox
        attachment={lightboxAttachment}
        onClose={() => setLightboxAttachment(null)}
      />

      {/* Modal nativo de confirmação para encerrar conversa */}
      <CloseChatConfirmDialog
        open={confirmCloseOpen}
        chat={chat}
        closing={closingChat}
        onCancel={() => {
          if (!closingChat) setConfirmCloseOpen(false);
        }}
        onConfirm={handleConfirmClose}
      />
    </section>
  );
}
