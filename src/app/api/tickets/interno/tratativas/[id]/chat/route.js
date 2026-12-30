import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, adminStorage, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  PERMISSAO_ADMIN_TICKETS_GERAL,
  PERMISSAO_CONTROLAR_STATUS_SOLICITACOES,
  normalizeTicketAnalistas,
  hasAnyTicketAnalista,
  isUserInTicketAnalistas,
  buildAnalistasUpdateFields,
} from "@/lib/ticket-analistas";

const MAX_MEDIA_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const HEARTBEAT_INTERVAL_MS = 15000;
// Encerra e solicita reconexão limpa antes do limite máximo de 60 min do GCP Cloud Run
const MAX_STREAM_LIFETIME_MS = 55 * 60 * 1000;

function buildUltimaMensagemPreview({ texto, imagens, arquivos, audio }) {
  const clean = typeof texto === "string" ? texto.trim() : "";
  if (clean) {
    return clean.length > 180 ? `${clean.slice(0, 177)}...` : clean;
  }
  if (Array.isArray(imagens) && imagens.length > 0) {
    return imagens.length > 1 ? `[${imagens.length} imagens]` : "[Imagem]";
  }
  if (audio && audio.url) {
    return "[Áudio]";
  }
  if (Array.isArray(arquivos) && arquivos.length > 0) {
    return arquivos.length > 1
      ? `[${arquivos.length} arquivos]`
      : "[Arquivo]";
  }
  return "Nova mensagem recebida.";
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
  if (String(data?.tipo || "").toLowerCase() === "sistema") {
    return "sistema";
  }
  if (typeof data.autorOrigem === "string" && data.autorOrigem.trim()) {
    return data.autorOrigem.trim().toLowerCase();
  }
  const role = String(data.autorRole || "").toLowerCase();
  if (role === "sistema") {
    return "sistema";
  }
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
  const autorOrigem = inferAutorOrigem(data);
  return {
    id: doc.id,
    tipo: data.tipo || (autorOrigem === "sistema" ? "sistema" : "mensagem"),
    eventoTipo: data.eventoTipo || null,
    eventoMeta: data.eventoMeta || null,
    texto: data.texto || "",
    autorUid: data.autorUid || "",
    autorNome: data.autorNome || (autorOrigem === "sistema" ? "Sistema" : "Analista"),
    autorEmail: data.autorEmail || "",
    autorRole: data.autorRole || (autorOrigem === "sistema" ? "sistema" : "operador"),
    autorOrigem,
    autorCargo: data.autorCargo || "",
    autorTimeCliente: data.autorTimeCliente || "",
    imagens: Array.isArray(data.imagens) ? data.imagens : [],
    arquivos: Array.isArray(data.arquivos) ? data.arquivos : [],
    audio: data.audio || null,
    replyTo: data.replyTo || null,
    marco: data.marco || null,
    excluido: Boolean(data.excluido),
    excluidoEm: toIsoStringOrNull(data.excluidoEm),
    excluidoPorUid: data.excluidoPorUid || null,
    excluidoPorNome: data.excluidoPorNome || null,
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

  const canAdminTicket = hasPermission(
    auth.access,
    PERMISSAO_ADMIN_TICKETS_GERAL,
    { strict: true }
  );

  const encoder = new TextEncoder();
  let unsubscribe = null;
  let unsubscribeTicket = null;
  let heartbeatTimer = null;
  let lifetimeTimer = null;
  let isClosed = false;

  const stream = new ReadableStream({
    start(controller) {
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
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        if (unsubscribeTicket) {
          unsubscribeTicket();
          unsubscribeTicket = null;
        }
        try {
          controller.close();
        } catch {
          // já fechado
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

      // Flush imediato para abrir o canal sem buffering de proxy / Cloud Run
      try {
        controller.enqueue(encoder.encode(": stream-open\n\n"));
      } catch {
        cleanup();
        return;
      }

      const ticketDocRef = adminDb.collection("tickets").doc(ticketId);
      const collectionRef = ticketDocRef
        .collection("checkpoints")
        .orderBy("criadoEm", "asc");

      unsubscribe = collectionRef.onSnapshot(
        (snapshot) => {
          const checkpoints = [];
          snapshot.forEach((doc) => {
            const cp = mapCheckpointDoc(doc);
            if (!canAdminTicket && cp.excluido) return;
            checkpoints.push(cp);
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

      unsubscribeTicket = ticketDocRef.onSnapshot(
        (docSnap) => {
          if (!docSnap.exists) return;
          const data = docSnap.data() || {};
          const analistas = normalizeTicketAnalistas(data);
          const analistasFields = buildAnalistasUpdateFields(analistas);
          const rawCidade = data.cidade || data.estadoCidade?.cidade || "";
          const rawUf = data.uf || data.estadoCidade?.uf || "";
          const cidade = typeof rawCidade === "string" ? rawCidade.trim() : "";
          const uf =
            typeof rawUf === "string" ? rawUf.trim().toUpperCase() : "";
          const rawStatusTicket =
            typeof data.statusTicket === "string" && data.statusTicket.trim()
              ? data.statusTicket.trim()
              : typeof data.status === "string" && data.status.trim()
              ? data.status.trim()
              : "pendente";
          const rawStatusConclusao =
            typeof data.statusConclusao === "string" &&
            data.statusConclusao.trim()
              ? data.statusConclusao.trim()
              : typeof data["statusConclusão"] === "string" &&
                data["statusConclusão"].trim()
              ? data["statusConclusão"].trim()
              : null;

          sendEvent("ticket_meta", {
            ...analistasFields,
            titulo: data.titulo || "Sem título informado",
            clienteId: data.clienteId || "",
            clienteNome: data.clienteNome || "Cliente não informado",
            clienteCor: data.clienteCor || "#3b82f6",
            timeCliente: data.timeCliente || "",
            cidade,
            uf,
            cidadeUf: cidade && uf ? `${cidade} - ${uf}` : cidade || uf || "-",
            diretoriaId: data.diretoriaId || "",
            diretoriaNome: data.diretoriaNome || "",
            uenId: data.uenId || "",
            uenNome: data.uenNome || "",
            solicitacaoId: data.solicitacaoId || "",
            solicitacaoNome: data.solicitacaoNome || data.categoria || "Geral",
            categoria: data.solicitacaoNome || data.categoria || "Geral",
            dataAbertura:
              toIsoStringOrNull(data.dataAbertura) ||
              toIsoStringOrNull(data.criadoEm),
            respostas: Array.isArray(data.respostas) ? data.respostas : [],
            statusTicket: rawStatusTicket,
            substatusId: data.substatusId || null,
            substatusNome: data.substatusNome || null,
            substatusCor: data.substatusCor || null,
            substatusEtapaId: data.substatusEtapaId || null,
            statusAntesSuspensao: data.statusAntesSuspensao || null,
            substatusAntesSuspensao: data.substatusAntesSuspensao || null,
            statusConclusao: rawStatusConclusao,
            ultimaAtualizacao:
              toIsoStringOrNull(data.ultimaAtualizacao) ||
              toIsoStringOrNull(data.atualizadoEm),
          });
        },
        (err) => {
          console.error(
            "[TICKET_META_SSE_ERROR]",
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
      if (unsubscribe) unsubscribe();
      if (unsubscribeTicket) unsubscribeTicket();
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
    const ticketRef = adminDb.collection("tickets").doc(ticketId);
    const [ticketSnapPreview, userSnap] = await Promise.all([
      ticketRef.get(),
      adminDb.collection("usuarios").doc(uid).get(),
    ]);

    if (!ticketSnapPreview.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          error: "Solicitação não encontrada no banco de dados.",
        },
        { status: 404 }
      );
    }

    const ticketPreviewData = ticketSnapPreview.data() || {};
    const podeControlarStatusSolicitacoes = hasPermission(
      auth.access,
      PERMISSAO_CONTROLAR_STATUS_SOLICITACOES,
      { strict: true }
    );
    const usuarioJaAssumiu = isUserInTicketAnalistas(ticketPreviewData, uid);
    if (!usuarioJaAssumiu && !podeControlarStatusSolicitacoes) {
      const temAnalista = hasAnyTicketAnalista(ticketPreviewData);
      return NextResponse.json(
        {
          code: temAnalista ? "FORBIDDEN" : "ASSUME_REQUIRED",
          error: temAnalista
            ? "Apenas quem assumiu a tratativa ou possui a permissão controlar_status_solicitacoes pode enviar mensagens neste ticket."
            : "Assuma a tratativa do ticket antes de enviar mensagens no chat.",
        },
        { status: 403 }
      );
    }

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

    const checkpointRef = await ticketRef
      .collection("checkpoints")
      .add(checkpointData);

    // Atualiza a data de última atualização e prévia da última mensagem do ticket
    await adminDb.runTransaction(async (tx) => {
      const ticketSnap = await tx.get(ticketRef);
      if (!ticketSnap.exists) return;

      tx.update(ticketRef, {
        ultimaAtualizacao: agora,
        atualizadoEm: agora,
        ultimaMensagem: {
          id: checkpointRef.id,
          texto: buildUltimaMensagemPreview({
            texto,
            imagens: imagensSalvas,
            arquivos: arquivosSalvos,
            audio: audioSalvo,
          }),
          autorUid: uid,
          autorNome,
          autorOrigem,
          criadoEm: agora,
        },
      });
    });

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
    const { checkpointId, marco, restaurar } = body ?? {};

    if (!ticketId || !checkpointId || typeof checkpointId !== "string") {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificadores do ticket e do checkpoint são obrigatórios.",
        },
        { status: 400 }
      );
    }

    const cpRef = adminDb
      .collection("tickets")
      .doc(ticketId)
      .collection("checkpoints")
      .doc(checkpointId.trim());

    if (restaurar === true) {
      if (
        !hasPermission(auth.access, PERMISSAO_ADMIN_TICKETS_GERAL, {
          strict: true,
        })
      ) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Você não tem permissão para restaurar mensagens excluídas.",
          },
          { status: 403 }
        );
      }

      const cpSnap = await cpRef.get();
      if (!cpSnap.exists) {
        return NextResponse.json(
          { code: "NOT_FOUND", error: "Mensagem não encontrada." },
          { status: 404 }
        );
      }

      await cpRef.update({
        excluido: false,
        excluidoEm: null,
        excluidoPorUid: null,
        excluidoPorNome: null,
      });

      await auditLog("ticket_checkpoint_restaurado", {
        ip,
        restauradoPorUid: auth.access.uid,
        ticketId,
        checkpointId: checkpointId.trim(),
      });

      return NextResponse.json({
        success: true,
        checkpointId: checkpointId.trim(),
        excluido: false,
      });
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

    await cpRef.update({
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

// DELETE /api/tickets/interno/tratativas/[id]/chat -> Soft delete de mensagem (apenas admin_tickets_geral)
export async function DELETE(request, context) {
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
      acao: PERMISSAO_ADMIN_TICKETS_GERAL,
      strict: true,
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

    let checkpointId =
      new URL(request.url).searchParams.get("checkpointId")?.trim() || "";
    if (!checkpointId) {
      try {
        const body = await request.json();
        checkpointId =
          typeof body?.checkpointId === "string"
            ? body.checkpointId.trim()
            : "";
      } catch {
        // sem body JSON
      }
    }

    if (!ticketId || !checkpointId) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificadores do ticket e da mensagem são obrigatórios.",
        },
        { status: 400 }
      );
    }

    const uid = auth.access.uid;
    const cpRef = adminDb
      .collection("tickets")
      .doc(ticketId)
      .collection("checkpoints")
      .doc(checkpointId);

    const [cpSnap, userSnap] = await Promise.all([
      cpRef.get(),
      adminDb.collection("usuarios").doc(uid).get(),
    ]);

    if (!cpSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Mensagem não encontrada." },
        { status: 404 }
      );
    }

    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const userName = userData.nome || userData.email || "Administrador";
    const agora = Timestamp.now();

    await cpRef.update({
      excluido: true,
      excluidoEm: agora,
      excluidoPorUid: uid,
      excluidoPorNome: userName,
    });

    await auditLog("ticket_checkpoint_excluido", {
      ip,
      excluidoPorUid: uid,
      ticketId,
      checkpointId,
    });

    return NextResponse.json({
      success: true,
      checkpointId,
      excluido: true,
      excluidoEm: agora.toDate().toISOString(),
      excluidoPorUid: uid,
      excluidoPorNome: userName,
    });
  } catch (error) {
    console.error("[TICKET_CHAT_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível excluir a mensagem.",
      },
      { status: 500 }
    );
  }
}
