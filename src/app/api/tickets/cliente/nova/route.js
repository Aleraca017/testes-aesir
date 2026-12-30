import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, adminStorage, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const MAX_FILES_PER_TICKET = 10;
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB por arquivo

function sanitizeFileName(name) {
  if (typeof name !== "string" || !name.trim()) return "anexo";
  return name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");
}

async function uploadAnexosParaStorage({ files, clienteId, ticketId }) {
  if (!Array.isArray(files) || files.length === 0) return [];
  if (!adminStorage) {
    throw new Error("STORAGE_UNAVAILABLE");
  }

  const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim();
  const bucket = bucketName
    ? adminStorage.bucket(bucketName)
    : adminStorage.bucket();

  const uploaded = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!file || typeof file.arrayBuffer !== "function" || file.size <= 0) {
      continue;
    }

    const safeName = sanitizeFileName(file.name);
    const storagePath = `tickets/${clienteId}/${ticketId}/${Date.now()}_${i + 1}_${safeName}`;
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
          clienteId,
          originalName: file.name || safeName,
        },
      },
    });

    const encodedPath = encodeURIComponent(storagePath);
    const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;

    uploaded.push({
      nome: file.name || safeName,
      tamanho: file.size,
      tipo: contentType,
      storagePath,
      url,
    });
  }

  return uploaded;
}

/**
 * Notifica o fluxo do Power Automate (URL_POWER_AUTOMATE_TICKETS) sobre a criação/atualização do ticket.
 * Executado em melhor esforço no servidor para não bloquear a gravação no Firestore.
 */
async function notificarPowerAutomateTicket(ticket) {
  const webhookUrl = process.env.URL_POWER_AUTOMATE_TICKETS?.trim();
  if (!webhookUrl) {
    console.warn(
      "[TICKETS_WEBHOOK] URL_POWER_AUTOMATE_TICKETS não configurada."
    );
    return { sent: false, reason: "missing_url" };
  }

  const tipoDeAmbiente = process.env.AMBIENT_DEFAULT?.trim() || "";

  const payload = {
    tipoDeAmbiente,
    ticketId: ticket?.id || "",
    protocolo: ticket?.protocolo || "",
    titulo: ticket?.titulo || "",
    status: ticket?.status || "aberto",
    clienteId: ticket?.clienteId || "",
    clienteNome: ticket?.clienteNome || "",
    clienteCor: ticket?.clienteCor || "",
    timeCliente: ticket?.timeCliente || "",
    solicitacaoId: ticket?.solicitacaoId || "",
    solicitacaoNome: ticket?.solicitacaoNome || "",
    slaHoras: typeof ticket?.slaHoras === "number" ? ticket.slaHoras : 24,
    valor: typeof ticket?.valor === "number" ? ticket.valor : 0,
    uenId: ticket?.uenId || "",
    uenNome: ticket?.uenNome || "",
    diretoriaId: ticket?.diretoriaId || "",
    diretoriaNome: ticket?.diretoriaNome || "",
    estadoCidade: ticket?.estadoCidade || null,
    respostas: Array.isArray(ticket?.respostas) ? ticket.respostas : [],
    anexos: Array.isArray(ticket?.anexos) ? ticket.anexos : [],
    resourcesAtivos: ticket?.resourcesAtivos || {},
    criadoPorUid: ticket?.criadoPorUid || "",
    criadoPorNome: ticket?.criadoPorNome || "",
    criadoPorEmail: ticket?.criadoPorEmail || "",
    criadoEm: ticket?.criadoEm || "",
  };

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.error(
        "[TICKETS_WEBHOOK] Falha HTTP ao acionar Power Automate:",
        response.status
      );
      return { sent: false, status: response.status };
    }

    return { sent: true, status: response.status };
  } catch (error) {
    console.error(
      "[TICKETS_WEBHOOK] Erro ao acionar Power Automate:",
      error?.name || error?.message
    );
    return { sent: false, reason: "request_error" };
  }
}

