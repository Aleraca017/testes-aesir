"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  detectIncomingOctadeskChats,
  playOctadeskNotificationSound,
  showWindowsOctadeskNotification,
} from "@/lib/octadesk-notifications";

const OCTADESK_ROUTE = "/inteligencia/telecom/plantao/octadesk";
const API_CHATS = "/api/inteligencia/telecom/plantao/octadesk/chats";
const API_STREAM = "/api/inteligencia/telecom/plantao/octadesk/stream";
const BACKGROUND_INTERVAL_MS = 8000;

/**
 * Listener global montado no layout do sistema apenas para usuários com
 * `notificacoes.octadesk = true`. Monitora novas mensagens quando o usuário
 * está em outras páginas do AESIR (ou com a aba minimizada no Windows) sem
 * duplicar a conexão SSE da página do Octadesk.
 */
export function OctadeskNotificationListener({ enabled = false }) {
  const { apiFetch } = useApiAuth();
  const pathname = usePathname();
  const router = useRouter();

  const chatsMapRef = useRef(new Map());
  const fingerprintRef = useRef("");
  const initializedRef = useRef(false);

  const isOnOctadeskPage = Boolean(
    pathname && pathname.startsWith(OCTADESK_ROUTE)
  );

  useEffect(() => {
    if (!enabled || isOnOctadeskPage) {
      initializedRef.current = false;
      chatsMapRef.current = new Map();
      fingerprintRef.current = "";
      return undefined;
    }

    let isCancelled = false;
    let activeAbort = null;
    let reconnectTimer = null;

    const handleIncomingChats = (nextChats, isLiveUpdate) => {
      if (!Array.isArray(nextChats)) return;

      if (isLiveUpdate && initializedRef.current) {
        const events = detectIncomingOctadeskChats(
          chatsMapRef.current,
          nextChats
        );

        if (events.length > 0) {
          playOctadeskNotificationSound();

          const primary = events[0];
          const extraCount = events.length - 1;
          const title =
            extraCount > 0
              ? `Octadesk: ${primary.contactName} (+${extraCount})`
              : `Octadesk • ${primary.contactName}`;
          const targetUrl = `${OCTADESK_ROUTE}?chatId=${encodeURIComponent(
            primary.chat.id
          )}`;

          showWindowsOctadeskNotification({
            title,
            body: primary.preview,
            tag: `octadesk-chat-${primary.chat.id}`,
            dedupeKey: primary.dedupeKey,
            onClick: () => {
              router.push(targetUrl);
            },
          });

          toast.info(title, {
            description: primary.preview,
            action: {
              label: "Abrir",
              onClick: () => router.push(targetUrl),
            },
          });
        }
      }

      const nextMap = new Map();
      for (const chat of nextChats) {
        if (chat?.id) nextMap.set(chat.id, chat);
      }
      chatsMapRef.current = nextMap;
      initializedRef.current = true;
    };

    const connectStream = async () => {
      if (isCancelled) return;

      if (activeAbort) activeAbort.abort();
      activeAbort = new AbortController();

      try {
        // Carrega baseline inicial antes de começar a disparar notificações
        if (!initializedRef.current) {
          const initRes = await apiFetch(API_CHATS, {
            method: "GET",
            cache: "no-store",
            signal: activeAbort.signal,
          });
          if (initRes.ok) {
            const initData = await initRes.json().catch(() => ({}));
            if (isCancelled) return;
            if (initData?.fingerprint) {
              fingerprintRef.current = initData.fingerprint;
            }
            if (Array.isArray(initData?.chats)) {
              handleIncomingChats(initData.chats, false);
            }
          }
        }

        if (isCancelled) return;

        const params = new URLSearchParams({
          intervalMs: String(BACKGROUND_INTERVAL_MS),
        });
        if (fingerprintRef.current) {
          params.set("chatsFingerprint", fingerprintRef.current);
        }

        const response = await apiFetch(`${API_STREAM}?${params.toString()}`, {
          method: "GET",
          headers: { Accept: "text/event-stream" },
          cache: "no-store",
          signal: activeAbort.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`HTTP ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (!isCancelled) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder
            .decode(value, { stream: true })
            .replace(/\r\n/g, "\n");
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() || "";

          for (const block of blocks) {
            if (!block.trim() || block.startsWith(":")) continue;

            const lines = block.split("\n");
            let eventType = "message";
            let dataStr = "";

            for (const line of lines) {
              if (line.startsWith("event:")) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataStr += line.slice(5).trim();
              }
            }

            if (!dataStr) continue;
            let parsed;
            try {
              parsed = JSON.parse(dataStr);
            } catch {
              continue;
            }

            if (eventType === "chats") {
              if (parsed.fingerprint) {
                fingerprintRef.current = parsed.fingerprint;
              }
              if (Array.isArray(parsed.chats)) {
                handleIncomingChats(parsed.chats, true);
              }
            } else if (eventType === "reconnect") {
              try {
                await reader.cancel();
              } catch {
                // ignora
              }
              break;
            }
          }
        }

        if (!isCancelled) {
          reconnectTimer = setTimeout(connectStream, 2000);
        }
      } catch (err) {
        if (isCancelled || err?.name === "AbortError") return;
        reconnectTimer = setTimeout(connectStream, 10000);
      }
    };

    // Aguarda um pequeno atraso inicial para priorizar o carregamento da página atual
    reconnectTimer = setTimeout(connectStream, 1500);

    return () => {
      isCancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (activeAbort) activeAbort.abort();
    };
  }, [apiFetch, enabled, isOnOctadeskPage, router]);

  return null;
}
