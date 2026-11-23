import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, adminStorage, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  authorizeClientTicketAccess,
  resolveClientHistoryContext,
  toIsoStringOrNull,
} from "@/lib/tickets-cliente-access";

const MAX_MEDIA_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

function sanitizeFileName(name) {
  if (typeof name !== "string" || !name.trim()) return "midia";
  return name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");
}

function inferAutorOrigem(data) {
  if (typeof data.autorOrigem === "string" && data.autorOrigem.trim()) {
    return data.autorOrigem.trim().toLowerCase();
  }
  const role = String(data.autorRole || "").toLowerCase();
  if (role === "cliente" || Boolean(data.autorClienteId)) {
    return "cliente";
  }
  if (role === "externo" || role === "terceiro") {
    return "externo";
  }
  return "interno";
}

function extractTimestampParts(val) {
  if (!val) return { iso: null, ms: 0, ns: 0 };

  if (typeof val?.toDate === "function") {
    const d = val.toDate();
    const ms = d.getTime();
    const ns =
      typeof val.seconds === "number" && typeof val.nanoseconds === "number"
        ? val.seconds * 1_000_000_000 + val.nanoseconds
        : ms * 1_000_000;
    return {
      iso: Number.isNaN(ms) ? null : d.toISOString(),
      ms: Number.isNaN(ms) ? 0 : ms,
      ns: Number.isFinite(ns) ? ns : 0,
    };
  }

  if (
    typeof val === "object" &&
    (typeof val.seconds === "number" || typeof val._seconds === "number")
  ) {
    const secs = typeof val.seconds === "number" ? val.seconds : val._seconds;
    const nanos =
      typeof val.nanoseconds === "number"
        ? val.nanoseconds
        : typeof val._nanoseconds === "number"
        ? val._nanoseconds
        : 0;
    const ms = Math.floor(secs * 1000 + nanos / 1_000_000);
    const ns = secs * 1_000_000_000 + nanos;
    const d = new Date(ms);
    return {
      iso: Number.isNaN(d.getTime()) ? null : d.toISOString(),
      ms: Number.isNaN(ms) ? 0 : ms,
      ns: Number.isFinite(ns) ? ns : 0,
    };
  }

  if (val instanceof Date) {
    const ms = val.getTime();
    return {
      iso: Number.isNaN(ms) ? null : val.toISOString(),
      ms: Number.isNaN(ms) ? 0 : ms,
      ns: Number.isNaN(ms) ? 0 : ms * 1_000_000,
    };
  }

  if (typeof val === "number" && Number.isFinite(val)) {
    const d = new Date(val);
    return {
      iso: Number.isNaN(d.getTime()) ? null : d.toISOString(),
      ms: val,
      ns: val * 1_000_000,
    };
  }

  if (typeof val === "string") {
    const d = new Date(val);
    const ms = d.getTime();
    return {
      iso: Number.isNaN(ms) ? null : d.toISOString(),
      ms: Number.isNaN(ms) ? 0 : ms,
      ns: Number.isNaN(ms) ? 0 : ms * 1_000_000,
    };
  }

  return { iso: null, ms: 0, ns: 0 };
}

function compareCheckpointsAsc(a, b) {
  const msDiff = (a.criadoEmMs || 0) - (b.criadoEmMs || 0);
  if (msDiff !== 0) return msDiff;
  const nsDiff = (a.criadoEmNs || 0) - (b.criadoEmNs || 0);
  if (nsDiff !== 0) return nsDiff;
  return String(a.id || "").localeCompare(String(b.id || ""));
}

function mapCheckpointDoc(doc) {
  const data = doc.data() || {};
  const isExcluido = Boolean(data.excluido);
  const criadoParts = extractTimestampParts(data.criadoEm);
  return {
    id: doc.id,
    texto: isExcluido ? "" : data.texto || "",
    autorUid: data.autorUid || "",
    autorNome: data.autorNome || "Usuário",
    autorEmail: data.autorEmail || "",
    autorRole: data.autorRole || "cliente",
    autorOrigem: inferAutorOrigem(data),
    autorTimeCliente: data.autorTimeCliente || "",
    imagens: isExcluido ? [] : Array.isArray(data.imagens) ? data.imagens : [],
    arquivos: isExcluido
      ? []
      : Array.isArray(data.arquivos)
      ? data.arquivos
      : [],
    audio: isExcluido ? null : data.audio || null,
    replyTo: isExcluido ? null : data.replyTo || null,
    criadoEm: criadoParts.iso,
    criadoEmMs: criadoParts.ms,
    criadoEmNs: criadoParts.ns,
    editado: Boolean(data.editado),
    editadoEm: toIsoStringOrNull(data.editadoEm),
    editadoPorNome: data.editadoPorNome || null,
    excluido: isExcluido,
    excluidoEm: toIsoStringOrNull(data.excluidoEm),
    excluidoPorNome: data.excluidoPorNome || null,
  };
}