function resolveSolicitacoesPermitidasParaTime({
  clienteData,
  solicitacoesMap,
  timeContexto,
  isFullAccess,
}) {
  const tiposPermitidos =
    clienteData?.tiposPermitidos &&
    typeof clienteData.tiposPermitidos === "object"
      ? clienteData.tiposPermitidos
      : {};
  const clienteTimes = Array.isArray(clienteData?.times)
    ? clienteData.times
    : [];
  const temTimesNoCliente = clienteTimes.length > 0;

  const result = [];

  for (const [solicId, config] of Object.entries(tiposPermitidos)) {
    const modelo = solicitacoesMap.get(solicId);
    if (!modelo) continue;

    const timesAutorizadosNaSolic = Array.isArray(config?.times)
      ? config.times.filter((t) => clienteTimes.includes(t))
      : [];

    if (temTimesNoCliente && timeContexto && !isFullAccess) {
      if (
        timesAutorizadosNaSolic.length > 0 &&
        !timesAutorizadosNaSolic.includes(timeContexto)
      ) {
        continue;
      }
    }

    result.push({
      id: modelo.id,
      nome: modelo.nome || "Solicitação",
      descricao: modelo.descricao || "",
      sla:
        typeof config?.sla === "number"
          ? config.sla
          : typeof modelo.slaPadrao === "number"
          ? modelo.slaPadrao
          : 24,
      valor:
        typeof config?.valor === "number"
          ? config.valor
          : typeof modelo.valorPadrao === "number"
          ? modelo.valorPadrao
          : 0,
      uenId: config?.uenId || clienteData?.uenResponsavelId || "",
      timesAutorizados: timesAutorizadosNaSolic,
      perguntas: Array.isArray(modelo.perguntas) ? modelo.perguntas : [],
      tiposConclusao: Array.isArray(modelo.tiposConclusao)
        ? modelo.tiposConclusao
        : [],
      resources: modelo.resources || {
        mapaInterativo: false,
        yggdrasil: false,
        checklistInicial: false,
        estadoCidade: false,
      },
    });
  }

  result.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return result;
}

