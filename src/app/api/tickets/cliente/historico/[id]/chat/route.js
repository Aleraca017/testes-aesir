import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, adminStorage, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  canContextAccessTicket,
  isTicketCancelled,
  mapCheckpointDocForClient,
  normalizeTicketStatus,
  resolveClienteHistoricoContext,
  serializeTicketForClient,
} from "@/lib/tickets-cliente";

const MAX_MEDIA_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_FILES_PER_MESSAGE = 10;

const DOCUMENT_ONLY_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "exe",
  "msi",
  "bat",
  "cmd",
  "sh",
  "zip",
  "rar",
  "7z",
  "tar",
  "gz",
  "csv",
  "txt",
  "rtf",
  "json",
  "xml",
  "html",
  "htm",
  "md",
]);

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
  "bmp",
  "jfif",
  "ico",
  "svg",
]);

const VIDEO_EXTENSIONS = new Set([
  "mp4",
  "m4v",
  "mov",
  "webm",
  "ogv",
  "mkv",
  "avi",
  "3gp",
  "mpeg",
  "mpg",
]);

const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "ogg",
  "oga",
  "opus",
  "m4a",
  "aac",
  "flac",
  "wma",
  "amr",
  "weba",
]);

const MIME_BY_EXTENSION = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/opus",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  weba: "audio/webm",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  ogv: "video/ogg",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  "3gp": "video/3gpp",
  mpeg: "video/mpeg",
  mpg: "video/mpeg",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
};

function getFileExtension(name) {
  if (typeof name !== "string") return "";
  const clean = name.trim().split("?")[0].split("#")[0];
  const lastDot = clean.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === clean.length - 1) return "";
  return clean.slice(lastDot + 1).toLowerCase();
}

function classifyIncomingFile(file) {
  const mime = typeof file?.type === "string" ? file.type.trim().toLowerCase() : "";
  const ext = getFileExtension(file?.name || "");

  if (DOCUMENT_ONLY_EXTENSIONS.has(ext)) return "document";
  if (mime.startsWith("audio/") || AUDIO_EXTENSIONS.has(ext)) return "audio";
  if (mime.startsWith("video/") || VIDEO_EXTENSIONS.has(ext)) return "video";
  if (mime.startsWith("image/") || IMAGE_EXTENSIONS.has(ext)) return "image";
  return "document";
}

function resolveFileContentType(file, category) {
  const rawType = typeof file?.type === "string" ? file.type.trim() : "";
  if (rawType && rawType !== "application/octet-stream") {
    return rawType;
  }
  const ext = getFileExtension(file?.name || "");
  if (ext && MIME_BY_EXTENSION[ext]) {
    if (ext === "webm" && category === "audio") return "audio/webm";
    return MIME_BY_EXTENSION[ext];
  }
  return rawType || "application/octet-stream";
}

function sanitizeFileName(name) {
  if (typeof name !== "string" || !name.trim()) return "midia";
  return name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");
}

