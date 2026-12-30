import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { normalizeUf } from "@/constants/brasil-ufs";
import {
  sanitizeTrilhaStatus,
  sanitizeTiposConclusaoSubstatus,
  computeTicketTrilhaState,
  resolveTicketStatusDisplay,
  getEffectiveTrilhaEtapas,
  findOptionInEtapas,
  normalizeGlobalStatus,
  isGlobalCancelledStatus,
  isGlobalConcluidoStatus,
  isGlobalSuspensoStatus,
  getTiposConclusaoForOption,
} from "@/lib/solicitacao-trilha";
import {
  PERMISSAO_ADMIN_TICKETS_GERAL,
  PERMISSAO_CONTROLAR_STATUS_SOLICITACOES,
  normalizeTicketAnalistas,
  hasAnyTicketAnalista,
  isUserInTicketAnalistas,
  addAnalistaToList,
  removeAnalistaFromList,
  buildAnalistasUpdateFields,
} from "@/lib/ticket-analistas";

function toIsoStringOrNull(val) {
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

function getAnalistaCompareKey(analista) {
  if (analista?.uid) return `uid:${analista.uid}`;
  const nome = typeof analista?.nome === "string" ? analista.nome.trim() : "";
  if (!nome) return "";
  return `nome:${nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")}`;
}

async function appendTicketSystemLogs(ticketRef, logs, baseTimestamp) {
  if (!ticketRef || !Array.isArray(logs) || logs.length === 0) return;
  const baseMs =
    typeof baseTimestamp?.toMillis === "function"
      ? baseTimestamp.toMillis()
      : Date.now();
  const checkpointsRef = ticketRef.collection("checkpoints");

  for (let i = 0; i < logs.length; i += 1) {
    const entry = logs[i];
    if (!entry || typeof entry.texto !== "string" || !entry.texto.trim()) {
      continue;
    }
    await checkpointsRef.add({
      tipo: "sistema",
      eventoTipo: entry.eventoTipo || "sistema",
      texto: entry.texto.trim(),
      eventoMeta: entry.eventoMeta || null,
      autorUid: entry.autorUid || "",
      autorNome: entry.autorNome || "Sistema",
      autorEmail: entry.autorEmail || "",
      autorRole: "sistema",
      autorOrigem: "sistema",
      autorCargo: "",
      autorTimeCliente: "",
      imagens: [],
      arquivos: [],
      audio: null,
      replyTo: null,
      marco: null,
      criadoEm: Timestamp.fromMillis(baseMs + i),
    });
  }
}

function buildTicketResponsePayload({
  ticketId,
  data,
  tiposConclusaoModelo,
  tiposConclusaoSubstatusModelo,
  trilhaStatusModelo,
  pagamentosCount = 0,
}) {
  const safeData = data || {};
  const rawCidade = safeData.cidade || safeData.estadoCidade?.cidade || "";
  const rawUf = safeData.uf || safeData.estadoCidade?.uf || "";
  const cidade = typeof rawCidade === "string" ? rawCidade.trim() : "";
  const uf = typeof rawUf === "string" ? rawUf.trim().toUpperCase() : "";

  const dataAberturaIso =
    toIsoStringOrNull(safeData.dataAbertura) ||
    toIsoStringOrNull(safeData.criadoEm);
  const ultimaAtualizacaoIso =
    toIsoStringOrNull(safeData.ultimaAtualizacao) ||
    toIsoStringOrNull(safeData.atualizadoEm);

  const rawStatusTicket =
    typeof safeData.statusTicket === "string" && safeData.statusTicket.trim()
      ? safeData.statusTicket.trim()
      : typeof safeData.status === "string" && safeData.status.trim()
      ? safeData.status.trim()
      : "pendente";

  const rawStatusConclusao =
    typeof safeData.statusConclusao === "string" &&
    safeData.statusConclusao.trim()
      ? safeData.statusConclusao.trim()
      : typeof safeData.statusConclusão === "string" &&
        safeData.statusConclusão.trim()
      ? safeData.statusConclusão.trim()
      : "";

  const analistas = normalizeTicketAnalistas(safeData);
  const analistasFields = buildAnalistasUpdateFields(analistas);

  return {
    id: ticketId,
    protocolo: safeData.protocolo || ticketId.slice(0, 8).toUpperCase(),
    titulo: safeData.titulo || "Sem título informado",
    clienteId: safeData.clienteId || "",
    clienteNome: safeData.clienteNome || "Cliente não informado",
    clienteCor: safeData.clienteCor || "#3b82f6",
    timeCliente: safeData.timeCliente || "",
    solicitacaoId: safeData.solicitacaoId || "",
    solicitacaoNome: safeData.solicitacaoNome || safeData.categoria || "Geral",
    categoria: safeData.solicitacaoNome || safeData.categoria || "Geral",
    cidade,
    uf,
    cidadeUf: cidade && uf ? `${cidade} - ${uf}` : cidade || uf || "-",
    ...analistasFields,
    dataAbertura: dataAberturaIso,
    ultimaAtualizacao: ultimaAtualizacaoIso,
    dataConclusao: toIsoStringOrNull(safeData.dataConclusao),
    dataCancelamento: toIsoStringOrNull(safeData.dataCancelamento),
    statusTicket: rawStatusTicket,
    substatusId: safeData.substatusId || null,
    substatusNome: safeData.substatusNome || null,
    substatusCor: safeData.substatusCor || null,
    substatusEtapaId: safeData.substatusEtapaId || null,
    statusAntesSuspensao: safeData.statusAntesSuspensao || null,
    substatusAntesSuspensao: safeData.substatusAntesSuspensao || null,
    statusConclusao: rawStatusConclusao || null,
    slaHoras: typeof safeData.slaHoras === "number" ? safeData.slaHoras : 24,
    valor: typeof safeData.valor === "number" ? safeData.valor : 0,
    uenId: safeData.uenId || "",
    uenNome: safeData.uenNome || "",
    diretoriaId: safeData.diretoriaId || "",
    diretoriaNome: safeData.diretoriaNome || "",
    criadoPorUid: safeData.criadoPorUid || "",
    criadoPorNome: safeData.criadoPorNome || "",
    criadoPorEmail: safeData.criadoPorEmail || "",
    respostas: Array.isArray(safeData.respostas) ? safeData.respostas : [],
    anexos: Array.isArray(safeData.anexos) ? safeData.anexos : [],
    resourcesAtivos: safeData.resourcesAtivos || {},
    blocoNotasInterno:
      typeof safeData.blocoNotasInterno === "string"
        ? safeData.blocoNotasInterno
        : "",
    tiposConclusaoModelo,
    tiposConclusaoSubstatusModelo,
    trilhaStatusModelo,
    pagamentoLiberado: Boolean(safeData.pagamentoLiberado),
    pagamentoLiberadoPorNome:
      typeof safeData.pagamentoLiberadoPorNome === "string"
        ? safeData.pagamentoLiberadoPorNome
        : null,
    pagamentoLiberadoEm: toIsoStringOrNull(safeData.pagamentoLiberadoEm),
    pagamentosCount,
  };
}

// GET /api/tickets/interno/tratativas/[id] -> Retorna os dados completos do ticket para a tela de tratativa
export async function GET(request, context) {
  try {
    const auth = await authorize({
      rota: "tickets-interno-tratativas",
      request,
    });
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

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket inválido." },
        { status: 400 }
      );
    }

    const podeAdminTicketsGeral = hasPermission(
      auth.access,
      PERMISSAO_ADMIN_TICKETS_GERAL,
      { strict: true }
    );
    const podeControlarStatusSolicitacoes = hasPermission(
      auth.access,
      PERMISSAO_CONTROLAR_STATUS_SOLICITACOES,
      { strict: true }
    );

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope")?.trim() || "";

    if (scope === "admin-opcoes") {
      if (!podeAdminTicketsGeral) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Você não tem permissão para editar dados de solicitações.",
          },
          { status: 403 }
        );
      }

      const [clientesSnap, diretoriasSnap, uensSnap, solicSnap, usersSnap] =
        await Promise.all([
          adminDb.collection("clientes").get(),
          adminDb.collection("diretorias").get(),
          adminDb.collection("uens").get(),
          adminDb.collection("config_solicitacoes").get(),
          adminDb.collection("usuarios").get(),
        ]);

      const clientes = [];
      clientesSnap.forEach((doc) => {
        const d = doc.data() || {};
        if (!d.nome) return;
        clientes.push({
          id: doc.id,
          nome: String(d.nome).trim(),
          corSistema: d.corSistema || "#3b82f6",
          times: Array.isArray(d.times)
            ? d.times
                .map((t) => (typeof t === "string" ? t.trim() : ""))
                .filter(Boolean)
            : [],
        });
      });
      clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      const diretorias = [];
      diretoriasSnap.forEach((doc) => {
        const d = doc.data() || {};
        if (!d.nome) return;
        diretorias.push({
          id: doc.id,
          nome: String(d.nome).trim(),
        });
      });
      diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      const uens = [];
      uensSnap.forEach((doc) => {
        const d = doc.data() || {};
        if (!d.nome) return;
        uens.push({
          id: doc.id,
          nome: String(d.nome).trim(),
          diretoriaId: String(d.diretoriaID || d.diretoriaId || "").trim(),
        });
      });
      uens.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      const categorias = [];
      solicSnap.forEach((doc) => {
        const d = doc.data() || {};
        if (!d.nome) return;
        const tiposConclusao = Array.isArray(d.tiposConclusao)
          ? d.tiposConclusao
          : [];
        const trilhaStatus = sanitizeTrilhaStatus(d.trilhaStatus);
        const tiposConclusaoSubstatus = sanitizeTiposConclusaoSubstatus(
          d.tiposConclusaoSubstatus,
          tiposConclusao,
          trilhaStatus
        );
        categorias.push({
          id: doc.id,
          nome: String(d.nome).trim(),
          tiposConclusao,
          trilhaStatus,
          tiposConclusaoSubstatus,
        });
      });
      categorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      const analistas = [];
      usersSnap.forEach((doc) => {
        const d = doc.data() || {};
        if (d.ativo === false) return;
        if (d.clienteId || d.role === "cliente" || d.tipoUsuario === "cliente") {
          return;
        }
        const nome =
          typeof d.nome === "string" && d.nome.trim()
            ? d.nome.trim()
            : typeof d.email === "string"
            ? d.email.trim()
            : "";
        if (!nome) return;
        analistas.push({
          uid: doc.id,
          nome,
          email: typeof d.email === "string" ? d.email.trim() : "",
        });
      });
      analistas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return NextResponse.json({
        clientes,
        diretorias,
        uens,
        categorias,
        analistas,
      });
    }

    const uid = auth.access.uid;
    const [ticketSnap, userSnap, pagamentosCountSnap] = await Promise.all([
      adminDb.collection("tickets").doc(ticketId).get(),
      adminDb.collection("usuarios").doc(uid).get(),
      adminDb
        .collection("pagamentos")
        .where("ticketId", "==", ticketId)
        .count()
        .get()
        .catch(() => null),
    ]);
    const pagamentosCount = pagamentosCountSnap?.data?.()?.count ?? 0;

    if (!ticketSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          error: "Solicitação não encontrada no banco de dados.",
        },
        { status: 404 }
      );
    }

    const data = ticketSnap.data() || {};
    const userData = userSnap.exists ? userSnap.data() || {} : {};

    // Busca tiposConclusao e trilhaStatus do modelo de solicitação (caso exista solicitacaoId)
    let tiposConclusaoModelo = [];
    let tiposConclusaoSubstatusModelo = {};
    let trilhaStatusModelo = { ativa: false, etapas: [] };
    if (data.solicitacaoId) {
      const solicSnap = await adminDb
        .collection("config_solicitacoes")
        .doc(data.solicitacaoId)
        .get();
      if (solicSnap.exists) {
        const sData = solicSnap.data() || {};
        tiposConclusaoModelo = Array.isArray(sData.tiposConclusao)
          ? sData.tiposConclusao
          : [];
        trilhaStatusModelo = sanitizeTrilhaStatus(sData.trilhaStatus);
        tiposConclusaoSubstatusModelo = sanitizeTiposConclusaoSubstatus(
          sData.tiposConclusaoSubstatus,
          tiposConclusaoModelo,
          trilhaStatusModelo
        );
      }
    }

    return NextResponse.json({
      ticket: buildTicketResponsePayload({
        ticketId: ticketSnap.id,
        data,
        tiposConclusaoModelo,
        tiposConclusaoSubstatusModelo,
        trilhaStatusModelo,
        pagamentosCount,
      }),
      usuario: {
        uid,
        nome: userData.nome || userData.email || "Analista",
        email: userData.email || "",
        role: auth.access.role,
        isAdmin: auth.access.isAdmin,
        podeAdminTicketsGeral,
        podeControlarStatusSolicitacoes,
        notificacoes: auth.access.notificacoes || {
          octadesk: false,
          tickets: false,
        },
      },
    });
  } catch (error) {
    console.error("[TICKET_DETALHE_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar os detalhes da solicitação.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/tickets/interno/tratativas/[id] -> Atualiza bloco de notas interno, status/substatus ou analista responsável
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
          error: "Serviço de banco de dados (db interno) indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket inválido." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const {
      blocoNotasInterno,
      statusTicket,
      substatusId,
      statusConclusao,
      assumirTratativa,
      sairTratativa,
      adminEdit,
    } = body ?? {};

    const uid = auth.access.uid;
    const ticketRef = adminDb.collection("tickets").doc(ticketId);
    const [ticketSnap, userSnap] = await Promise.all([
      ticketRef.get(),
      adminDb.collection("usuarios").doc(uid).get(),
    ]);

    if (!ticketSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          error: "Solicitação não encontrada no banco de dados.",
        },
        { status: 404 }
      );
    }

    const currentData = ticketSnap.data() || {};
    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const userName = userData.nome || userData.email || "Analista";

    // Carrega configuração do modelo de solicitação (trilhaStatus e tiposConclusao)
    let tiposConclusaoModelo = [];
    let tiposConclusaoSubstatusModelo = {};
    let trilhaStatusModelo = { ativa: false, etapas: [] };
    if (currentData.solicitacaoId) {
      const solicSnap = await adminDb
        .collection("config_solicitacoes")
        .doc(currentData.solicitacaoId)
        .get();
      if (solicSnap.exists) {
        const sData = solicSnap.data() || {};
        tiposConclusaoModelo = Array.isArray(sData.tiposConclusao)
          ? sData.tiposConclusao
          : [];
        trilhaStatusModelo = sanitizeTrilhaStatus(sData.trilhaStatus);
        tiposConclusaoSubstatusModelo = sanitizeTiposConclusaoSubstatus(
          sData.tiposConclusaoSubstatus,
          tiposConclusaoModelo,
          trilhaStatusModelo
        );
      }
    }

    const hasTiposConclusao = tiposConclusaoModelo.length > 0;
    const podeControlarStatusSolicitacoes = hasPermission(
      auth.access,
      PERMISSAO_CONTROLAR_STATUS_SOLICITACOES,
      { strict: true }
    );
    const usuarioJaAssumiu = isUserInTicketAnalistas(currentData, uid);
    const podeDarAndamento =
      usuarioJaAssumiu || podeControlarStatusSolicitacoes;
    const trilhaState = computeTicketTrilhaState({
      trilhaStatus: trilhaStatusModelo,
      ticket: currentData,
      canAct: podeDarAndamento,
    });

    const agora = Timestamp.now();
    const updatePayload = {
      ultimaAtualizacao: agora,
      atualizadoEm: agora,
    };

    if (typeof blocoNotasInterno === "string") {
      updatePayload.blocoNotasInterno = blocoNotasInterno;
    }

    if (adminEdit && typeof adminEdit === "object") {
      if (
        !hasPermission(auth.access, PERMISSAO_ADMIN_TICKETS_GERAL, {
          strict: true,
        })
      ) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Você não tem permissão para editar dados de solicitações.",
          },
          { status: 403 }
        );
      }

      const cleanClienteId =
        typeof adminEdit.clienteId === "string"
          ? adminEdit.clienteId.trim()
          : "";
      const cleanDiretoriaId =
        typeof adminEdit.diretoriaId === "string"
          ? adminEdit.diretoriaId.trim()
          : "";
      const cleanUenId =
        typeof adminEdit.uenId === "string" ? adminEdit.uenId.trim() : "";
      const cleanSolicitacaoId =
        typeof adminEdit.solicitacaoId === "string"
          ? adminEdit.solicitacaoId.trim()
          : "";
      const wantsAnalistas = Array.isArray(adminEdit.analistasUids);
      const uniqueAnalistasUids = wantsAnalistas
        ? Array.from(
            new Set(
              adminEdit.analistasUids
                .map((u) => (typeof u === "string" ? u.trim() : ""))
                .filter(Boolean)
            )
          )
        : [];

      const [
        clienteSnap,
        diretoriaSnap,
        uenSnap,
        novaSolicSnap,
        usuariosDocs,
        pagamentosCountSnap,
      ] = await Promise.all([
        adminEdit.clienteId !== undefined && cleanClienteId
          ? adminDb.collection("clientes").doc(cleanClienteId).get()
          : Promise.resolve(null),
        adminEdit.diretoriaId !== undefined && cleanDiretoriaId
          ? adminDb.collection("diretorias").doc(cleanDiretoriaId).get()
          : Promise.resolve(null),
        adminEdit.uenId !== undefined && cleanUenId
          ? adminDb.collection("uens").doc(cleanUenId).get()
          : Promise.resolve(null),
        adminEdit.solicitacaoId !== undefined && cleanSolicitacaoId
          ? adminDb
              .collection("config_solicitacoes")
              .doc(cleanSolicitacaoId)
              .get()
          : Promise.resolve(null),
        wantsAnalistas && uniqueAnalistasUids.length > 0
          ? Promise.all(
              uniqueAnalistasUids.map((aUid) =>
                adminDb.collection("usuarios").doc(aUid).get()
              )
            )
          : Promise.resolve([]),
        adminDb
          .collection("pagamentos")
          .where("ticketId", "==", ticketId)
          .count()
          .get()
          .catch(() => null),
      ]);
      const pagamentosCount = pagamentosCountSnap?.data?.()?.count ?? 0;

      const basePayload = {
        ultimaAtualizacao: agora,
        atualizadoEm: agora,
      };

      // Título
      if (adminEdit.titulo !== undefined) {
        const cleanTitulo =
          typeof adminEdit.titulo === "string" ? adminEdit.titulo.trim() : "";
        if (!cleanTitulo) {
          return NextResponse.json(
            {
              code: "INVALID_INPUT",
              error: "O título da solicitação não pode ficar vazio.",
            },
            { status: 400 }
          );
        }
        basePayload.titulo = cleanTitulo;
      }

      // Data de abertura
      if (adminEdit.dataAbertura !== undefined) {
        const rawDt =
          typeof adminEdit.dataAbertura === "string"
            ? adminEdit.dataAbertura.trim()
            : "";
        if (!rawDt) {
          return NextResponse.json(
            {
              code: "INVALID_INPUT",
              error: "Informe uma data de abertura válida.",
            },
            { status: 400 }
          );
        }
        const parsedDate = new Date(rawDt);
        if (isNaN(parsedDate.getTime())) {
          return NextResponse.json(
            {
              code: "INVALID_INPUT",
              error: "Formato de data de abertura inválido.",
            },
            { status: 400 }
          );
        }
        basePayload.dataAbertura = Timestamp.fromDate(parsedDate);
      }

      // Cliente
      if (adminEdit.clienteId !== undefined && cleanClienteId) {
        if (!clienteSnap || !clienteSnap.exists) {
          return NextResponse.json(
            { code: "NOT_FOUND", error: "Cliente selecionado não encontrado." },
            { status: 400 }
          );
        }
        const cData = clienteSnap.data() || {};
        basePayload.clienteId = clienteSnap.id;
        basePayload.clienteNome = String(cData.nome || "").trim();
        basePayload.clienteCor = cData.corSistema || "#3b82f6";
      }

      // Time do cliente
      if (adminEdit.timeCliente !== undefined) {
        basePayload.timeCliente =
          typeof adminEdit.timeCliente === "string"
            ? adminEdit.timeCliente.trim()
            : "";
      }

      // UF / Cidade
      if (adminEdit.uf !== undefined || adminEdit.cidade !== undefined) {
        const rawUfInput =
          adminEdit.uf !== undefined
            ? adminEdit.uf
            : currentData.uf || currentData.estadoCidade?.uf || "";
        const rawCidadeInput =
          adminEdit.cidade !== undefined
            ? adminEdit.cidade
            : currentData.cidade || currentData.estadoCidade?.cidade || "";
        const cleanUf = normalizeUf(
          typeof rawUfInput === "string" ? rawUfInput : ""
        );
        const cleanCidade =
          typeof rawCidadeInput === "string" ? rawCidadeInput.trim() : "";

        basePayload.uf = cleanUf;
        basePayload.cidade = cleanCidade;
        basePayload.estadoCidade =
          cleanUf || cleanCidade ? { uf: cleanUf, cidade: cleanCidade } : null;
      }

      // Diretoria
      if (adminEdit.diretoriaId !== undefined) {
        if (!cleanDiretoriaId) {
          basePayload.diretoriaId = "";
          basePayload.diretoriaNome = "";
        } else {
          if (!diretoriaSnap || !diretoriaSnap.exists) {
            return NextResponse.json(
              {
                code: "NOT_FOUND",
                error: "Diretoria selecionada não encontrada.",
              },
              { status: 400 }
            );
          }
          const dData = diretoriaSnap.data() || {};
          basePayload.diretoriaId = diretoriaSnap.id;
          basePayload.diretoriaNome = String(dData.nome || "").trim();
        }
      }

      // UEN
      if (adminEdit.uenId !== undefined) {
        if (!cleanUenId) {
          basePayload.uenId = "";
          basePayload.uenNome = "";
        } else {
          if (!uenSnap || !uenSnap.exists) {
            return NextResponse.json(
              { code: "NOT_FOUND", error: "UEN selecionada não encontrada." },
              { status: 400 }
            );
          }
          const uData = uenSnap.data() || {};
          basePayload.uenId = uenSnap.id;
          basePayload.uenNome = String(uData.nome || "").trim();
        }
      }

      // Categoria / Solicitação
      let targetTiposConclusao = tiposConclusaoModelo;
      let targetTiposConclusaoSubstatus = tiposConclusaoSubstatusModelo;
      let targetTrilhaStatus = trilhaStatusModelo;

      if (adminEdit.solicitacaoId !== undefined && cleanSolicitacaoId) {
        if (!novaSolicSnap || !novaSolicSnap.exists) {
          return NextResponse.json(
            {
              code: "NOT_FOUND",
              error: "Categoria/solicitação selecionada não encontrada.",
            },
            { status: 400 }
          );
        }
        const sData = novaSolicSnap.data() || {};
        const sNome = String(sData.nome || "").trim();
        basePayload.solicitacaoId = novaSolicSnap.id;
        basePayload.solicitacaoNome = sNome;
        basePayload.categoria = sNome;

        targetTiposConclusao = Array.isArray(sData.tiposConclusao)
          ? sData.tiposConclusao
          : [];
        targetTrilhaStatus = sanitizeTrilhaStatus(sData.trilhaStatus);
        targetTiposConclusaoSubstatus = sanitizeTiposConclusaoSubstatus(
          sData.tiposConclusaoSubstatus,
          targetTiposConclusao,
          targetTrilhaStatus
        );
      }

      // Mapa de usuários pré-carregados para analistas
      const usuariosMap = new Map();
      if (Array.isArray(usuariosDocs)) {
        for (const uSnap of usuariosDocs) {
          if (!uSnap || !uSnap.exists) continue;
          const uData = uSnap.data() || {};
          if (
            uData.clienteId ||
            uData.role === "cliente" ||
            uData.tipoUsuario === "cliente"
          ) {
            continue;
          }
          const nome =
            typeof uData.nome === "string" && uData.nome.trim()
              ? uData.nome.trim()
              : typeof uData.email === "string" && uData.email.trim()
              ? uData.email.trim()
              : "Analista";
          usuariosMap.set(uSnap.id, nome);
        }
      }

      // Respostas preenchidas na solicitação
      if (Array.isArray(adminEdit.respostas)) {
        const currentRespostas = Array.isArray(currentData.respostas)
          ? currentData.respostas
          : [];
        basePayload.respostas = adminEdit.respostas.map((item, idx) => {
          const orig = currentRespostas[idx] || {};
          const safeItem = item && typeof item === "object" ? item : {};
          let nextVal = safeItem.resposta;
          if (Array.isArray(orig.resposta) && Array.isArray(nextVal)) {
            nextVal = nextVal
              .map((v) => (typeof v === "string" ? v.trim() : String(v ?? "")))
              .filter(Boolean);
          } else if (typeof nextVal === "string") {
            nextVal = nextVal.trim();
          } else if (nextVal === null || nextVal === undefined) {
            nextVal = "";
          } else {
            nextVal = String(nextVal);
          }

          return {
            ...orig,
            ...(safeItem.ordem !== undefined ? { ordem: safeItem.ordem } : {}),
            ...(safeItem.id !== undefined ? { id: safeItem.id } : {}),
            ...(safeItem.pergunta !== undefined
              ? { pergunta: safeItem.pergunta }
              : {}),
            ...(safeItem.titulo !== undefined
              ? { titulo: safeItem.titulo }
              : {}),
            ...(safeItem.tipoResposta !== undefined
              ? { tipoResposta: safeItem.tipoResposta }
              : {}),
            ...(safeItem.obrigatorio !== undefined
              ? { obrigatorio: Boolean(safeItem.obrigatorio) }
              : {}),
            resposta: nextVal,
          };
        });
      }

      let adminTxResult;
      let changedKeys = [];
      try {
        adminTxResult = await adminDb.runTransaction(async (tx) => {
          const freshSnap = await tx.get(ticketRef);
          if (!freshSnap.exists) {
            const err = new Error("NOT_FOUND");
            err.httpStatus = 404;
            err.code = "NOT_FOUND";
            err.userMessage = "Solicitação não encontrada no banco de dados.";
            throw err;
          }

          const freshData = freshSnap.data() || {};
          const prevAnalistas = normalizeTicketAnalistas(freshData);
          const prevStatusLabel = resolveTicketStatusDisplay(
            freshData,
            trilhaStatusModelo
          ).label;
          const txPayload = { ...basePayload };

          // Status atual (edição livre para admin_tickets_geral)
          if (
            adminEdit.statusTicket !== undefined ||
            adminEdit.substatusId !== undefined ||
            adminEdit.statusConclusao !== undefined
          ) {
            const effective = getEffectiveTrilhaEtapas(targetTrilhaStatus);
            const cleanSubstatusId =
              typeof adminEdit.substatusId === "string"
                ? adminEdit.substatusId.trim()
                : "";
            const rawStatusInput =
              typeof adminEdit.statusTicket === "string"
                ? adminEdit.statusTicket.trim()
                : freshData.statusTicket || freshData.status || "pendente";
            const normGlobal = normalizeGlobalStatus(rawStatusInput);
            const cleanConclusao =
              adminEdit.statusConclusao !== undefined
                ? typeof adminEdit.statusConclusao === "string" &&
                  adminEdit.statusConclusao.trim()
                  ? adminEdit.statusConclusao.trim()
                  : null
                : undefined;

            if (!cleanSubstatusId && isGlobalSuspensoStatus(normGlobal)) {
              const freshNorm = normalizeGlobalStatus(
                freshData.statusTicket || freshData.status || "pendente"
              );
              if (!isGlobalSuspensoStatus(freshNorm)) {
                txPayload.statusAntesSuspensao =
                  freshData.statusTicket || freshData.status || "pendente";
                txPayload.substatusAntesSuspensao = freshData.substatusId
                  ? {
                      id: freshData.substatusId,
                      nome: freshData.substatusNome || "",
                      cor: freshData.substatusCor || "blue",
                      etapaId: freshData.substatusEtapaId || null,
                      statusMacro: freshNorm,
                    }
                  : null;
              }
              txPayload.statusTicket = "suspenso";
              txPayload.status = "suspenso";
              txPayload.statusConclusao = null;
            } else if (
              !cleanSubstatusId &&
              isGlobalCancelledStatus(normGlobal)
            ) {
              txPayload.statusTicket = normGlobal;
              txPayload.status = normGlobal;
              txPayload.substatusId = null;
              txPayload.substatusNome = null;
              txPayload.substatusCor = null;
              txPayload.substatusEtapaId = null;
              txPayload.statusAntesSuspensao = null;
              txPayload.substatusAntesSuspensao = null;
              txPayload.statusConclusao = null;
            } else if (cleanSubstatusId) {
              const targetMatch = findOptionInEtapas(effective.etapas, {
                substatusId: cleanSubstatusId,
              });
              if (targetMatch) {
                const { etapa: tEtapa, opcao: tOpt } = targetMatch;
                if (effective.isPersonalizada) {
                  txPayload.statusTicket = tOpt.statusMacro;
                  txPayload.status = tOpt.statusMacro;
                  txPayload.substatusId = tOpt.id;
                  txPayload.substatusNome = tOpt.nome;
                  txPayload.substatusCor = tOpt.cor;
                  txPayload.substatusEtapaId = tEtapa.id;
                } else {
                  const nextVal = tOpt.ticketStatusValue || tOpt.statusMacro;
                  txPayload.statusTicket = nextVal;
                  txPayload.status = nextVal;
                  txPayload.substatusId = null;
                  txPayload.substatusNome = null;
                  txPayload.substatusCor = null;
                  txPayload.substatusEtapaId = null;
                }
                txPayload.statusAntesSuspensao = null;
                txPayload.substatusAntesSuspensao = null;
                txPayload.statusConclusao =
                  tOpt.statusMacro === "concluído"
                    ? cleanConclusao !== undefined
                      ? cleanConclusao
                      : freshData.statusConclusao || null
                    : null;
              } else {
                txPayload.statusTicket = rawStatusInput || "pendente";
                txPayload.status = rawStatusInput || "pendente";
                txPayload.substatusId = null;
                txPayload.substatusNome = null;
                txPayload.substatusCor = null;
                txPayload.substatusEtapaId = null;
                txPayload.statusAntesSuspensao = null;
                txPayload.substatusAntesSuspensao = null;
                if (cleanConclusao !== undefined) {
                  txPayload.statusConclusao = cleanConclusao;
                }
              }
            } else {
              txPayload.statusTicket = rawStatusInput || "pendente";
              txPayload.status = rawStatusInput || "pendente";
              txPayload.substatusId = null;
              txPayload.substatusNome = null;
              txPayload.substatusCor = null;
              txPayload.substatusEtapaId = null;
              txPayload.statusAntesSuspensao = null;
              txPayload.substatusAntesSuspensao = null;
              if (cleanConclusao !== undefined) {
                txPayload.statusConclusao = cleanConclusao;
              }
            }

            if (txPayload.statusTicket !== undefined) {
              const nextNorm = normalizeGlobalStatus(txPayload.statusTicket);
              if (isGlobalConcluidoStatus(nextNorm)) {
                txPayload.dataConclusao = freshData.dataConclusao || agora;
                txPayload.dataCancelamento = null;
              } else if (isGlobalCancelledStatus(nextNorm)) {
                txPayload.dataCancelamento = freshData.dataCancelamento || agora;
                txPayload.dataConclusao = null;
              } else {
                txPayload.dataConclusao = null;
                txPayload.dataCancelamento = null;
              }
            }
          }

          // Analistas responsáveis
          if (wantsAnalistas) {
            const currentAnalistas = normalizeTicketAnalistas(freshData);
            const currentMap = new Map(
              currentAnalistas.filter((a) => a.uid).map((a) => [a.uid, a])
            );
            const nextAnalistas = [];
            for (const aUid of uniqueAnalistasUids) {
              const existing = currentMap.get(aUid);
              const resolvedNome = usuariosMap.get(aUid) || existing?.nome;
              if (!resolvedNome) continue;
              nextAnalistas.push({
                uid: aUid,
                nome: resolvedNome,
                assumidoEm: existing?.assumidoEm || agora.toDate().toISOString(),
              });
            }
            Object.assign(txPayload, buildAnalistasUpdateFields(nextAnalistas));
          }

          changedKeys = Object.keys(txPayload).filter(
            (k) => k !== "ultimaAtualizacao" && k !== "atualizadoEm"
          );
          const merged = { ...freshData, ...txPayload };
          const nextAnalistas = normalizeTicketAnalistas(merged);
          const nextStatusLabel = resolveTicketStatusDisplay(
            merged,
            targetTrilhaStatus
          ).label;
          tx.update(ticketRef, txPayload);
          return {
            merged,
            prevAnalistas,
            nextAnalistas,
            prevStatusLabel,
            nextStatusLabel,
          };
        });
      } catch (txErr) {
        if (txErr?.httpStatus) {
          return NextResponse.json(
            { code: txErr.code, error: txErr.userMessage },
            { status: txErr.httpStatus }
          );
        }
        throw txErr;
      }

      const finalMergedData = adminTxResult.merged;
      const adminLogs = [];
      const userEmail = userData.email || "";
      const statusFieldsEdited =
        adminEdit.statusTicket !== undefined ||
        adminEdit.substatusId !== undefined ||
        adminEdit.statusConclusao !== undefined;

      if (
        statusFieldsEdited &&
        adminTxResult.prevStatusLabel !== adminTxResult.nextStatusLabel
      ) {
        adminLogs.push({
          eventoTipo: "status_alterado",
          texto: `Status alterado de ${adminTxResult.prevStatusLabel} para ${adminTxResult.nextStatusLabel} por ${userName}`,
          eventoMeta: {
            de: adminTxResult.prevStatusLabel,
            para: adminTxResult.nextStatusLabel,
          },
          autorUid: uid,
          autorNome: userName,
          autorEmail: userEmail,
        });
      }

      if (wantsAnalistas) {
        const prevList = adminTxResult.prevAnalistas || [];
        const nextList = adminTxResult.nextAnalistas || [];
        const prevKeys = new Set(prevList.map(getAnalistaCompareKey).filter(Boolean));
        const nextKeys = new Set(nextList.map(getAnalistaCompareKey).filter(Boolean));

        const added = nextList.filter(
          (a) => !prevKeys.has(getAnalistaCompareKey(a))
        );
        const removed = prevList.filter(
          (a) => !nextKeys.has(getAnalistaCompareKey(a))
        );

        if (added.length > 0 || removed.length > 0) {
          const prevNames = prevList.map((a) => a.nome).join(", ");
          const nextNames = nextList.map((a) => a.nome).join(", ");
          const addedNames = added.map((a) => a.nome).join(", ");
          const removedNames = removed.map((a) => a.nome).join(", ");

          let textoAnalista = "";
          if (removed.length > 0 && added.length > 0) {
            if (prevList.length === 1 && nextList.length === 1) {
              textoAnalista = `${userName} trocou o analista de ${prevList[0].nome} para ${nextList[0].nome}`;
            } else {
              textoAnalista = `${userName} alterou os analistas de ${prevNames} para ${nextNames}`;
            }
          } else if (added.length > 0) {
            textoAnalista =
              prevList.length === 0
                ? `${userName} atribuiu a tratativa para ${addedNames}`
                : `${userName} adicionou ${addedNames} à tratativa`;
          } else if (removed.length > 0) {
            textoAnalista =
              nextList.length === 0
                ? `${userName} removeu ${removedNames} da tratativa (sem responsável)`
                : `${userName} removeu ${removedNames} da tratativa`;
          }

          if (textoAnalista) {
            adminLogs.push({
              eventoTipo: "analista_alterado",
              texto: textoAnalista,
              eventoMeta: {
                anteriores: prevList.map((a) => ({ uid: a.uid, nome: a.nome })),
                novos: nextList.map((a) => ({ uid: a.uid, nome: a.nome })),
              },
              autorUid: uid,
              autorNome: userName,
              autorEmail: userEmail,
            });
          }
        }
      }

      if (adminLogs.length > 0) {
        await appendTicketSystemLogs(ticketRef, adminLogs, agora);
      }

      await auditLog("ticket_admin_editado", {
        ip,
        editadoPorUid: uid,
        ticketId,
        camposAlterados: changedKeys,
      });

      return NextResponse.json({
        success: true,
        ticket: buildTicketResponsePayload({
          ticketId,
          data: finalMergedData,
          tiposConclusaoModelo: targetTiposConclusao,
          tiposConclusaoSubstatusModelo: targetTiposConclusaoSubstatus,
          trilhaStatusModelo: targetTrilhaStatus,
          pagamentosCount,
        }),
      });
    }

    if (assumirTratativa === true || sairTratativa === true) {
      let txResult;
      try {
        txResult = await adminDb.runTransaction(async (tx) => {
          const freshSnap = await tx.get(ticketRef);
          if (!freshSnap.exists) {
            const err = new Error("NOT_FOUND");
            err.httpStatus = 404;
            err.code = "NOT_FOUND";
            err.userMessage = "Solicitação não encontrada no banco de dados.";
            throw err;
          }

          const freshData = freshSnap.data() || {};
          const freshTrilhaState = computeTicketTrilhaState({
            trilhaStatus: trilhaStatusModelo,
            ticket: freshData,
          });

          if (freshTrilhaState.isTerminal) {
            const err = new Error("INVALID_TRANSITION");
            err.httpStatus = 400;
            err.code = "INVALID_TRANSITION";
            err.userMessage =
              "Solicitações já concluídas ou canceladas não podem ser alteradas.";
            throw err;
          }

          const currentAnalistas = normalizeTicketAnalistas(freshData);
          const prevAnalistasCount = currentAnalistas.length;
          const prevStatusLabel = resolveTicketStatusDisplay(
            freshData,
            trilhaStatusModelo
          ).label;
          let nextAnalistas = currentAnalistas;
          let added = false;
          let removed = false;

          const txPayload = {
            ultimaAtualizacao: agora,
            atualizadoEm: agora,
          };

          if (typeof blocoNotasInterno === "string") {
            txPayload.blocoNotasInterno = blocoNotasInterno;
          }

          if (assumirTratativa === true) {
            const resAdd = addAnalistaToList(currentAnalistas, {
              uid,
              nome: userName,
              assumidoEm: agora.toDate().toISOString(),
            });
            nextAnalistas = resAdd.list;
            added = resAdd.added;
            Object.assign(txPayload, buildAnalistasUpdateFields(nextAnalistas));

            // Se estiver em pendente e a próxima etapa for única (sem bifurcação OU e não concluído), promove automaticamente
            if (freshTrilhaState.autoPromoteOnAssume) {
              const { etapa, opcao } = freshTrilhaState.autoPromoteOnAssume;
              if (freshTrilhaState.isPersonalizada) {
                txPayload.statusTicket = opcao.statusMacro;
                txPayload.status = opcao.statusMacro;
                txPayload.substatusId = opcao.id;
                txPayload.substatusNome = opcao.nome;
                txPayload.substatusCor = opcao.cor;
                txPayload.substatusEtapaId = etapa.id;
              } else {
                const nextVal = opcao.ticketStatusValue || "em tratativa";
                txPayload.statusTicket = nextVal;
                txPayload.status = nextVal;
                txPayload.substatusId = null;
                txPayload.substatusNome = null;
                txPayload.substatusCor = null;
                txPayload.substatusEtapaId = null;
              }
            }
          } else {
            const resRem = removeAnalistaFromList(currentAnalistas, uid);
            nextAnalistas = resRem.list;
            removed = resRem.removed;
            Object.assign(txPayload, buildAnalistasUpdateFields(nextAnalistas));
          }

          const nextStatusLabel = resolveTicketStatusDisplay(
            { ...freshData, ...txPayload },
            trilhaStatusModelo
          ).label;

          tx.update(ticketRef, txPayload);
          return {
            payload: txPayload,
            jaEraResponsavel: assumirTratativa === true ? !added : false,
            added,
            removed,
            saiu: removed,
            prevAnalistasCount,
            prevStatusLabel,
            nextStatusLabel,
          };
        });
      } catch (txErr) {
        if (txErr?.httpStatus) {
          return NextResponse.json(
            { code: txErr.code, error: txErr.userMessage },
            { status: txErr.httpStatus }
          );
        }
        throw txErr;
      }

      const finalPayload = txResult.payload;
      const userEmail = userData.email || "";
      const assumeLogs = [];

      if (assumirTratativa === true && txResult.added) {
        assumeLogs.push({
          eventoTipo: "analista_assumiu",
          texto:
            txResult.prevAnalistasCount === 0
              ? `${userName} assumiu a tratativa`
              : `${userName} entrou na tratativa`,
          eventoMeta: {
            analistaUid: uid,
            analistaNome: userName,
          },
          autorUid: uid,
          autorNome: userName,
          autorEmail: userEmail,
        });

        if (txResult.nextStatusLabel !== txResult.prevStatusLabel) {
          assumeLogs.push({
            eventoTipo: "status_alterado",
            texto: `Status alterado de ${txResult.prevStatusLabel} para ${txResult.nextStatusLabel} por ${userName}`,
            eventoMeta: {
              de: txResult.prevStatusLabel,
              para: txResult.nextStatusLabel,
            },
            autorUid: uid,
            autorNome: userName,
            autorEmail: userEmail,
          });
        }
      } else if (sairTratativa === true && txResult.removed) {
        assumeLogs.push({
          eventoTipo: "analista_saiu",
          texto: `${userName} saiu da tratativa`,
          eventoMeta: {
            analistaUid: uid,
            analistaNome: userName,
          },
          autorUid: uid,
          autorNome: userName,
          autorEmail: userEmail,
        });
      }

      if (assumeLogs.length > 0) {
        await appendTicketSystemLogs(ticketRef, assumeLogs, agora);
      }

      await auditLog("ticket_tratativa_atualizada", {
        ip,
        atualizadoPorUid: uid,
        ticketId,
        assumirTratativa: Boolean(assumirTratativa),
        sairTratativa: Boolean(sairTratativa),
        analistasUids: finalPayload.tratadoPorUids,
        statusTicket: finalPayload.statusTicket,
        substatusId: finalPayload.substatusId ?? null,
        substatusNome: finalPayload.substatusNome ?? null,
        editouNotas: typeof blocoNotasInterno === "string",
      });

      return NextResponse.json({
        success: true,
        jaEraResponsavel: txResult.jaEraResponsavel,
        ultimaAtualizacao: agora.toDate().toISOString(),
        tratadoPor: finalPayload.tratadoPor,
        tratadoPorUids: finalPayload.tratadoPorUids,
        tratadoPorUid: finalPayload.tratadoPorUid,
        tratadoPorNome: finalPayload.tratadoPorNome,
        statusTicket: finalPayload.statusTicket,
        substatusId: finalPayload.substatusId,
        substatusNome: finalPayload.substatusNome,
        substatusCor: finalPayload.substatusCor,
        substatusEtapaId: finalPayload.substatusEtapaId,
        statusAntesSuspensao: finalPayload.statusAntesSuspensao,
        substatusAntesSuspensao: finalPayload.substatusAntesSuspensao,
        statusConclusao: finalPayload.statusConclusao,
      });
    } else if (
      (typeof substatusId === "string" && substatusId.trim()) ||
      (typeof statusTicket === "string" && statusTicket.trim())
    ) {
      if (!podeDarAndamento) {
        const temAnalista = hasAnyTicketAnalista(currentData);
        return NextResponse.json(
          {
            code: temAnalista ? "FORBIDDEN" : "ASSUME_REQUIRED",
            error: temAnalista
              ? "Apenas quem assumiu a tratativa ou possui a permissão controlar_status_solicitacoes pode alterar o status."
              : "Assuma a tratativa do ticket antes de alterar o status.",
          },
          { status: temAnalista ? 403 : 400 }
        );
      }

      if (trilhaState.isTerminal) {
        return NextResponse.json(
          {
            code: "INVALID_TRANSITION",
            error:
              "Solicitações concluídas ou canceladas não podem ter o status alterado.",
          },
          { status: 400 }
        );
      }

      const cleanSubstatusId =
        typeof substatusId === "string" ? substatusId.trim() : "";
      const cleanStatusTicket =
        typeof statusTicket === "string" ? statusTicket.trim() : "";
      const normGlobalTarget = cleanStatusTicket
        ? normalizeGlobalStatus(cleanStatusTicket)
        : "";

      // Caso 1: Suspenso (disponível em qualquer etapa aberta)
      if (!cleanSubstatusId && isGlobalSuspensoStatus(normGlobalTarget)) {
        if (!trilhaState.canSuspend) {
          return NextResponse.json(
            {
              code: "INVALID_TRANSITION",
              error: "Esta solicitação já está suspensa ou não pode ser suspensa.",
            },
            { status: 400 }
          );
        }

        const prevStatus =
          currentData.statusTicket || currentData.status || "pendente";
        const activeOpt = trilhaState.activeMatch?.opcao || null;
        const activeEtapa = trilhaState.activeMatch?.etapa || null;

        updatePayload.statusAntesSuspensao = prevStatus;
        updatePayload.substatusAntesSuspensao = activeOpt
          ? {
              id: activeOpt.id,
              nome: activeOpt.nome,
              cor: activeOpt.cor,
              etapaId: activeEtapa?.id || null,
              statusMacro: activeOpt.statusMacro,
            }
          : null;
        updatePayload.statusTicket = "suspenso";
        updatePayload.status = "suspenso";
        updatePayload.statusConclusao = null;
      }
      // Caso 2: Cancelado Interno / Cancelado Cliente (disponível em qualquer etapa aberta)
      else if (!cleanSubstatusId && isGlobalCancelledStatus(normGlobalTarget)) {
        if (!trilhaState.canCancel) {
          return NextResponse.json(
            {
              code: "INVALID_TRANSITION",
              error: "Não é possível cancelar esta solicitação no estado atual.",
            },
            { status: 400 }
          );
        }

        updatePayload.statusTicket = normGlobalTarget;
        updatePayload.status = normGlobalTarget;
        updatePayload.substatusId = null;
        updatePayload.substatusNome = null;
        updatePayload.substatusCor = null;
        updatePayload.substatusEtapaId = null;
        updatePayload.statusAntesSuspensao = null;
        updatePayload.substatusAntesSuspensao = null;
        updatePayload.statusConclusao = null;
        updatePayload.dataCancelamento = agora;
        updatePayload.dataConclusao = null;
      }
      // Caso 3: Transição para uma opção/etapa da trilha (personalizada ou padrão)
      else {
        const targetMatch = findOptionInEtapas(trilhaState.etapas, {
          substatusId: cleanSubstatusId || null,
          statusTicket: !cleanSubstatusId ? cleanStatusTicket : null,
        });

        if (targetMatch) {
          const { etapa: targetEtapa, opcao: targetOpt } = targetMatch;
          const isSameActiveOption =
            !trilhaState.isSuspenso &&
            trilhaState.activeMatch?.opcao?.id === targetOpt.id;

          if (
            !isSameActiveOption &&
            !trilhaState.allowedOptionIds.has(targetOpt.id)
          ) {
            return NextResponse.json(
              {
                code: "INVALID_TRANSITION",
                error:
                  "Transição não permitida pela trilha: não é possível retroceder ou pular uma etapa obrigatória.",
              },
              { status: 400 }
            );
          }

          const tiposPermitidos = getTiposConclusaoForOption({
            tiposConclusao: tiposConclusaoModelo,
            tiposConclusaoSubstatus: tiposConclusaoSubstatusModelo,
            opcao: targetOpt,
            isPersonalizada: trilhaState.isPersonalizada,
          });
          if (tiposPermitidos.length > 0) {
            if (
              typeof statusConclusao !== "string" ||
              !statusConclusao.trim()
            ) {
              return NextResponse.json(
                {
                  code: "CONCLUSAO_REQUIRED",
                  error:
                    "Selecione o tipo de conclusão para finalizar esta solicitação.",
                },
                { status: 400 }
              );
            }
            if (!tiposPermitidos.includes(statusConclusao.trim())) {
              return NextResponse.json(
                {
                  code: "CONCLUSAO_INVALID",
                  error:
                    "O tipo de conclusão selecionado não é válido para este substatus.",
                },
                { status: 400 }
              );
            }
            updatePayload.statusConclusao = statusConclusao.trim();
          } else {
            updatePayload.statusConclusao = null;
          }

          if (trilhaState.isPersonalizada) {
            updatePayload.statusTicket = targetOpt.statusMacro;
            updatePayload.status = targetOpt.statusMacro;
            updatePayload.substatusId = targetOpt.id;
            updatePayload.substatusNome = targetOpt.nome;
            updatePayload.substatusCor = targetOpt.cor;
            updatePayload.substatusEtapaId = targetEtapa.id;
          } else {
            const nextVal = targetOpt.ticketStatusValue || targetOpt.statusMacro;
            updatePayload.statusTicket = nextVal;
            updatePayload.status = nextVal;
            updatePayload.substatusId = null;
            updatePayload.substatusNome = null;
            updatePayload.substatusCor = null;
            updatePayload.substatusEtapaId = null;
          }

          updatePayload.statusAntesSuspensao = null;
          updatePayload.substatusAntesSuspensao = null;
          if (isGlobalConcluidoStatus(normalizeGlobalStatus(updatePayload.statusTicket))) {
            updatePayload.dataConclusao = agora;
            updatePayload.dataCancelamento = null;
          }
        }
        // Caso 4: Fallback global 'concluído' (quando trilha personalizada não definiu etapa concluído)
        else if (
          normGlobalTarget === "concluído" &&
          trilhaState.canReachGlobalConcluido
        ) {
          if (hasTiposConclusao) {
            if (
              typeof statusConclusao !== "string" ||
              !statusConclusao.trim()
            ) {
              return NextResponse.json(
                {
                  code: "CONCLUSAO_REQUIRED",
                  error:
                    "Selecione o tipo de conclusão para finalizar esta solicitação.",
                },
                { status: 400 }
              );
            }
            updatePayload.statusConclusao = statusConclusao.trim();
          } else {
            updatePayload.statusConclusao = null;
          }

          updatePayload.statusTicket = "concluído";
          updatePayload.status = "concluído";
          updatePayload.substatusId = null;
          updatePayload.substatusNome = null;
          updatePayload.substatusCor = null;
          updatePayload.substatusEtapaId = null;
          updatePayload.statusAntesSuspensao = null;
          updatePayload.substatusAntesSuspensao = null;
          updatePayload.dataConclusao = agora;
          updatePayload.dataCancelamento = null;
        } else {
          return NextResponse.json(
            {
              code: "INVALID_TRANSITION",
              error:
                "Status ou substatus inválido para a trilha configurada nesta solicitação.",
            },
            { status: 400 }
          );
        }
      }
    }

    if (
      statusConclusao !== undefined &&
      updatePayload.statusConclusao === undefined
    ) {
      if (!podeDarAndamento) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "Apenas quem assumiu a tratativa ou possui a permissão controlar_status_solicitacoes pode alterar o status de conclusão.",
          },
          { status: 403 }
        );
      }
      updatePayload.statusConclusao =
        typeof statusConclusao === "string" && statusConclusao.trim()
          ? statusConclusao.trim()
          : null;
    }

    const prevStatusLabel = resolveTicketStatusDisplay(
      currentData,
      trilhaStatusModelo
    ).label;
    const nextStatusLabel = resolveTicketStatusDisplay(
      { ...currentData, ...updatePayload },
      trilhaStatusModelo
    ).label;

    await ticketRef.update(updatePayload);

    if (nextStatusLabel !== prevStatusLabel) {
      await appendTicketSystemLogs(
        ticketRef,
        [
          {
            eventoTipo: "status_alterado",
            texto: `Status alterado de ${prevStatusLabel} para ${nextStatusLabel} por ${userName}`,
            eventoMeta: {
              de: prevStatusLabel,
              para: nextStatusLabel,
            },
            autorUid: uid,
            autorNome: userName,
            autorEmail: userData.email || "",
          },
        ],
        agora
      );
    }

    await auditLog("ticket_tratativa_atualizada", {
      ip,
      atualizadoPorUid: uid,
      ticketId,
      assumirTratativa: false,
      sairTratativa: false,
      analistasUids: normalizeTicketAnalistas(currentData)
        .map((a) => a.uid)
        .filter(Boolean),
      statusTicket: updatePayload.statusTicket,
      substatusId: updatePayload.substatusId ?? null,
      substatusNome: updatePayload.substatusNome ?? null,
      editouNotas: typeof blocoNotasInterno === "string",
    });

    return NextResponse.json({
      success: true,
      ultimaAtualizacao: agora.toDate().toISOString(),
      tratadoPor: updatePayload.tratadoPor,
      tratadoPorUids: updatePayload.tratadoPorUids,
      tratadoPorUid: updatePayload.tratadoPorUid,
      tratadoPorNome: updatePayload.tratadoPorNome,
      statusTicket: updatePayload.statusTicket,
      substatusId: updatePayload.substatusId,
      substatusNome: updatePayload.substatusNome,
      substatusCor: updatePayload.substatusCor,
      substatusEtapaId: updatePayload.substatusEtapaId,
      statusAntesSuspensao: updatePayload.statusAntesSuspensao,
      substatusAntesSuspensao: updatePayload.substatusAntesSuspensao,
      statusConclusao: updatePayload.statusConclusao,
    });
  } catch (error) {
    console.error("[TICKET_DETALHE_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar as alterações da tratativa.",
      },
      { status: 500 }
    );
  }
}