async function uploadFileToTicketChatStorage({ file, ticketId, folder }) {
  if (!file || typeof file.arrayBuffer !== "function" || file.size <= 0) {
    return null;
  }
  if (!adminStorage) {
    throw new Error("STORAGE_UNAVAILABLE");
  }

  const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim();
  const bucket = bucketName
    ? adminStorage.bucket(bucketName)
    : adminStorage.bucket();

  const safeName = sanitizeFileName(file.name || `${folder}_${Date.now()}`);
  const storagePath = `tickets/${ticketId}/chat/${folder}/${Date.now()}_${randomUUID().slice(0, 6)}_${safeName}`;
  const downloadToken = randomUUID();
  const contentType = file.type || "application/octet-stream";
  const buffer = Buffer.from(await file.arrayBuffer());

  const fileRef = bucket.file(storagePath);
  await fileRef.save(buffer, {
    resumable: false,
    contentType,
    metadata: {
      contentType,
      metadata: {
        firebaseStorageDownloadTokens: downloadToken,
        ticketId,
        originalName: file.name || safeName,
      },
    },
  });

  const encodedPath = encodeURIComponent(storagePath);
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;

  return {
    nome: file.name || safeName,
    tamanho: file.size,
    tipo: contentType,
    storagePath,
    url,
  };
}

// GET /api/tickets/cliente/historico/[id]/chat -> Stream SSE em tempo real das mensagens do chat
export async function GET(request, context) {
  const auth = await authorize({
    rota: "tickets-cliente-historico",
    request,
  });
  if (!auth.ok) return auth.response;

  if (!adminDb) {
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Serviço de banco de dados indisponível.",
      },
      { status: 503 }
    );
  }

  const resolvedParams = await context.params;
  const ticketId = resolvedParams?.id?.trim();

  if (!ticketId) {
    return NextResponse.json(
      { code: "INVALID_INPUT", error: "ID do ticket obrigatório." },
      { status: 400 }
    );
  }

  const ctx = await resolveClientHistoryContext(auth.access);
  if (!ctx.ok) {
    return NextResponse.json(
      { code: ctx.code, error: ctx.error },
      { status: ctx.status }
    );
  }

  const accessCheck = await authorizeClientTicketAccess({
    context: ctx,
    ticketId,
  });
  if (!accessCheck.ok) {
    return NextResponse.json(
      { code: accessCheck.code, error: accessCheck.error },
      { status: accessCheck.status }
    );
  }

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

      const collectionRef = adminDb
        .collection("tickets")
        .doc(ticketId)
        .collection("checkpoints");

      unsubscribe = collectionRef.onSnapshot(
        (snapshot) => {
          const checkpoints = [];
          snapshot.forEach((doc) => {
            checkpoints.push(mapCheckpointDoc(doc));
          });
          checkpoints.sort(compareCheckpointsAsc);
          sendEvent("checkpoints", { checkpoints });
        },
        (err) => {
          console.error(
            "[TICKET_CLIENTE_CHAT_SSE_ERROR]",
            err?.code || err?.message
          );
          sendEvent("error", {
            message: "Erro ao sincronizar mensagens em tempo real.",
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
      "X-Accel-Buffering": "no",
    },
  });
}

