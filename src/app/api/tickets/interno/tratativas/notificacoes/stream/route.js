import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { isUserInTicketAnalistas } from "@/lib/ticket-analistas";

const HEARTBEAT_INTERVAL_MS = 15000;
// Encerra e solicita reconexão limpa antes do limite máximo de 60 min do GCP Cloud Run
const MAX_STREAM_LIFETIME_MS = 55 * 60 * 1000;

function toIsoOrNull(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") {
    return val.toDate().toISOString();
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

// GET /api/tickets/interno/tratativas/notificacoes/stream
// Stream SSE leve para notificar o analista quando um cliente responder em tickets que ele está tratando
export async function GET(request) {
  const auth = await authorize({
    rota: "tickets-interno-tratativas",
    request,
  });
  if (!auth.ok) return auth.response;

  if (!adminDb) {
    return new Response(
      JSON.stringify({
        code: "SERVER_ERROR",
        error: "Serviço de banco de dados indisponível.",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  const uid = auth.access.uid;
  const encoder = new TextEncoder();
  let unsubscribeArray = null;
  let unsubscribeLegacy = null;
  let heartbeatTimer = null;
  let lifetimeTimer = null;
  let isClosed = false;

  const stream = new ReadableStream({
    start(controller) {
      const knownLastMsgByTicket = new Map();
      let arrayInitialized = false;
      let legacyInitialized = false;

      const cleanup = () => {
        if (isClosed) return;
        isClosed = true;
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (lifetimeTimer) {
          clearTimeout(lifetimeTimer);
          lifetimeTimer = null;
        }
        if (unsubscribeArray) {
          unsubscribeArray();
          unsubscribeArray = null;
        }
        if (unsubscribeLegacy) {
          unsubscribeLegacy();
          unsubscribeLegacy = null;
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
          const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
          controller.enqueue(encoder.encode(msg));
        } catch {
          cleanup();
        }
      };

      try {
        controller.enqueue(encoder.encode(": stream-open\n\n"));
      } catch {
        cleanup();
        return;
      }

      sendEvent("connected", {
        serverTime: new Date().toISOString(),
        maxLifetimeMs: MAX_STREAM_LIFETIME_MS,
      });

      const processSnapshot = (snapshot, isInitial) => {
        if (isClosed) return;

        if (isInitial) {
          snapshot.forEach((doc) => {
            const data = doc.data() || {};
            const msgId = data.ultimaMensagem?.id || "";
            if (msgId && !knownLastMsgByTicket.has(doc.id)) {
              knownLastMsgByTicket.set(doc.id, msgId);
            }
          });
          return;
        }

        for (const change of snapshot.docChanges()) {
          const doc = change.doc;
          if (change.type === "removed") {
            knownLastMsgByTicket.delete(doc.id);
            continue;
          }

          const data = doc.data() || {};
          if (!isUserInTicketAnalistas(data, uid)) {
            knownLastMsgByTicket.delete(doc.id);
            continue;
          }

          const ultima = data.ultimaMensagem;
          if (!ultima || typeof ultima !== "object" || !ultima.id) continue;

          const prevMsgId = knownLastMsgByTicket.get(doc.id);
          if (prevMsgId === ultima.id) continue;

          knownLastMsgByTicket.set(doc.id, ultima.id);

          // Só notifica o usuário interno quando um cliente responder (nunca mensagens próprias ou de outros internos)
          if (
            String(ultima.autorOrigem || "").toLowerCase() !== "cliente" ||
            ultima.autorUid === uid
          ) {
            continue;
          }

          sendEvent("ticket_message", {
            ticketId: doc.id,
            protocolo: data.protocolo || doc.id.slice(0, 8).toUpperCase(),
            titulo: data.titulo || "Solicitação",
            clienteNome: data.clienteNome || "Cliente",
            timeCliente: data.timeCliente || "",
            mensagem: {
              id: String(ultima.id),
              texto: typeof ultima.texto === "string" ? ultima.texto : "",
              autorUid: ultima.autorUid || "",
              autorNome: ultima.autorNome || "Cliente",
              autorOrigem: "cliente",
              criadoEm: toIsoOrNull(ultima.criadoEm),
            },
          });
        }
      };

      const arrayQuery = adminDb
        .collection("tickets")
        .where("tratadoPorUids", "array-contains", uid);

      unsubscribeArray = arrayQuery.onSnapshot(
        (snapshot) => {
          const isInit = !arrayInitialized;
          arrayInitialized = true;
          processSnapshot(snapshot, isInit);
        },
        (err) => {
          console.error(
            "[TICKET_NOTIF_ARRAY_SSE_ERROR]",
            err?.code || err?.message
          );
        }
      );

      // Retrocompatibilidade para tickets legados que possuem apenas tratadoPorUid
      const legacyQuery = adminDb
        .collection("tickets")
        .where("tratadoPorUid", "==", uid);

      unsubscribeLegacy = legacyQuery.onSnapshot(
        (snapshot) => {
          const isInit = !legacyInitialized;
          legacyInitialized = true;
          processSnapshot(snapshot, isInit);
        },
        (err) => {
          console.error(
            "[TICKET_NOTIF_LEGACY_SSE_ERROR]",
            err?.code || err?.message
          );
        }
      );

      heartbeatTimer = setInterval(() => {
        if (isClosed) return;
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          cleanup();
        }
      }, HEARTBEAT_INTERVAL_MS);

      lifetimeTimer = setTimeout(() => {
        sendEvent("reconnect", {
          reason: "cloud_run_rollover",
          serverTime: new Date().toISOString(),
        });
        cleanup();
      }, MAX_STREAM_LIFETIME_MS);

      request.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      isClosed = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (lifetimeTimer) clearTimeout(lifetimeTimer);
      if (unsubscribeArray) unsubscribeArray();
      if (unsubscribeLegacy) unsubscribeLegacy();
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
