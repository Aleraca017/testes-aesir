"use client";

import { getStatusMeta } from "@/components/inteligencia/telecom/octadesk/octadesk-utils";

const DEDUPE_TTL_MS = 12000;
const NOTIFICATION_ICON = "/logos/AESIR.png";
const recentNotificationKeys = new Map();

let sharedAudioCtx = null;

export function isBrowserNotificationSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getBrowserNotificationPermission() {
  if (!isBrowserNotificationSupported()) return "unsupported";
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission() {
  if (!isBrowserNotificationSupported()) return "unsupported";
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission || "default";
  }
}

export function shouldDispatchNotification(dedupeKey) {
  if (!dedupeKey) return true;
  const now = Date.now();
  for (const [key, expiresAt] of recentNotificationKeys.entries()) {
    if (expiresAt <= now) {
      recentNotificationKeys.delete(key);
    }
  }
  const existing = recentNotificationKeys.get(dedupeKey);
  if (existing && existing > now) {
    return false;
  }
  recentNotificationKeys.set(dedupeKey, now + DEDUPE_TTL_MS);
  return true;
}

export function playOctadeskNotificationSound() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    if (sharedAudioCtx.state !== "running") return;

    const now = sharedAudioCtx.currentTime;
    const tones = [
      { freq: 659.25, start: now, duration: 0.11 }, // E5
      { freq: 880.0, start: now + 0.1, duration: 0.16 }, // A5
    ];

    for (const tone of tones) {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(tone.freq, tone.start);

      gain.gain.setValueAtTime(0.0001, tone.start);
      gain.gain.exponentialRampToValueAtTime(0.08, tone.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        tone.start + tone.duration
      );

      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(tone.start);
      osc.stop(tone.start + tone.duration + 0.02);
    }
  } catch {
    // Ignora silenciosamente se o navegador bloquear áudio automático
  }
}

export function showWindowsOctadeskNotification({
  title,
  body,
  tag,
  dedupeKey,
  onClick,
}) {
  if (getBrowserNotificationPermission() !== "granted") return null;
  if (dedupeKey && !shouldDispatchNotification(dedupeKey)) return null;

  try {
    const notification = new window.Notification(
      title || "Nova mensagem no Octadesk",
      {
        body: body || "Você recebeu uma nova mensagem no atendimento.",
        icon: NOTIFICATION_ICON,
        badge: NOTIFICATION_ICON,
        tag: tag || "aesir-octadesk",
        renotify: true,
      }
    );

    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignora
      }
      onClick?.();
      notification.close();
    };

    return notification;
  } catch {
    return null;
  }
}

/**
 * Compara o snapshot anterior de conversas com o novo snapshot e retorna
 * apenas conversas novas ou mensagens recebidas de contatos (ignorando mensagens do próprio agente e conversas encerradas).
 */
export function detectIncomingOctadeskChats(prevMap, nextChats) {
  if (!prevMap || prevMap.size === 0 || !Array.isArray(nextChats)) {
    return [];
  }

  const incoming = [];

  for (const chat of nextChats) {
    if (!chat?.id) continue;
    const isClosed = getStatusMeta(chat.status).category === "closed";
    if (isClosed) continue;

    const previous = prevMap.get(chat.id);
    const contactName = chat.contact?.name || "Novo contato";
    const preview =
      chat.lastMessagePreview ||
      (!chat.agent?.nome
        ? "Nova conversa aguardando atendimento."
        : "Nova mensagem recebida.");

    if (!previous) {
      incoming.push({
        chat,
        reason: "new_chat",
        contactName,
        preview,
        dedupeKey: `chat:${chat.id}:${chat.lastMessageId || chat.updatedAt || "new"}`,
      });
      continue;
    }

    const senderType = String(chat.lastMessageSenderType || "").toLowerCase();
    const isFromAgent = senderType === "agent" || senderType === "user";
    if (isFromAgent) continue;

    const messageIdChanged =
      Boolean(chat.lastMessageId) &&
      chat.lastMessageId !== previous.lastMessageId;
    const unreadIncreased =
      Number(chat.unreadCount || 0) > Number(previous.unreadCount || 0);
    const previewChanged =
      Boolean(chat.lastMessagePreview) &&
      chat.lastMessagePreview !== previous.lastMessagePreview;
    const updatedMovedForward = (() => {
      if (!chat.updatedAt || chat.updatedAt === previous.updatedAt) {
        return false;
      }
      const nextMs = Date.parse(chat.updatedAt);
      const prevMs = previous.updatedAt ? Date.parse(previous.updatedAt) : 0;
      if (Number.isFinite(nextMs) && Number.isFinite(prevMs)) {
        return nextMs > prevMs;
      }
      return true;
    })();

    if (
      messageIdChanged ||
      unreadIncreased ||
      previewChanged ||
      updatedMovedForward
    ) {
      incoming.push({
        chat,
        reason: "new_message",
        contactName,
        preview,
        dedupeKey: `chat:${chat.id}:${chat.lastMessageId || chat.updatedAt || chat.lastMessagePreview || chat.unreadCount}`,
      });
    }
  }

  return incoming;
}