async function uploadFileToTicketChatStorage({
  file,
  ticketId,
  folder,
  category = "document",
}) {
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
  const contentType = resolveFileContentType(file, category);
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

// GET /api/tickets/cliente/historico/[id]/chat -> Stream SSE em tempo real das mensagens e status do ticket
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

  const { searchParams } = new URL(request.url);
  const queryClienteId = searchParams.get("clienteId")?.trim() || "";

  const ticketRef = adminDb.collection("tickets").doc(ticketId);
  const [ctx, ticketSnap] = await Promise.all([
    resolveClienteHistoricoContext({ auth, queryClienteId }),
    ticketRef.get(),
  ]);

  if (!ticketSnap.exists) {
    return NextResponse.json(
      { code: "NOT_FOUND", error: "Solicitação não encontrada." },
      { status: 404 }
    );
  }

  const initialTicketData = ticketSnap.data() || {};
  if (!canContextAccessTicket(ctx, initialTicketData)) {
    return NextResponse.json(
      {
        code: "FORBIDDEN",
        error: "Você não tem permissão para acessar o chat desta solicitação.",
      },
      { status: 403 }
    );
  }

  const encoder = new TextEncoder();
  let unsubscribeChat = null;
  let unsubscribeTicket = null;
  let heartbeatTimer = null;
  let isClosed = false;

  const cleanup = () => {
    isClosed = true;
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (unsubscribeChat) {
      unsubscribeChat();
      unsubscribeChat = null;
    }
    if (unsubscribeTicket) {
      unsubscribeTicket();
      unsubscribeTicket = null;
    }
  };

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

      // Listener 1: Mensagens (checkpoints) em tempo real
      const collectionRef = ticketRef
        .collection("checkpoints")
        .orderBy("criadoEm", "asc");

      unsubscribeChat = collectionRef.onSnapshot(
        (snapshot) => {
          const checkpoints = [];
          snapshot.forEach((doc) => {
            checkpoints.push(mapCheckpointDocForClient(doc));
          });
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

      // Listener 2: Atualizações do documento do ticket (status e analista em tempo real)
      unsubscribeTicket = ticketRef.onSnapshot(
        (docSnap) => {
          if (!docSnap.exists) {
            sendEvent("error", { message: "Solicitação não encontrada." });
            return;
          }
          const tData = docSnap.data() || {};
          if (!canContextAccessTicket(ctx, tData)) {
            sendEvent("error", {
              message: "Acesso à solicitação revogado.",
            });
            cleanup();
            try {
              controller.close();
            } catch {
              // já fechado
            }
            return;
          }
          sendEvent("ticket", {
            ticket: serializeTicketForClient(docSnap.id, tData, {
              includeDetails: true,
            }),
          });
        },
        (err) => {
          console.error(
            "[TICKET_CLIENTE_DOC_SSE_ERROR]",
            err?.code || err?.message
          );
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
        cleanup();
        try {
          controller.close();
        } catch {
          // já fechado
        }
      });
    },
    cancel() {
      cleanup();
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

// POST /api/tickets/cliente/historico/[id]/chat -> Cliente envia mensagem (texto, imagens, arquivos, áudio e resposta)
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

    const { searchParams } = new URL(request.url);
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";

    const ticketRef = adminDb.collection("tickets").doc(ticketId);
    const [ctx, ticketSnap] = await Promise.all([
      resolveClienteHistoricoContext({ auth, queryClienteId }),
      ticketRef.get(),
    ]);

    if (!ticketSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Solicitação não encontrada." },
        { status: 404 }
      );
    }

    const ticketData = ticketSnap.data() || {};

    if (!canContextAccessTicket(ctx, ticketData)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não tem permissão para enviar mensagens nesta solicitação.",
        },
        { status: 403 }
      );
    }

    const currentStatusNorm = normalizeTicketStatus(
      ticketData.statusTicket || ticketData.status || "pendente"
    );

    if (isTicketCancelled(currentStatusNorm)) {
      return NextResponse.json(
        {
          code: "TICKET_CANCELLED",
          error:
            "Esta solicitação foi cancelada e não aceita novas mensagens no chat.",
        },
        { status: 400 }
      );
    }

    const contentTypeHeader = request.headers.get("content-type") || "";
    let texto = "";
    let replyTo = null;
    let imageFiles = [];
    let genericFiles = [];
    let extraAudioFiles = [];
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

      const rawAudioList = formData
        .getAll("audio")
        .filter(
          (f) =>
            f &&
            typeof f === "object" &&
            typeof f.arrayBuffer === "function" &&
            f.size > 0
        );

      if (rawAudioList.length > 0) {
        audioFile = rawAudioList[0];
        if (rawAudioList.length > 1) {
          extraAudioFiles.push(...rawAudioList.slice(1));
        }
      }

      const rawImages = formData.getAll("imagens");
      const rawArquivos = formData.getAll("arquivos");
      const allIncomingFiles = [...rawImages, ...rawArquivos].filter(
        (f) =>
          f &&
          typeof f === "object" &&
          typeof f.arrayBuffer === "function" &&
          f.size > 0
      );

      if (
        allIncomingFiles.length + extraAudioFiles.length >
        MAX_FILES_PER_MESSAGE
      ) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `Você pode enviar no máximo ${MAX_FILES_PER_MESSAGE} arquivos por mensagem.`,
          },
          { status: 400 }
        );
      }

      for (const f of allIncomingFiles) {
        const category = classifyIncomingFile(f);
        if (category === "image") {
          imageFiles.push(f);
        } else if (category === "audio") {
          if (!audioFile) {
            audioFile = f;
          } else {
            extraAudioFiles.push(f);
          }
        } else {
          genericFiles.push({ file: f, category });
        }
      }
    } else {
      const body = await request.json().catch(() => ({}));
      texto = typeof body?.texto === "string" ? body.texto.trim() : "";
      replyTo = body?.replyTo || null;
    }

    if (
      !texto &&
      imageFiles.length === 0 &&
      genericFiles.length === 0 &&
      extraAudioFiles.length === 0 &&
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

    for (const { file: arq } of genericFiles) {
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

    for (const aud of extraAudioFiles) {
      if (aud.size > MAX_MEDIA_SIZE_BYTES) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `O áudio "${aud.name}" excede o limite de 15 MB.`,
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
        category: "image",
      });
      if (uploadedImg) imagensSalvas.push(uploadedImg);
    }

    const arquivosSalvos = [];
    for (const { file: arq, category } of genericFiles) {
      const uploadedArq = await uploadFileToTicketChatStorage({
        file: arq,
        ticketId,
        folder: category === "video" ? "videos" : "arquivos",
        category,
      });
      if (uploadedArq) arquivosSalvos.push(uploadedArq);
    }

    for (const extraAud of extraAudioFiles) {
      const uploadedExtraAud = await uploadFileToTicketChatStorage({
        file: extraAud,
        ticketId,
        folder: "audios",
        category: "audio",
      });
      if (uploadedExtraAud) arquivosSalvos.push(uploadedExtraAud);
    }

    let audioSalvo = null;
    if (audioFile) {
      audioSalvo = await uploadFileToTicketChatStorage({
        file: audioFile,
        ticketId,
        folder: "audios",
        category: "audio",
      });
    }

    const sanitizedReplyTo =
      replyTo && typeof replyTo === "object" && replyTo.id
        ? {
            id: String(replyTo.id),
            autorNome: String(replyTo.autorNome || "Participante"),
            texto: String(replyTo.texto || ""),
            temImagem: Boolean(replyTo.temImagem),
            temArquivo: Boolean(replyTo.temArquivo),
            temAudio: Boolean(replyTo.temAudio),
          }
        : null;

    const agora = Timestamp.now();
    const autorOrigem = ctx.usuario.isUsuarioCliente ? "cliente" : "interno";

    const checkpointData = {
      texto,
      autorUid: ctx.usuario.uid,
      autorNome: ctx.usuario.nome,
      autorEmail: ctx.usuario.email || "",
      autorRole: ctx.usuario.role || "cliente",
      autorOrigem,
      autorCargo: ctx.usuario.cargo || "",
      autorTimeCliente: ctx.usuario.isUsuarioCliente
        ? ctx.usuario.timeCliente || ticketData.timeCliente || ""
        : "",
      imagens: imagensSalvas,
      arquivos: arquivosSalvos,
      audio: audioSalvo,
      replyTo: sanitizedReplyTo,
      marco: null,
      criadoEm: agora,
    };

    const checkpointRef = await ticketRef
      .collection("checkpoints")
      .add(checkpointData);

    // Mensagens do cliente atualizam apenas o timestamp de última atualização (não alteram status nem analista responsável)
    await ticketRef.update({
      ultimaAtualizacao: agora,
      atualizadoEm: agora,
    });

    await auditLog("ticket_cliente_checkpoint_criado", {
      ip,
      criadoPorUid: ctx.usuario.uid,
      ticketId,
      clienteId: ticketData.clienteId || "",
      checkpointId: checkpointRef.id,
      qtdImagens: imagensSalvas.length,
      qtdArquivos: arquivosSalvos.length,
      temAudio: Boolean(audioSalvo),
    });

    return NextResponse.json(
      {
        success: true,
        checkpoint: {
          id: checkpointRef.id,
          texto: checkpointData.texto,
          autorUid: checkpointData.autorUid,
          autorNome: checkpointData.autorNome,
          autorRole: checkpointData.autorRole,
          autorOrigem: checkpointData.autorOrigem,
          autorTimeCliente: checkpointData.autorTimeCliente,
          imagens: checkpointData.imagens,
          arquivos: checkpointData.arquivos,
          audio: checkpointData.audio,
          replyTo: checkpointData.replyTo,
          marco: null,
          criadoEm: agora.toDate().toISOString(),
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
