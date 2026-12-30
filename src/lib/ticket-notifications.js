"use client";

export const TICKET_NOTIFICACOES_EVENT = "aesir:notificacoes-updated";
export const CLOUD_RUN_SSE_CLIENT_ROLLOVER_MS = 56 * 60 * 1000; // 56 min (servidor renova aos 55 min)

const DEDUPE_TTL_MS = 12000;
const NOTIFICATION_ICON = "/logos/AESIR.png";
const recentNotificationKeys = new Map();

let sharedAudioCtx = null;

export function emitNotificacoesUpdated(notificacoes) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent(TICKET_NOTIFICACOES_EVENT, {
        detail: { notificacoes: notificacoes || {} },
      })
    );
  } catch {
    // ignora
  }
}

export function subscribeNotificacoesUpdated(callback) {
  if (typeof window === "undefined" || typeof callback !== "function") {
    return () => {};
  }
  const handler = (event) => {
    callback(event?.detail?.notificacoes || {});
  };
  window.addEventListener(TICKET_NOTIFICACOES_EVENT, handler);
  return () => window.removeEventListener(TICKET_NOTIFICACOES_EVENT, handler);
}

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

export function shouldDispatchTicketNotification(dedupeKey) {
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

export function playTicketNotificationSound() {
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
      { freq: 587.33, start: now, duration: 0.1 }, // D5
      { freq: 880.0, start: now + 0.09, duration: 0.16 }, // A5
    ];

    for (const tone of tones) {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(tone.freq, tone.start);

      gain.gain.setValueAtTime(0.0001, tone.start);
      gain.gain.exponentialRampToValueAtTime(0.075, tone.start + 0.015);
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

export function showBrowserTicketNotification({
  title,
  body,
  tag,
  dedupeKey,
  onClick,
}) {
  if (getBrowserNotificationPermission() !== "granted") return null;
  if (dedupeKey && !shouldDispatchTicketNotification(dedupeKey)) return null;

  try {
    const notification = new window.Notification(
      title || "Nova mensagem no ticket",
      {
        body: body || "Você recebeu uma nova mensagem em um ticket.",
        icon: NOTIFICATION_ICON,
        badge: NOTIFICATION_ICON,
        tag: tag || "aesir-tickets",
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

export function buildTicketMessagePreview(msg) {
  if (!msg || typeof msg !== "object") return "Nova mensagem recebida.";
  const texto = typeof msg.texto === "string" ? msg.texto.trim() : "";
  if (texto) {
    return texto.length > 140 ? `${texto.slice(0, 137)}...` : texto;
  }
  if (Array.isArray(msg.imagens) && msg.imagens.length > 0) {
    return msg.imagens.length > 1
      ? `[${msg.imagens.length} imagens]`
      : "[Imagem]";
  }
  if (Array.isArray(msg.videos) && msg.videos.length > 0) {
    return "[Vídeo]";
  }
  if (msg.audio && msg.audio.url) {
    return "[Áudio]";
  }
  if (Array.isArray(msg.arquivos) && msg.arquivos.length > 0) {
    return msg.arquivos.length > 1
      ? `[${msg.arquivos.length} arquivos]`
      : "[Arquivo]";
  }
  return "Nova mensagem recebida.";
}
