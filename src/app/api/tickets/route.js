import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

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

    // Se o cliente possui times configurados:
    // - Se estamos filtrando por um time específico (ou o usuário pertence a um time),
    //   verifica se a solicitação está autorizada para aquele time (ou se não restringiu times = liberada para todos).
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

// GET /api/tickets -> Carrega contexto do usuário logado, cliente vinculado, times, solicitações permitidas por time e lista de tickets visíveis
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "tickets", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";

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

    // Se o usuário não tem cliente fixo (é interno/adm) e ainda não escolheu um cliente, ou se pediu a lista de clientes disponíveis
    let clientesDisponiveis = [];
    if (isInternoOuAdmin) {
      const clientesSnap = await adminDb.collection("clientes").get();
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
    }

    const activeClienteId = userClienteId || queryClienteId || (clientesDisponiveis[0]?.id ?? null);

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
        clientesDisponiveis,
        cliente: null,
        solicitacoesPermitidas: [],
        solicitacoesPorTime: {},
        timesVisiveis: [],
        tickets: [],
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
        clientesDisponiveis,
        cliente: null,
        solicitacoesPermitidas: [],
        solicitacoesPorTime: {},
        timesVisiveis: [],
        tickets: [],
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

    // Busca apenas os documentos de config_solicitacoes que o cliente possui em tiposPermitidos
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

    // Se o cliente tem apenas 1 time, ou se o usuário já possui timeCliente definido
    const effectiveUserTime =
      userClienteId === activeClienteId && userTimeCliente
        ? userTimeCliente
        : clienteTimes.length === 1
        ? clienteTimes[0]
        : null;

    // Se o usuário pertence a um time específico (e não é admin/interno sem time fixo),
    // ele só pode abrir as solicitações do time dele.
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

    // Mapa de solicitações separadas por time (para visualização organizada por time)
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

    // Determina quais times o usuário logado pode VER na listagem de tickets (baseado em visibilidadeTimes do cliente)
    let timesVisiveis = [];
    if (clienteTimes.length > 0) {
      if (isRestrictedToSingleTime) {
        const rawVis = clienteData.visibilidadeTimes?.[effectiveUserTime];
        timesVisiveis = Array.isArray(rawVis) && rawVis.length > 0
          ? rawVis.filter((t) => clienteTimes.includes(t))
          : [effectiveUserTime];
        if (!timesVisiveis.includes(effectiveUserTime)) {
          timesVisiveis.unshift(effectiveUserTime);
        }
      } else {
        timesVisiveis = [...clienteTimes];
      }
    }

    // Busca os tickets abertos para este cliente
    const ticketsSnap = await adminDb
      .collection("tickets")
      .where("clienteId", "==", activeClienteId)
      .get();

    const tickets = [];
    ticketsSnap.forEach((doc) => {
      const tData = doc.data() || {};
      const ticketTime = tData.timeCliente || null;

      // Filtra visibilidade por time quando o usuário pertence a um time específico
      if (isRestrictedToSingleTime && clienteTimes.length > 1) {
        if (ticketTime && !timesVisiveis.includes(ticketTime)) {
          return;
        }
      }

      tickets.push({
        id: doc.id,
        protocolo: tData.protocolo || doc.id.slice(0, 8).toUpperCase(),
        clienteId: tData.clienteId || activeClienteId,
        clienteNome: tData.clienteNome || clienteData.nome || "",
        clienteCor: tData.clienteCor || clienteData.corSistema || "#3b82f6",
        timeCliente: ticketTime,
        solicitacaoId: tData.solicitacaoId || "",
        solicitacaoNome: tData.solicitacaoNome || "Solicitação",
        slaHoras: typeof tData.slaHoras === "number" ? tData.slaHoras : 24,
        valor: typeof tData.valor === "number" ? tData.valor : 0,
        uenId: tData.uenId || "",
        status: tData.status || "aberto",
        respostas: Array.isArray(tData.respostas) ? tData.respostas : [],
        estadoCidade: tData.estadoCidade || null,
        resourcesAtivos: tData.resourcesAtivos || {},
        criadoPorUid: tData.criadoPorUid || "",
        criadoPorNome: tData.criadoPorNome || "",
        criadoPorEmail: tData.criadoPorEmail || "",
        criadoEm: tData.criadoEm?.toDate
          ? tData.criadoEm.toDate().toISOString()
          : null,
      });
    });

    tickets.sort((a, b) => {
      const dA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const dB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return dB - dA;
    });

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
      clientesDisponiveis,
      cliente: {
        id: clienteSnap.id,
        nome: clienteData.nome || "",
        corSistema: clienteData.corSistema || "#3b82f6",
        uenResponsavelId: clienteData.uenResponsavelId || "",
        times: clienteTimes,
        visibilidadeTimes: clienteData.visibilidadeTimes || {},
        modulosContratados: clienteData.modulosContratados || {},
      },
      solicitacoesPermitidas,
      solicitacoesPorTime,
      timesVisiveis,
      tickets,
    });
  } catch (error) {
    console.error("[TICKETS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar dados e solicitações de tickets.",
      },
      { status: 500 }
    );
  }
}

// POST /api/tickets -> Abre uma nova solicitação (ticket) garantindo as regras de permissão do cliente e do time
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "tickets", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const {
      clienteId: bodyClienteId,
      timeCliente: bodyTimeCliente,
      solicitacaoId,
      respostas,
      estadoCidade,
    } = body ?? {};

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

    // Se o usuário é vinculado a um cliente, ele só pode abrir ticket para o próprio cliente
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
          error: "Seu usuário não possui um cliente vinculado para abrir solicitações.",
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

    // 1. Verifica se a solicitação é permitida para este cliente
    const configNoCliente = tiposPermitidos[solicSnap.id];
    if (!configNoCliente) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          title: "Solicitação não permitida",
          error: "Este tipo de solicitação não está habilitado para o seu cliente.",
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
            error: "Selecione o time responsável pela abertura desta solicitação.",
          },
          { status: 400 }
        );
      }

      // Se a solicitação restringe quais times podem abri-la, garante que o time seja autorizado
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
            error: "Selecione o Estado (UF) e a Cidade para este tipo de solicitação.",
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

    const ticketDoc = {
      protocolo,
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
      status: "aberto",
      respostas: respostasEstruturadas,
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

    const docRef = await adminDb.collection("tickets").add(ticketDoc);

    const ticketResponsePayload = {
      id: docRef.id,
      ...ticketDoc,
      criadoEm: criadoEm.toDate().toISOString(),
    };

    await notificarPowerAutomateTicket(ticketResponsePayload);

    await auditLog("ticket_solicitacao_criada", {
      ip,
      criadoPorUid: uid,
      ticketId: docRef.id,
      protocolo,
      clienteId: clienteSnap.id,
      timeCliente: resolvedTime,
      solicitacaoId: solicSnap.id,
      solicitacaoNome: solicData.nome || "",
      uenId: uenIdTicket,
      uenNome: uenNomeTicket,
      diretoriaId: diretoriaIdTicket,
      diretoriaNome: diretoriaNomeTicket,
    });

    return NextResponse.json(
      {
        success: true,
        ticket: ticketResponsePayload,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[TICKETS_POST]", error?.code || error?.message);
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