// POST /api/tickets/cliente/historico/[id]/chat -> Cliente envia mensagem (texto, imagens, arquivos, áudio)
export async function POST(request, context) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "tickets-cliente-historico",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do ticket obrigatório." },
        { status: 400 }
      );
    }

    const ctx = await resolveClientHistoryContext(auth.access);
    if (!ctx.ok) {
      return NextResponse.json(
        { code: ctx.code, error: ctx.error },
        { status: ctx.status }
      );
    }

    if (!ctx.canInteract) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Usuários internos em modo de visualização não podem enviar mensagens neste chat.",
        },
        { status: 403 }
      );
    }

    const accessCheck = await authorizeClientTicketAccess({
      context: ctx,
      ticketId,
    });
    if (!accessCheck.ok) {
      return NextResponse.json(
        { code: accessCheck.code, error: accessCheck.error },
        { status: accessCheck.status }
      );
    }

    const { ticketSnap, ticketData } = accessCheck;
    const contentTypeHeader = request.headers.get("content-type") || "";
    let texto = "";
    let replyTo = null;
    let imageFiles = [];
    let genericFiles = [];
    let audioFile = null;

    if (contentTypeHeader.includes("multipart/form-data")) {
      const formData = await request.formData();
      const rawPayload = formData.get("payload");
      let parsed = {};
      if (typeof rawPayload === "string" && rawPayload.trim()) {
        try {
          parsed = JSON.parse(rawPayload);
        } catch {
          return NextResponse.json(
            { code: "INVALID_INPUT", error: "Payload da mensagem inválido." },
            { status: 400 }
          );
        }
      }

      texto = typeof parsed.texto === "string" ? parsed.texto.trim() : "";
      replyTo = parsed.replyTo || null;

      const rawImages = formData.getAll("imagens");
      const rawArquivos = formData.getAll("arquivos");
      const allIncomingFiles = [...rawImages, ...rawArquivos].filter(
        (f) =>
          f &&
          typeof f === "object" &&
          typeof f.arrayBuffer === "function" &&
          f.size > 0
      );

      for (const f of allIncomingFiles) {
        if (typeof f.type === "string" && f.type.startsWith("image/")) {
          imageFiles.push(f);
        } else {
          genericFiles.push(f);
        }
      }

      const rawAudio = formData.get("audio");
      if (
        rawAudio &&
        typeof rawAudio === "object" &&
        typeof rawAudio.arrayBuffer === "function" &&
        rawAudio.size > 0
      ) {
        audioFile = rawAudio;
      }
    } else {
      const body = await request.json();
      texto = typeof body?.texto === "string" ? body.texto.trim() : "";
      replyTo = body?.replyTo || null;
    }

    if (
      !texto &&
      imageFiles.length === 0 &&
      genericFiles.length === 0 &&
      !audioFile
    ) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error:
            "Digite uma mensagem, anexe um arquivo ou grave/envie um áudio.",
        },
        { status: 400 }
      );
    }

    for (const img of imageFiles) {
      if (img.size > MAX_MEDIA_SIZE_BYTES) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `A imagem "${img.name}" excede o limite de 15 MB.`,
          },
          { status: 400 }
        );
      }
    }

    for (const arq of genericFiles) {
      if (arq.size > MAX_MEDIA_SIZE_BYTES) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `O arquivo "${arq.name}" excede o limite de 15 MB.`,
          },
          { status: 400 }
        );
      }
    }

    if (audioFile && audioFile.size > MAX_MEDIA_SIZE_BYTES) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "O arquivo de áudio excede o limite de 15 MB.",
        },
        { status: 400 }
      );
    }

    const imagensSalvas = [];
    for (const img of imageFiles) {
      const uploadedImg = await uploadFileToTicketChatStorage({
        file: img,
        ticketId,
        folder: "imagens",
      });
      if (uploadedImg) imagensSalvas.push(uploadedImg);
    }

    const arquivosSalvos = [];
    for (const arq of genericFiles) {
      const uploadedArq = await uploadFileToTicketChatStorage({
        file: arq,
        ticketId,
        folder: "arquivos",
      });
      if (uploadedArq) arquivosSalvos.push(uploadedArq);
    }

    let audioSalvo = null;
    if (audioFile) {
      audioSalvo = await uploadFileToTicketChatStorage({
        file: audioFile,
        ticketId,
        folder: "audios",
      });
    }

    const sanitizedReplyTo =
      replyTo && typeof replyTo === "object" && replyTo.id
        ? {
            id: String(replyTo.id),
            autorNome: String(replyTo.autorNome || "Usuário"),
            texto: String(replyTo.texto || ""),
            temImagem: Boolean(replyTo.temImagem),
            temArquivo: Boolean(replyTo.temArquivo),
            temAudio: Boolean(replyTo.temAudio),
          }
        : null;

    const agora = Timestamp.now();
    const checkpointData = {
      texto,
      autorUid: ctx.uid,
      autorNome: ctx.userNome,
      autorEmail: ctx.userEmail,
      autorRole: auth.access.role || "cliente",
      autorOrigem: "cliente",
      autorClienteId: ctx.userClienteId,
      autorTimeCliente:
        ctx.userTimeCliente || ticketData.timeCliente || "",
      imagens: imagensSalvas,
      arquivos: arquivosSalvos,
      audio: audioSalvo,
      replyTo: sanitizedReplyTo,
      marco: null,
      criadoEm: agora,
    };

    const checkpointRef = await ticketSnap.ref
      .collection("checkpoints")
      .add(checkpointData);

    // Atualiza apenas última atualização (não assume nem altera status)
    await ticketSnap.ref.update({
      ultimaAtualizacao: agora,
      atualizadoEm: agora,
    });

    await auditLog("ticket_cliente_checkpoint_criado", {
      ip,
      criadoPorUid: ctx.uid,
      clienteId: ctx.userClienteId,
      ticketId,
      checkpointId: checkpointRef.id,
      qtdImagens: imagensSalvas.length,
      qtdArquivos: arquivosSalvos.length,
      temAudio: Boolean(audioSalvo),
    });

    const agoraParts = extractTimestampParts(agora);

    return NextResponse.json(
      {
        success: true,
        checkpoint: {
          id: checkpointRef.id,
          ...checkpointData,
          criadoEm: agoraParts.iso,
          criadoEmMs: agoraParts.ms,
          criadoEmNs: agoraParts.ns,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[TICKET_CLIENTE_CHAT_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível enviar a mensagem no chat.",
      },
      { status: 500 }
    );
  }
}
