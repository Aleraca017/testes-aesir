import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import {
  fetchOctadeskChats,
  fetchOctadeskMessages,
  isValidOctadeskChatId,
} from "@/lib/octadesk-server";

const ROTA_OCTADESK = "inteligencia-telecom-plantao-octadesk";

async function resolveAgentEmail(access) {
  const fromAccess =
    typeof access?.email === "string" ? access.email.trim() : "";
  if (fromAccess) return fromAccess;
  const session = await getSession().catch(() => null);
  return typeof session?.email === "string" ? session.email.trim() : "";
}
const MIN_INTERVAL_MS = 3000;
const MAX_INTERVAL_MS = 30000;
const DEFAULT_INTERVAL_MS = 3000;
const HEARTBEAT_INTERVAL_MS = 15000;
// Encerra o stream antes do timeout padrão do Cloud Run (300s) para reconexão limpa
const MAX_STREAM_LIFETIME_MS = 240000;

// GET /api/inteligencia/telecom/plantao/octadesk/stream
export async function GET(request) {
  const auth = await authorize({ rota: ROTA_OCTADESK, request });
  if (!auth.ok) return auth.response;

  const agentEmail = await resolveAgentEmail(auth.access);

  const { searchParams } = new URL(request.url);
  const rawChatId = (searchParams.get("chatId") || "").trim();
  const activeChatId = isValidOctadeskChatId(rawChatId) ? rawChatId : "";

  const parsedInterval = Number.parseInt(
    searchParams.get("intervalMs") || String(DEFAULT_INTERVAL_MS),
    10
  );
  const pollIntervalMs = Number.isFinite(parsedInterval)
    ? Math.max(MIN_INTERVAL_MS, Math.min(MAX_INTERVAL_MS, parsedInterval))
    : DEFAULT_INTERVAL_MS;

  let lastChatsFingerprint = (
    searchParams.get("chatsFingerprint") || ""
  ).trim();
  let lastMessagesFingerprint = (
    searchParams.get("messagesFingerprint") || ""
  ).trim();

  const encoder = new TextEncoder();
  let pollTimer = null;
  let heartbeatTimer = null;
  let lifetimeTimer = null;
  let isClosed = false;
  let consecutiveErrors = 0;

  const stream = new ReadableStream({
    start(controller) {
      const cleanup = () => {
        if (isClosed) return;
        isClosed = true;
        if (pollTimer) {
          clearTimeout(pollTimer);
          pollTimer = null;
        }
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (lifetimeTimer) {
          clearTimeout(lifetimeTimer);
          lifetimeTimer = null;
        }
        try {
          controller.close();
        } catch {
          // stream já encerrada
        }
      };

      const sendEvent = (event, payload) => {
        if (isClosed) return;
        try {
          const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
          controller.enqueue(encoder.encode(frame));
        } catch {
          cleanup();
        }
      };

      // Flush inicial imediato para abrir o canal sem buffering de proxy
      try {
        controller.enqueue(encoder.encode(": stream-open\n\n"));
      } catch {
        cleanup();
        return;
      }

      sendEvent("connected", {
        mode: "sse-sync",
        intervalMs: pollIntervalMs,
        chatId: activeChatId || null,
        serverTime: new Date().toISOString(),
      });

      const scheduleNext = (delayMs) => {
        if (isClosed) return;
        pollTimer = setTimeout(runSyncTick, delayMs);
      };

      const runSyncTick = async () => {
        if (isClosed) return;
        try {
          const tasks = [fetchOctadeskChats({ agentEmail })];
          if (activeChatId) {
            tasks.push(fetchOctadeskMessages(activeChatId, { agentEmail }));
          }

          const results = await Promise.allSettled(tasks);
          if (isClosed) return;

          const nowIso = new Date().toISOString();
          let anySuccess = false;
          let lastErrorMsg = "";

          const chatsResult = results[0];
          if (chatsResult.status === "fulfilled") {
            anySuccess = true;
            const { chats, fingerprint } = chatsResult.value;
            if (fingerprint !== lastChatsFingerprint) {
              lastChatsFingerprint = fingerprint;
              sendEvent("chats", {
                chats,
                fingerprint,
                serverTime: nowIso,
              });
            }
          } else {
            lastErrorMsg =
              chatsResult.reason?.message ||
              "Falha ao atualizar lista de conversas.";
          }

          if (activeChatId && results[1]) {
            const messagesResult = results[1];
            if (messagesResult.status === "fulfilled") {
              anySuccess = true;
              const { messages, fingerprint } = messagesResult.value;
              if (fingerprint !== lastMessagesFingerprint) {
                lastMessagesFingerprint = fingerprint;
                sendEvent("messages", {
                  chatId: activeChatId,
                  messages,
                  fingerprint,
                  serverTime: nowIso,
                });
              }
            } else {
              lastErrorMsg =
                messagesResult.reason?.message ||
                "Falha ao atualizar mensagens da conversa.";
            }
          }

          if (anySuccess) {
            consecutiveErrors = 0;
            sendEvent("sync", { serverTime: nowIso });
            scheduleNext(pollIntervalMs);
          } else {
            consecutiveErrors += 1;
            sendEvent("sync_error", {
              message: lastErrorMsg || "Erro ao sincronizar com o Octadesk.",
              attempt: consecutiveErrors,
            });
            const backoffMs = Math.min(
              pollIntervalMs * Math.pow(2, Math.min(consecutiveErrors, 3)),
              30000
            );
            scheduleNext(backoffMs);
          }
        } catch (err) {
          if (isClosed) return;
          consecutiveErrors += 1;
          sendEvent("sync_error", {
            message: err?.message || "Erro inesperado na sincronização.",
            attempt: consecutiveErrors,
          });
          const backoffMs = Math.min(
            pollIntervalMs * Math.pow(2, Math.min(consecutiveErrors, 3)),
            30000
          );
          scheduleNext(backoffMs);
        }
      };

      // Executa o primeiro ciclo rapidamente: reaproveita o cache curto do servidor (0 chamadas extras logo após o load)
      // e garante atualização imediata quando o operador retorna para a aba.
      scheduleNext(150);

      heartbeatTimer = setInterval(() => {
        if (isClosed) return;
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          cleanup();
        }
      }, HEARTBEAT_INTERVAL_MS);

      lifetimeTimer = setTimeout(() => {
        sendEvent("reconnect", { reason: "stream_rollover" });
        cleanup();
      }, MAX_STREAM_LIFETIME_MS);

      request.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      isClosed = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (lifetimeTimer) clearTimeout(lifetimeTimer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Encoding": "none",
      "X-Accel-Buffering": "no",
    },
  });
}