// GET /api/tickets/cliente/nova -> Carrega contexto do usuário logado, cliente vinculado, times e solicitações permitidas por time
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "tickets-cliente-nova", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados (db interno) indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope")?.trim() || "";
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";
    const querySolicitacaoId = searchParams.get("solicitacaoId")?.trim() || "";

    const uid = auth.access.uid;
    const userSnap = await getUsuarioDocSnapshot(uid, { role: auth.access.role });
    const userData = userSnap?.exists ? userSnap.data() || {} : {};

    const userClienteId =
      typeof userData.clienteId === "string" && userData.clienteId.trim()
        ? userData.clienteId.trim()
        : null;
    const userTimeCliente =
      typeof userData.timeCliente === "string" && userData.timeCliente.trim()
        ? userData.timeCliente.trim()
        : null;

    const isInternoOuAdmin = !userClienteId || auth.access.isAdmin;

    // Escopo 1: Busca de clientes disponíveis apenas quando um operador interno/admin clica no select de cliente
    if (scope === "clientes") {
      if (!isInternoOuAdmin) {
        return NextResponse.json({ clientesDisponiveis: [] });
      }
      const clientesSnap = await adminDb.collection("clientes").get();
      const clientesDisponiveis = [];
      clientesSnap.forEach((doc) => {
        const cData = doc.data();
        clientesDisponiveis.push({
          id: doc.id,
          nome: cData.nome || "Cliente",
          corSistema: cData.corSistema || "#3b82f6",
          times: Array.isArray(cData.times) ? cData.times : [],
        });
      });
      clientesDisponiveis.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ clientesDisponiveis });
    }

    const activeClienteId = userClienteId || queryClienteId || null;

    if (!activeClienteId) {
      return NextResponse.json({
        usuario: {
          uid,
          nome: userData.nome || "",
          email: userData.email || "",
          role: auth.access.role,
          isAdmin: auth.access.isAdmin,
          clienteId: null,
          timeCliente: null,
        },
        cliente: null,
        solicitacoesPermitidas: [],
        solicitacoesPorTime: {},
      });
    }

    const clienteSnap = await adminDb
      .collection("clientes")
      .doc(activeClienteId)
      .get();

    if (!clienteSnap.exists) {
      return NextResponse.json({
        usuario: {
          uid,
          nome: userData.nome || "",
          email: userData.email || "",
          role: auth.access.role,
          isAdmin: auth.access.isAdmin,
          clienteId: userClienteId,
          timeCliente: userTimeCliente,
        },
        cliente: null,
        solicitacoesPermitidas: [],
        solicitacoesPorTime: {},
      });
    }

    const clienteData = clienteSnap.data() || {};
    const clienteTimes = Array.isArray(clienteData.times)
      ? clienteData.times
      : [];
    const tiposPermitidosObj =
      clienteData.tiposPermitidos &&
      typeof clienteData.tiposPermitidos === "object"
        ? clienteData.tiposPermitidos
        : {};
    const solicIdsPermitidos = Object.keys(tiposPermitidosObj);

    // Escopo 2: Busca individual de UMA solicitação apenas quando o usuário seleciona ela para preencher
    if (scope === "detalhe_solicitacao" && querySolicitacaoId) {
      const configNoCliente = tiposPermitidosObj[querySolicitacaoId];
      if (!configNoCliente) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Esta solicitação não está permitida para este cliente.",
          },
          { status: 403 }
        );
      }

      const solicDoc = await adminDb
        .collection("config_solicitacoes")
        .doc(querySolicitacaoId)
        .get();
      if (!solicDoc.exists) {
        return NextResponse.json(
          {
            code: "NOT_FOUND",
            error: "Configuração da solicitação não encontrada.",
          },
          { status: 404 }
        );
      }

      const modelo = solicDoc.data() || {};
      return NextResponse.json({
        solicitacao: {
          id: solicDoc.id,
          nome: modelo.nome || configNoCliente.nome || "Solicitação",
          descricao: modelo.descricao || "",
          sla:
            typeof configNoCliente.sla === "number"
              ? configNoCliente.sla
              : typeof modelo.slaPadrao === "number"
              ? modelo.slaPadrao
              : 24,
          valor:
            typeof configNoCliente.valor === "number"
              ? configNoCliente.valor
              : typeof modelo.valorPadrao === "number"
              ? modelo.valorPadrao
              : 0,
          uenId: configNoCliente.uenId || clienteData.uenResponsavelId || "",
          perguntas: Array.isArray(modelo.perguntas) ? modelo.perguntas : [],
          tiposConclusao: Array.isArray(modelo.tiposConclusao)
            ? modelo.tiposConclusao
            : [],
          resources: modelo.resources || {
            mapaInterativo: false,
            yggdrasil: false,
            checklistInicial: false,
            estadoCidade: false,
          },
        },
      });
    }

    // Escopo 3: Busca a lista de nomes de solicitações permitidas apenas quando o usuário clica no select de Tipo de Solicitação
    if (scope === "solicitacoes") {
      const solicitacoesMap = new Map();
      if (solicIdsPermitidos.length > 0) {
        const refs = solicIdsPermitidos.map((id) =>
          adminDb.collection("config_solicitacoes").doc(id)
        );
        const snaps = await adminDb.getAll(...refs);
        snaps.forEach((doc) => {
          if (doc.exists) {
            solicitacoesMap.set(doc.id, { id: doc.id, ...doc.data() });
          }
        });
      }

      const effectiveUserTime =
        userClienteId === activeClienteId && userTimeCliente
          ? userTimeCliente
          : clienteTimes.length === 1
          ? clienteTimes[0]
          : null;

      const isRestrictedToSingleTime =
        Boolean(userClienteId) &&
        clienteTimes.length > 0 &&
        Boolean(effectiveUserTime);

      const solicitacoesPermitidas = resolveSolicitacoesPermitidasParaTime({
        clienteData,
        solicitacoesMap,
        timeContexto: effectiveUserTime,
        isFullAccess: !isRestrictedToSingleTime,
      });

      const solicitacoesPorTime = {};
      if (clienteTimes.length > 0) {
        const timesParaMontar = isRestrictedToSingleTime
          ? [effectiveUserTime]
          : clienteTimes;

        for (const tNome of timesParaMontar) {
          solicitacoesPorTime[tNome] = resolveSolicitacoesPermitidasParaTime({
            clienteData,
            solicitacoesMap,
            timeContexto: tNome,
            isFullAccess: false,
          });
        }
      }

      return NextResponse.json({
        solicitacoesPermitidas,
        solicitacoesPorTime,
      });
    }

    // Carregamento inicial da página: busca APENAS o usuário e o documento do cliente vinculado (ZERO leituras em config_solicitacoes)
    const effectiveUserTime =
      userClienteId === activeClienteId && userTimeCliente
        ? userTimeCliente
        : clienteTimes.length === 1
        ? clienteTimes[0]
        : null;

    return NextResponse.json({
      usuario: {
        uid,
        nome: userData.nome || "",
        email: userData.email || "",
        role: auth.access.role,
        isAdmin: auth.access.isAdmin,
        clienteId: userClienteId,
        timeCliente: effectiveUserTime,
      },
      cliente: {
        id: clienteSnap.id,
        nome: clienteData.nome || "",
        corSistema: clienteData.corSistema || "#3b82f6",
        uenResponsavelId: clienteData.uenResponsavelId || "",
        times: clienteTimes,
        visibilidadeTimes: clienteData.visibilidadeTimes || {},
        modulosContratados: clienteData.modulosContratados || {},
      },
    });
  } catch (error) {
    console.error("[TICKETS_CLIENTE_NOVA_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar solicitações permitidas do cliente.",
      },
      { status: 500 }
    );
  }
}

