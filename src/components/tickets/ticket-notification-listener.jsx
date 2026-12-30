"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  CLOUD_RUN_SSE_CLIENT_ROLLOVER_MS,
  playTicketNotificationSound,
  showBrowserTicketNotification,
  subscribeNotificacoesUpdated,
} from "@/lib/ticket-notifications";

const API_STREAM = "/api/tickets/interno/tratativas/notificacoes/stream";

/**
 * Listener global montado no layout do AESIR-2.0.
 * Notifica o analista quando um cliente responde em tickets que ele está tratando,
 * apenas quando `notificacoes.tickets === true`.
 */
export function TicketNotificationListener({
  initialEnabled = false,
  userUid = "",
  canAccessTickets = false,
}) {
  const { apiFetch } = useApiAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [enabled, setEnabled] = useState(Boolean(initialEnabled));
  const pathnameRef = useRef(pathname);
  const seenMsgIdsRef = useRef(new Set());

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    return subscribeNotificacoesUpdated((notificacoes) => {
      if (typeof notificacoes?.tickets === "boolean") {
        setEnabled(notificacoes.tickets);
      }
    });
  }, []);

  useEffect(() => {
    if (!canAccessTickets || !enabled || !userUid) {
      return undefined;
    }

    let isCancelled = false;
    let activeAbort = null;
    let reconnectTimer = null;
    let rolloverTimer = null;

    const connectStream = async () => {
      if (isCancelled) return;

      if (activeAbort) activeAbort.abort();
      if (rolloverTimer) clearTimeout(rolloverTimer);
      activeAbort = new AbortController();

      let shouldFastReconnect = false;

      // Guarda client-side para renovar a conexão antes do limite de 60 min do Cloud Run
      rolloverTimer = setTimeout(() => {
        shouldFastReconnect = true;
        activeAbort?.abort();
      }, CLOUD_RUN_SSE_CLIENT_ROLLOVER_MS);

      try {
        const response = await apiFetch(API_STREAM, {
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

            if (eventType === "reconnect") {
              shouldFastReconnect = true;
              try {
                await reader.cancel();
              } catch {
                // ignora
              }
              break;
            }

            if (eventType === "ticket_message" && dataStr) {
              let parsed;
              try {
                parsed = JSON.parse(dataStr);
              } catch {
                continue;
              }

              const ticketId = parsed?.ticketId;
              const msg = parsed?.mensagem;
              if (!ticketId || !msg?.id) continue;

              const dedupeKey = `ticket-msg:${ticketId}:${msg.id}`;
              if (seenMsgIdsRef.current.has(dedupeKey)) continue;
              seenMsgIdsRef.current.add(dedupeKey);
              if (seenMsgIdsRef.current.size > 500) {
                const firstKey = seenMsgIdsRef.current.values().next().value;
                seenMsgIdsRef.current.delete(firstKey);
              }

              const ticketRoute = `/tickets/interno/tratativas/${ticketId}`;
              const isViewingThisTicketFocused =
                pathnameRef.current === ticketRoute &&
                typeof document !== "undefined" &&
                document.visibilityState === "visible" &&
                document.hasFocus();

              // Se o analista já está olhando diretamente esse ticket, a própria página exibe a mensagem/alerta
              if (isViewingThisTicketFocused) continue;

              const title = `Ticket #${parsed.protocolo || ticketId} • ${
                msg.autorNome || "Cliente"
              }`;
              const preview = msg.texto || "Nova mensagem recebida.";

              playTicketNotificationSound();

              showBrowserTicketNotification({
                title,
                body: `${parsed.clienteNome ? `${parsed.clienteNome}: ` : ""}${preview}`,
                tag: `aesir-ticket-${ticketId}`,
                dedupeKey,
                onClick: () => {
                  router.push(ticketRoute);
                },
              });

              toast.info(title, {
                description: `${parsed.clienteNome ? `${parsed.clienteNome}: ` : ""}${preview}`,
                action: {
                  label: "Abrir",
                  onClick: () => router.push(ticketRoute),
                },
              });
            }
          }

          if (shouldFastReconnect) break;
        }

        if (rolloverTimer) {
          clearTimeout(rolloverTimer);
          rolloverTimer = null;
        }

        if (!isCancelled) {
          reconnectTimer = setTimeout(
            connectStream,
            shouldFastReconnect ? 300 : 3000
          );
        }
      } catch (err) {
        if (rolloverTimer) {
          clearTimeout(rolloverTimer);
          rolloverTimer = null;
        }
        if (isCancelled) return;
        if (err?.name === "AbortError") {
          if (shouldFastReconnect) {
            reconnectTimer = setTimeout(connectStream, 300);
          }
          return;
        }
        reconnectTimer = setTimeout(connectStream, 8000);
      }
    };

    reconnectTimer = setTimeout(connectStream, 1200);

    return () => {
      isCancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (rolloverTimer) clearTimeout(rolloverTimer);
      if (activeAbort) activeAbort.abort();
    };
  }, [apiFetch, canAccessTickets, enabled, userUid, router]);

  return null;
}
