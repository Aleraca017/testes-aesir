import { NextResponse } from "next/server";
import { Filter } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import {
  MODULO_FEED_CONFIG,
  getFeedRoutePermission,
  getModulosContratadosAtivos,
  getWebmonFirestore,
  mapFeedDoc,
  resolveFeedUserContext,
} from "@/lib/webmonitoramento-feed";

export async function GET(request) {
  const auth = await authorize({ rota: getFeedRoutePermission(), request });
  if (!auth.ok) return auth.response;

  const webmonDb = getWebmonFirestore();
  if (!adminDb || !webmonDb) {
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Serviço de banco de dados indisponível no momento.",
      },
      { status: 503 }
    );
  }

  const ctx = await resolveFeedUserContext(auth.access);
  if (!ctx.isUsuarioCliente && !ctx.podeVisualizarInterno) {
    return NextResponse.json(
      {
        code: "FORBIDDEN",
        error: "Você não possui permissão para acompanhar o feed de clientes.",
      },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const queryClienteId = searchParams.get("clienteId")?.trim() || "";
  const queryModulo = searchParams.get("modulo")?.trim() || "";
  const sinceRaw = Number.parseInt(searchParams.get("sinceMs") || "", 10);
  const sinceMs =
    Number.isFinite(sinceRaw) && sinceRaw > 0 ? sinceRaw : Date.now();

  const targetClienteId = ctx.isUsuarioCliente
    ? ctx.userClienteId
    : queryClienteId;

  if (!targetClienteId) {
    return NextResponse.json(
      { code: "INVALID_INPUT", error: "Cliente obrigatório para stream." },
      { status: 400 }
    );
  }

  const clienteSnap = await adminDb
    .collection("clientes")
    .doc(targetClienteId)
    .get();

  if (!clienteSnap.exists) {
    return NextResponse.json(
      { code: "NOT_FOUND", error: "Cliente não encontrado." },
      { status: 404 }
    );
  }

  const modulosAtivos = getModulosContratadosAtivos(
    clienteSnap.data()?.modulosContratados
  );
  const activeModulo = modulosAtivos.includes(queryModulo)
    ? queryModulo
    : modulosAtivos[0];

  if (!activeModulo || !MODULO_FEED_CONFIG[activeModulo]) {
    return NextResponse.json(
      { code: "FORBIDDEN", error: "Nenhum módulo contratado ativo." },
      { status: 403 }
    );
  }

  const modInfo = MODULO_FEED_CONFIG[activeModulo];
  const colRef = webmonDb.collection(modInfo.collection);

  const encoder = new TextEncoder();
  let unsubscribe = null;
  let heartbeatTimer = null;
  let isClosed = false;

  const stream = new ReadableStream({
    start(controller) {
      const sendEvent = (event, payload) => {
        if (isClosed) return;
        try {
          const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
          controller.enqueue(encoder.encode(msg));
        } catch {
          // stream encerrada pelo cliente
        }
      };

      // Envia flush inicial imediato para abrir o canal HTTP sem buffering
      try {
        controller.enqueue(encoder.encode(": stream-open\n\n"));
      } catch {
        // ignora
      }

      const seenIds = new Set();
      let isInitialSnapshot = true;

      // Escuta tanto clienteId quanto cliente_id sem restringir por recebidoEm
      // (pois o scraper pode inserir agora documentos cujo campo recebidoEm/dataPublicacao tem horário anterior).
      // Usamos doc.createTime (metadado real de criação no Firestore) na abertura e change.type === "added" em diante.
      const ownerFilter = Filter.or(
        Filter.where("clienteId", "==", targetClienteId),
        Filter.where("cliente_id", "==", targetClienteId)
      );

      unsubscribe = colRef.where(ownerFilter).onSnapshot(
        (snapshot) => {
          if (isInitialSnapshot) {
            isInitialSnapshot = false;
            const createdWhileConnecting = [];

            snapshot.forEach((doc) => {
              seenIds.add(doc.id);
              const firestoreCreateMs =
                typeof doc.createTime?.toMillis === "function"
                  ? doc.createTime.toMillis()
                  : 0;
              if (firestoreCreateMs > sinceMs) {
                createdWhileConnecting.push(mapFeedDoc(doc));
              }
            });

            sendEvent("connected", { mode: "realtime" });

            if (createdWhileConnecting.length > 0) {
              sendEvent("new_items", { items: createdWhileConnecting });
            }
            return;
          }

          const newlyAdded = [];
          for (const change of snapshot.docChanges()) {
            if (change.type === "added" && !seenIds.has(change.doc.id)) {
              seenIds.add(change.doc.id);
              newlyAdded.push(mapFeedDoc(change.doc));
            }
          }

          if (newlyAdded.length > 0) {
            sendEvent("new_items", { items: newlyAdded });
          }
        },
        (err) => {
          console.error(
            "[WEBMON_FEED_SSE_ERR]",
            err?.code,
            err?.message || err
          );
          sendEvent("error", {
            message: "Erro ao sincronizar feed em tempo real.",
          });
        }
      );

      heartbeatTimer = setInterval(() => {
        if (isClosed) return;
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          // ignora
        }
      }, 15000);

      request.signal.addEventListener("abort", () => {
        isClosed = true;
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        if (unsubscribe) unsubscribe();
        try {
          controller.close();
        } catch {
          // já fechado
        }
      });
    },
    cancel() {
      isClosed = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (unsubscribe) unsubscribe();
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