// POST /api/tickets/cliente/nova -> Salva o novo ticket no db 'interno' na coleção 'tickets'
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "tickets-cliente-nova", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados (db interno) indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const contentTypeHeader = request.headers.get("content-type") || "";
    let bodyClienteId;
    let bodyTimeCliente;
    let solicitacaoId;
    let titulo;
    let respostas;
    let estadoCidade;
    let anexosFiles = [];

    if (contentTypeHeader.includes("multipart/form-data")) {
      const formData = await request.formData();
      const rawPayload = formData.get("payload");
      let parsedPayload = {};
      if (typeof rawPayload === "string" && rawPayload.trim()) {
        try {
          parsedPayload = JSON.parse(rawPayload);
        } catch {
          return NextResponse.json(
            {
              code: "INVALID_INPUT",
              title: "Dados inválidos",
              error: "Não foi possível processar os dados do formulário.",
            },
            { status: 400 }
          );
        }
      }

      bodyClienteId = parsedPayload.clienteId;
      bodyTimeCliente = parsedPayload.timeCliente;
      solicitacaoId = parsedPayload.solicitacaoId;
      titulo = parsedPayload.titulo;
      respostas = parsedPayload.respostas;
      estadoCidade = parsedPayload.estadoCidade;

      const rawFiles = formData.getAll("anexos");
      anexosFiles = rawFiles.filter(
        (f) => f && typeof f === "object" && typeof f.arrayBuffer === "function" && f.size > 0
      );
    } else {
      const body = await request.json();
      bodyClienteId = body?.clienteId;
      bodyTimeCliente = body?.timeCliente;
      solicitacaoId = body?.solicitacaoId;
      titulo = body?.titulo;
      respostas = body?.respostas;
      estadoCidade = body?.estadoCidade;
    }

    if (anexosFiles.length > MAX_FILES_PER_TICKET) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Limite de anexos excedido",
          error: `Você pode anexar no máximo ${MAX_FILES_PER_TICKET} arquivos por solicitação.`,
        },
        { status: 400 }
      );
    }

    for (const file of anexosFiles) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Arquivo muito grande",
            error: `O arquivo "${file.name}" excede o tamanho máximo permitido de 15 MB.`,
          },
          { status: 400 }
        );
      }
    }

    if (!solicitacaoId || typeof solicitacaoId !== "string") {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Tipo de solicitação obrigatório",
          error: "Selecione o tipo de solicitação que deseja abrir.",
        },
        { status: 400 }
      );
    }

    const normalizedTitulo =
      typeof titulo === "string" ? titulo.trim() : "";
    if (!normalizedTitulo) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Título obrigatório",
          error:
            "Informe o título da solicitação com os dados básicos para identificação dos analistas.",
        },
        { status: 400 }
      );
    }

    const uid = auth.access.uid;
    const userSnap = await getUsuarioDocSnapshot(uid, { role: auth.access.role });
    const userData = userSnap?.exists ? userSnap.data() || {} : {};

    const userClienteId =
      typeof userData.clienteId === "string" && userData.clienteId.trim()
        ? userData.clienteId.trim()
        : null;
    const userTimeCliente =
      typeof userData.timeCliente === "string" && userData.timeCliente.trim()
        ? userData.timeCliente.trim()
        : null;

    const targetClienteId =
      userClienteId ||
      (typeof bodyClienteId === "string" && bodyClienteId.trim()
        ? bodyClienteId.trim()
        : null);

    if (!targetClienteId) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Cliente não identificado",
          error:
            "Seu usuário não possui um cliente vinculado para abrir solicitações.",
        },
        { status: 400 }
      );
    }

    const [clienteSnap, solicSnap] = await Promise.all([
      adminDb.collection("clientes").doc(targetClienteId).get(),
      adminDb.collection("config_solicitacoes").doc(solicitacaoId.trim()).get(),
    ]);

    if (!clienteSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          title: "Cliente não encontrado",
          error: "O cliente vinculado não foi encontrado no sistema.",
        },
        { status: 404 }
      );
    }

    if (!solicSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          title: "Solicitação não encontrada",
          error: "O modelo de solicitação selecionado não existe.",
        },
        { status: 404 }
      );
    }

    const clienteData = clienteSnap.data() || {};
    const solicData = solicSnap.data() || {};
    const tiposPermitidos =
      clienteData.tiposPermitidos &&
      typeof clienteData.tiposPermitidos === "object"
        ? clienteData.tiposPermitidos
        : {};

    // 1. Garante que a solicitação seja permitida para este cliente
    const configNoCliente = tiposPermitidos[solicSnap.id];
    if (!configNoCliente) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          title: "Solicitação não permitida",
          error:
            "Este tipo de solicitação não está habilitado para o seu cliente.",
        },
        { status: 403 }
      );
    }

    const clienteTimes = Array.isArray(clienteData.times)
      ? clienteData.times
      : [];
    const timesAutorizadosSolic = Array.isArray(configNoCliente.times)
      ? configNoCliente.times.filter((t) => clienteTimes.includes(t))
      : [];

    // 2. Resolve e valida o time da solicitação quando o cliente possui times
    let resolvedTime = null;
    if (clienteTimes.length > 0) {
      if (userClienteId && userTimeCliente) {
        resolvedTime = userTimeCliente;
      } else if (
        typeof bodyTimeCliente === "string" &&
        clienteTimes.includes(bodyTimeCliente.trim())
      ) {
        resolvedTime = bodyTimeCliente.trim();
      } else if (clienteTimes.length === 1) {
        resolvedTime = clienteTimes[0];
      }

      if (clienteTimes.length > 1 && !resolvedTime) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Time não selecionado",
            error:
              "Selecione o time responsável pela abertura desta solicitação.",
          },
          { status: 400 }
        );
      }

      if (
        timesAutorizadosSolic.length > 0 &&
        resolvedTime &&
        !timesAutorizadosSolic.includes(resolvedTime)
      ) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            title: "Time não autorizado",
            error: `O time "${resolvedTime}" não tem permissão para abrir o tipo de solicitação "${solicData.nome}".`,
          },
          { status: 403 }
        );
      }
    }

    // 3. Valida perguntas obrigatórias do modelo de solicitação
    const perguntasModelo = Array.isArray(solicData.perguntas)
      ? solicData.perguntas
      : [];
    const respostasInput =
      respostas && typeof respostas === "object" ? respostas : {};

    const respostasEstruturadas = [];
    for (let i = 0; i < perguntasModelo.length; i++) {
      const p = perguntasModelo[i];
      const rawVal = respostasInput[i] ?? respostasInput[p.titulo] ?? "";
      const valorLimpo = typeof rawVal === "string" ? rawVal.trim() : "";

      if (p.obrigatorio && !valorLimpo) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Campo obrigatório",
            error: `Responda a pergunta obrigatória: "${p.titulo}".`,
          },
          { status: 400 }
        );
      }

      respostasEstruturadas.push({
        ordem: i + 1,
        titulo: p.titulo,
        tipoResposta: p.tipoResposta || "texto_curto",
        obrigatorio: Boolean(p.obrigatorio),
        resposta: valorLimpo,
      });
    }

    // 4. Valida resource Estado e Cidade caso esteja ativo no modelo de solicitação
    const resourcesModelo = solicData.resources || {};
    let resolvedEstadoCidade = null;
    if (resourcesModelo.estadoCidade) {
      const uf =
        typeof estadoCidade?.uf === "string"
          ? estadoCidade.uf.trim().toUpperCase()
          : "";
      const cidade =
        typeof estadoCidade?.cidade === "string"
          ? estadoCidade.cidade.trim()
          : "";

      if (!uf || !cidade) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Localização obrigatória",
            error:
              "Selecione o Estado (UF) e a Cidade para este tipo de solicitação.",
          },
          { status: 400 }
        );
      }
      resolvedEstadoCidade = { uf, cidade };
    }

    const criadoEm = Timestamp.now();
    const protocolo = `TK-${Date.now().toString(36).toUpperCase()}`;
    const slaHoras =
      typeof configNoCliente.sla === "number"
        ? configNoCliente.sla
        : typeof solicData.slaPadrao === "number"
        ? solicData.slaPadrao
        : 24;
    const valorTicket =
      typeof configNoCliente.valor === "number"
        ? configNoCliente.valor
        : typeof solicData.valorPadrao === "number"
        ? solicData.valorPadrao
        : 0;
    const uenIdTicket = (
      configNoCliente.uenId ||
      clienteData.uenResponsavelId ||
      ""
    ).trim();

    // Decodifica uenNome, diretoriaId e diretoriaNome a partir de uenIdTicket
    let uenNomeTicket = "";
    let diretoriaIdTicket = "";
    let diretoriaNomeTicket = "";

    if (uenIdTicket) {
      const uenSnap = await adminDb.collection("uens").doc(uenIdTicket).get();
      if (uenSnap.exists) {
        const uenData = uenSnap.data() || {};
        uenNomeTicket = uenData.nome || "";
        const rawDirId = (
          uenData.diretoriaID ||
          uenData.diretoriaId ||
          ""
        ).trim();
        if (rawDirId) {
          diretoriaIdTicket = rawDirId;
          const dirSnap = await adminDb
            .collection("diretorias")
            .doc(rawDirId)
            .get();
          if (dirSnap.exists) {
            diretoriaNomeTicket = dirSnap.data()?.nome || "";
          }
        }
      }
    }

    // Gera a referência do documento antecipadamente para organizar a pasta de anexos no Firebase Storage
    const docRef = adminDb.collection("tickets").doc();

    let anexosSalvos = [];
    if (anexosFiles.length > 0) {
      try {
        anexosSalvos = await uploadAnexosParaStorage({
          files: anexosFiles,
          clienteId: clienteSnap.id,
          ticketId: docRef.id,
        });
      } catch (storageErr) {
        console.error(
          "[TICKETS_STORAGE_UPLOAD]",
          storageErr?.code || storageErr?.message
        );
        return NextResponse.json(
          {
            code: "STORAGE_ERROR",
            title: "Erro ao enviar anexos",
            error:
              "Não foi possível armazenar os arquivos anexados no Firebase Storage.",
          },
          { status: 500 }
        );
      }
    }

    const ticketDoc = {
      protocolo,
      titulo: normalizedTitulo,
      clienteId: clienteSnap.id,
      clienteNome: clienteData.nome || "",
      clienteCor: clienteData.corSistema || "#3b82f6",
      timeCliente: resolvedTime,
      solicitacaoId: solicSnap.id,
      solicitacaoNome: solicData.nome || "",
      slaHoras,
      valor: valorTicket,
      uenId: uenIdTicket,
      uenNome: uenNomeTicket,
      diretoriaId: diretoriaIdTicket,
      diretoriaNome: diretoriaNomeTicket,
      status: "pendente",
      statusTicket: "pendente",
      statusConclusao: null,
      tratadoPor: [],
      tratadoPorUids: [],
      tratadoPorUid: null,
      tratadoPorNome: null,
      dataAbertura: criadoEm,
      ultimaAtualizacao: null,
      respostas: respostasEstruturadas,
      anexos: anexosSalvos,
      estadoCidade: resolvedEstadoCidade,
      resourcesAtivos: {
        mapaInterativo: Boolean(resourcesModelo.mapaInterativo),
        yggdrasil: Boolean(resourcesModelo.yggdrasil),
        checklistInicial: Boolean(resourcesModelo.checklistInicial),
        estadoCidade: Boolean(resourcesModelo.estadoCidade),
      },
      criadoPorUid: uid,
      criadoPorNome: userData.nome || "",
      criadoPorEmail: userData.email || "",
      criadoEm,
    };

    // Salva no db 'interno' (adminDb) na coleção 'tickets'
    await docRef.set(ticketDoc);

    const ticketResponsePayload = {
      id: docRef.id,
      ...ticketDoc,
      dataAbertura: criadoEm.toDate().toISOString(),
      criadoEm: criadoEm.toDate().toISOString(),
    };

    await notificarPowerAutomateTicket(ticketResponsePayload);

    await auditLog("ticket_solicitacao_criada", {
      ip,
      criadoPorUid: uid,
      ticketId: docRef.id,
      protocolo,
      titulo: normalizedTitulo,
      clienteId: clienteSnap.id,
      timeCliente: resolvedTime,
      solicitacaoId: solicSnap.id,
      solicitacaoNome: solicData.nome || "",
      uenId: uenIdTicket,
      uenNome: uenNomeTicket,
      diretoriaId: diretoriaIdTicket,
      diretoriaNome: diretoriaNomeTicket,
      qtdAnexos: anexosSalvos.length,
    });

    return NextResponse.json(
      {
        success: true,
        ticket: ticketResponsePayload,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[TICKETS_CLIENTE_NOVA_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao abrir solicitação",
        error: "Não foi possível registrar a sua solicitação no momento.",
      },
      { status: 500 }
    );
  }
}
