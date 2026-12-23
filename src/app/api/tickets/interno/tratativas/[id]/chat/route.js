import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, adminStorage, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  sanitizeTrilhaStatus,
  computeTicketTrilhaState,
} from "@/lib/solicitacao-trilha";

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

function toIsoStringOrNull(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") {
    return val.toDate().toISOString();
  }
  if (typeof val === "string") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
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

function mapCheckpointDoc(doc) {
  const data = doc.data() || {};
  return {
    id: doc.id,
    texto: data.texto || "",
    autorUid: data.autorUid || "",
    autorNome: data.autorNome || "Analista",
    autorEmail: data.autorEmail || "",
    autorRole: data.autorRole || "operador",
    autorOrigem: inferAutorOrigem(data),
    autorCargo: data.autorCargo || "",
    autorTimeCliente: data.autorTimeCliente || "",
    imagens: Array.isArray(data.imagens) ? data.imagens : [],
    arquivos: Array.isArray(data.arquivos) ? data.arquivos : [],
    audio: data.audio || null,
    replyTo: data.replyTo || null,
    marco: data.marco || null,
    criadoEm: toIsoStringOrNull(data.criadoEm),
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

// GET /api/tickets/interno/tratativas/[id]/chat -> Stream SSE em tempo real dos checkpoints (mensagens) do chat
export async function GET(request, context) {
  const auth = await authorize({
    rota: "tickets-interno-tratativas",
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
        .collection("checkpoints")
        .orderBy("criadoEm", "asc");

      unsubscribe = collectionRef.onSnapshot(
        (snapshot) => {
          const checkpoints = [];
          snapshot.forEach((doc) => {
            checkpoints.push(mapCheckpointDoc(doc));
          });
          sendEvent("checkpoints", { checkpoints });
        },
        (err) => {
          console.error(
            "[TICKET_CHAT_SSE_ERROR]",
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

// POST /api/tickets/interno/tratativas/[id]/chat -> Insere novo checkpoint (texto, imagens, áudio, resposta e marco)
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
      rota: "tickets-interno-tratativas",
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

    const uid = auth.access.uid;
    const userSnap = await adminDb.collection("usuarios").doc(uid).get();
    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const autorNome = userData.nome || userData.email || "Analista";
    const autorEmail = userData.email || "";

    const contentTypeHeader = request.headers.get("content-type") || "";
    let texto = "";
    let replyTo = null;
    let marco = null;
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
            { code: "INVALID_INPUT", error: "Payload do checkpoint inválido." },
            { status: 400 }
          );
        }
      }

      texto = typeof parsed.texto === "string" ? parsed.texto.trim() : "";
      replyTo = parsed.replyTo || null;
      marco = parsed.marco || null;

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
      marco = body?.marco || null;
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
            "Digite uma mensagem, anexe um arquivo ou grave/envie um áudio para registrar o checkpoint.",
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

    // Upload de imagens, arquivos gerais e áudio para o Firebase Storage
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
            autorNome: String(replyTo.autorNome || "Analista"),
            texto: String(replyTo.texto || ""),
            temImagem: Boolean(replyTo.temImagem),
            temArquivo: Boolean(replyTo.temArquivo),
            temAudio: Boolean(replyTo.temAudio),
          }
        : null;

    const sanitizedMarco =
      marco &&
      typeof marco === "object" &&
      typeof marco.titulo === "string" &&
      marco.titulo.trim()
        ? {
            titulo: marco.titulo.trim(),
            cor: marco.cor || "amber",
          }
        : null;

    const agora = Timestamp.now();
    const userRole = String(userData.role || auth.access.role || "operador").toLowerCase();
    const autorOrigem =
      userRole === "cliente" || Boolean(userData.clienteId)
        ? "cliente"
        : userRole === "externo" || userRole === "terceiro"
        ? "externo"
        : "interno";

    const checkpointData = {
      texto,
      autorUid: uid,
      autorNome,
      autorEmail,
      autorRole: auth.access.role || "operador",
      autorOrigem,
      autorCargo: userData.cargo || "",
      autorTimeCliente: userData.timeCliente || "",
      imagens: imagensSalvas,
      arquivos: arquivosSalvos,
      audio: audioSalvo,
      replyTo: sanitizedReplyTo,
      marco: sanitizedMarco,
      criadoEm: agora,
    };

    const ticketRef = adminDb.collection("tickets").doc(ticketId);
    const checkpointRef = await ticketRef
      .collection("checkpoints")
      .add(checkpointData);

    // Atualiza a data de última atualização do ticket (e vincula o analista caso ainda não haja tratadoPorUid)
    const ticketSnap = await ticketRef.get();
    const ticketData = ticketSnap.exists ? ticketSnap.data() || {} : {};
    const ticketUpdate = {
      ultimaAtualizacao: agora,
      atualizadoEm: agora,
    };
    if (!ticketData.tratadoPorUid) {
      ticketUpdate.tratadoPorUid = uid;
      ticketUpdate.tratadoPorNome = autorNome;
    }
    if (
      !ticketData.statusTicket ||
      ticketData.statusTicket === "pendente" ||
      ticketData.statusTicket === "aberto"
    ) {
      let trilhaStatusModelo = { ativa: false, etapas: [] };
      if (ticketData.solicitacaoId) {
        const solicSnap = await adminDb
          .collection("config_solicitacoes")
          .doc(ticketData.solicitacaoId)
          .get();
        if (solicSnap.exists) {
          trilhaStatusModelo = sanitizeTrilhaStatus(
            solicSnap.data()?.trilhaStatus
          );
        }
      }

      const trilhaState = computeTicketTrilhaState({
        trilhaStatus: trilhaStatusModelo,
        ticket: ticketData,
      });

      if (trilhaState.autoPromoteOnAssume) {
        const { etapa, opcao } = trilhaState.autoPromoteOnAssume;
        if (trilhaState.isPersonalizada) {
          ticketUpdate.statusTicket = opcao.statusMacro;
          ticketUpdate.status = opcao.statusMacro;
          ticketUpdate.substatusId = opcao.id;
          ticketUpdate.substatusNome = opcao.nome;
          ticketUpdate.substatusCor = opcao.cor;
          ticketUpdate.substatusEtapaId = etapa.id;
        } else {
          const nextVal = opcao.ticketStatusValue || "em tratativa";
          ticketUpdate.statusTicket = nextVal;
          ticketUpdate.status = nextVal;
        }
      }
    }

    await ticketRef.update(ticketUpdate);

    await auditLog("ticket_checkpoint_criado", {
      ip,
      criadoPorUid: uid,
      ticketId,
      checkpointId: checkpointRef.id,
      qtdImagens: imagensSalvas.length,
      temAudio: Boolean(audioSalvo),
      temMarco: Boolean(sanitizedMarco),
    });

    return NextResponse.json(
      {
        success: true,
        checkpoint: {
          id: checkpointRef.id,
          ...checkpointData,
          criadoEm: agora.toDate().toISOString(),
        },
        ticketStatusUpdate: {
          tratadoPorUid: ticketUpdate.tratadoPorUid ?? undefined,
          tratadoPorNome: ticketUpdate.tratadoPorNome ?? undefined,
          statusTicket: ticketUpdate.statusTicket ?? undefined,
          substatusId: ticketUpdate.substatusId ?? undefined,
          substatusNome: ticketUpdate.substatusNome ?? undefined,
          substatusCor: ticketUpdate.substatusCor ?? undefined,
          substatusEtapaId: ticketUpdate.substatusEtapaId ?? undefined,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[TICKET_CHAT_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível enviar o checkpoint no chat.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/tickets/interno/tratativas/[id]/chat -> Cria, atualiza ou remove um Marco em um checkpoint específico
export async function PATCH(request, context) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "tickets-interno-tratativas",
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

    const body = await request.json();
    const { checkpointId, marco } = body ?? {};

    if (!ticketId || !checkpointId || typeof checkpointId !== "string") {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificadores do ticket e do checkpoint são obrigatórios.",
        },
        { status: 400 }
      );
    }

    const sanitizedMarco =
      marco &&
      typeof marco === "object" &&
      typeof marco.titulo === "string" &&
      marco.titulo.trim()
        ? {
            titulo: marco.titulo.trim(),
            cor: marco.cor || "amber",
          }
        : null;

    await adminDb
      .collection("tickets")
      .doc(ticketId)
      .collection("checkpoints")
      .doc(checkpointId.trim())
      .update({
        marco: sanitizedMarco,
      });

    await auditLog("ticket_checkpoint_marco_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      ticketId,
      checkpointId: checkpointId.trim(),
      marco: sanitizedMarco,
    });

    return NextResponse.json({
      success: true,
      marco: sanitizedMarco,
    });
  } catch (error) {
    console.error("[TICKET_CHAT_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar o marco do checkpoint.",
      },
      { status: 500 }
    );
  }
}
