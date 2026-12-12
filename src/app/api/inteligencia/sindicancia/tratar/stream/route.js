import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { toMillis } from "@/lib/sindicancia-tratar";
import {
  SINDICANCIAS_COLLECTION,
  formatSindicanciaResponse,
  resolveSingleClienteForSindicancia,
  toSafeString,
} from "@/lib/sindicancia-tratar-server";

const DEFAULT_LOOKBACK_MS = 2000;
const MAX_LOOKBACK_MS = 15 * 60 * 1000;
const HEARTBEAT_INTERVAL_MS = 20 * 1000;
// Cloud Run --timeout=3600 permite até 60 min; rotacionamos de forma limpa entre 50 e 55 min
const STREAM_BASE_LIFETIME_MS = 50 * 60 * 1000;
const STREAM_LIFETIME_JITTER_MS = 5 * 60 * 1000;
const CLIENTE_CACHE_TTL_MS = 5 * 60 * 1000;

function getClienteCacheKey(data = {}) {
  const docId = toSafeString(data.clienteDocId);
  if (docId) return `doc:${docId}`;
  if (data.clienteId !== undefined && data.clienteId !== null) {
    return `cid:${String(data.clienteId).trim()}`;
  }
  const nome = toSafeString(data.nomeCliente).toLocaleLowerCase("pt-BR");
  return nome ? `nome:${nome}` : "";
}

export async function GET(request) {
  const auth = await authorize({
    rota: "inteligencia-sindicancia-tratar",
    request,
  });
  if (!auth.ok) return auth.response;

  if (!adminDb) {
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const sinceRaw = Number.parseInt(searchParams.get("sinceMs") || "", 10);
  const requestNowMs = Date.now();
  const minAllowedSinceMs = requestNowMs - MAX_LOOKBACK_MS;
  const maxAllowedSinceMs = requestNowMs + 5000;

  const effectiveSinceMs =
    Number.isFinite(sinceRaw) && sinceRaw > 0
      ? Math.min(Math.max(sinceRaw, minAllowedSinceMs), maxAllowedSinceMs)
      : requestNowMs - DEFAULT_LOOKBACK_MS;

  const lifetimeMs =
    STREAM_BASE_LIFETIME_MS +
    Math.floor(Math.random() * STREAM_LIFETIME_JITTER_MS);

  const encoder = new TextEncoder();
  const clienteCache = new Map();
  let unsubscribe = null;
  let heartbeatTimer = null;
  let maxLifetimeTimer = null;
  let isClosed = false;

  const getCachedCliente = async (data) => {
    const key = getClienteCacheKey(data);
    const now = Date.now();
    if (key) {
      const cached = clienteCache.get(key);
      if (cached && now - cached.cachedAt < CLIENTE_CACHE_TTL_MS) {
        return cached.value;
      }
    }
    const resolved = await resolveSingleClienteForSindicancia(data, {
      allowFullFallback: false,
    });
    if (key) {
      clienteCache.set(key, { value: resolved, cachedAt: now });
    }
    return resolved;
  };

  const stream = new ReadableStream({
    start(controller) {
      const sendRaw = (chunk) => {
        if (isClosed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // stream já encerrada
        }
      };

      const sendEvent = (event, payload) => {
        sendRaw(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      };

      const cleanupAndClose = () => {
        if (isClosed) return;
        isClosed = true;
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (maxLifetimeTimer) {
          clearTimeout(maxLifetimeTimer);
          maxLifetimeTimer = null;
        }
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        try {
          controller.close();
        } catch {
          // já fechado
        }
      };

      // Flush inicial para abrir o canal HTTP sem buffering no proxy/Cloud Run
      sendRaw(": stream-open\n\n");

      const queryRef = adminDb
        .collection(SINDICANCIAS_COLLECTION)
        .where("atualizadoEm", ">", Timestamp.fromMillis(effectiveSinceMs));

      let isInitialSnapshot = true;
      let processingChain = Promise.resolve();

      unsubscribe = queryRef.onSnapshot(
        (snapshot) => {
          processingChain = processingChain
            .then(async () => {
              if (isClosed) return;
              const nowMs = Date.now();

              if (isInitialSnapshot) {
                isInitialSnapshot = false;

                sendEvent("connected", {
                  mode: "realtime",
                  serverTimeMs: nowMs,
                  sinceMs: effectiveSinceMs,
                  rotateInMs: lifetimeMs,
                  minhasPermissoes: auth.access?.acoes || {},
                });

                if (snapshot.empty) return;

                const deltaItems = [];
                let maxUpdatedMs = effectiveSinceMs;

                for (const doc of snapshot.docs) {
                  const data = doc.data() || {};
                  const updatedMs = toMillis(data.atualizadoEm);
                  if (updatedMs !== null && updatedMs > maxUpdatedMs) {
                    maxUpdatedMs = updatedMs;
                  }
                  const matchedCliente = await getCachedCliente(data);
                  deltaItems.push(
                    formatSindicanciaResponse(
                      doc.id,
                      data,
                      matchedCliente,
                      nowMs
                    )
                  );
                }

                if (!isClosed && deltaItems.length > 0) {
                  sendEvent("upsert", {
                    sindicancias: deltaItems,
                    serverTimeMs: nowMs,
                    maxUpdatedMs,
                  });
                }
                return;
              }

              const upserts = [];
              const removedIds = [];
              let maxUpdatedMs = effectiveSinceMs;

              for (const change of snapshot.docChanges()) {
                if (change.type === "removed") {
                  removedIds.push(change.doc.id);
                  continue;
                }

                const data = change.doc.data() || {};
                const updatedMs = toMillis(data.atualizadoEm);
                if (updatedMs !== null && updatedMs > maxUpdatedMs) {
                  maxUpdatedMs = updatedMs;
                }
                const matchedCliente = await getCachedCliente(data);
                upserts.push(
                  formatSindicanciaResponse(
                    change.doc.id,
                    data,
                    matchedCliente,
                    nowMs
                  )
                );
              }

              if (isClosed) return;

              if (upserts.length > 0) {
                sendEvent("upsert", {
                  sindicancias: upserts,
                  serverTimeMs: nowMs,
                  maxUpdatedMs,
                });
              }
              if (removedIds.length > 0) {
                sendEvent("removed", {
                  ids: removedIds,
                  serverTimeMs: nowMs,
                });
              }
            })
            .catch((err) => {
              console.error(
                "[SINDICANCIA_TRATAR_SSE_PROCESS_ERR]",
                err?.code || err?.message || err
              );
            });
        },
        (err) => {
          console.error(
            "[SINDICANCIA_TRATAR_SSE_LISTENER_ERR]",
            err?.code || err?.message || err
          );
          sendEvent("error", {
            message: "Canal em tempo real interrompido. Reconectando...",
          });
          cleanupAndClose();
        }
      );

      heartbeatTimer = setInterval(() => {
        sendRaw(": keepalive\n\n");
      }, HEARTBEAT_INTERVAL_MS);

      maxLifetimeTimer = setTimeout(() => {
        sendEvent("reconnect", {
          reason: "max_stream_lifetime",
          serverTimeMs: Date.now(),
        });
        cleanupAndClose();
      }, lifetimeMs);

      request.signal.addEventListener("abort", cleanupAndClose);
    },
    cancel() {
      isClosed = true;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (maxLifetimeTimer) {
        clearTimeout(maxLifetimeTimer);
        maxLifetimeTimer = null;
      }
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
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
