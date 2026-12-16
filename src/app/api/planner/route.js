import { NextResponse } from "next/server";
import { adminAuth, adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const DEMANDAS_COLLECTION = "planner_demandas";

const STATUS_VALIDOS = [
  "pendentes",
  "aprovadas",
  "em_andamento",
  "em_revisao",
  "concluidas",
];

const STATUS_LABELS = {
  pendentes: "Pendentes",
  aprovadas: "Aprovadas",
  em_andamento: "Em andamento",
  em_revisao: "Em revisão",
  concluidas: "Concluídas",
};

const PRIORIDADES_VALIDAS = ["baixa", "media", "alta", "urgente"];

const TIPOS_DEMANDA_VALIDOS = [
  "nova_funcionalidade",
  "melhoria",
  "correcao_bug",
  "ajuste_layout",
  "integracao_automacao",
];

function resolvePlannerPermissions(access) {
  return {
    podeSolicitar: hasPermission(access, "pode_solicitar_demandas", {
      strict: true,
    }),
    podeVerTodas: hasPermission(access, "pode_ver_todas_demandas", {
      strict: true,
    }),
    podeAprovar: hasPermission(access, "pode_aprovar_demandas", {
      strict: true,
    }),
    podeDesenvolver: hasPermission(access, "pode_desenvolver_demandas", {
      strict: true,
    }),
  };
}

function serializeTimestamp(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") {
    const d = val.toDate();
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed || null;
  }
  return null;
}

function formatDateTimeBr(isoOrDate) {
  const iso = serializeTimestamp(isoOrDate);
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(",", "");
}

function gerarProtocolo() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `PLN-${yy}${mm}-${rand}`;
}

function gerarEventoId() {
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function resolveActorInfo(uid, role) {
  const snap = await getUsuarioDocSnapshot(uid, { role });
  const data = snap?.exists ? snap.data() || {} : {};

  let email = typeof data.email === "string" ? data.email.trim() : "";
  let nome = typeof data.nome === "string" ? data.nome.trim() : "";
  const cargo = typeof data.cargo === "string" ? data.cargo.trim() : "";
  const avatarUrl =
    typeof data.avatarUrl === "string" ? data.avatarUrl.trim() : "";

  const uenId = typeof data.uenId === "string" ? data.uenId.trim() : "";
  const uenNome = typeof data.uenNome === "string" ? data.uenNome.trim() : "";
  const diretoriaId =
    typeof data.diretoriaId === "string" ? data.diretoriaId.trim() : "";
  const diretoriaNome =
    typeof data.diretoriaNome === "string" ? data.diretoriaNome.trim() : "";

  if ((!email || !nome) && adminAuth) {
    try {
      const authUser = await adminAuth.getUser(uid);
      if (!email) email = authUser.email || "";
      if (!nome) {
        nome =
          authUser.displayName ||
          (email ? email.split("@")[0] : "") ||
          "Colaborador";
      }
    } catch {
      // Mantém fallback local
    }
  }

  return {
    uid,
    nome: nome || "Colaborador",
    email,
    cargo: cargo || "Colaborador",
    avatarUrl,
    uenId,
    uenNome,
    diretoriaId,
    diretoriaNome,
  };
}

async function resolveCreatorsUenMap(rawDocs, currentUser) {
  const creatorsMap = new Map();
  if (currentUser?.uid) {
    creatorsMap.set(currentUser.uid, currentUser);
  }

  const missingUids = new Set();
  for (const { data } of rawDocs) {
    const solUid =
      typeof data.solicitanteUid === "string"
        ? data.solicitanteUid.trim()
        : "";
    if (!solUid) continue;
    const hasOrg =
      Boolean(data.uenSolicitanteId) ||
      Boolean(data.uenSolicitanteNome) ||
      Boolean(data.diretoriaSolicitanteId) ||
      Boolean(data.diretoriaSolicitanteNome);
    if (!hasOrg && !creatorsMap.has(solUid)) {
      missingUids.add(solUid);
    }
  }

  if (missingUids.size === 0 || !adminDb) {
    return creatorsMap;
  }

  try {
    const refs = Array.from(missingUids).map((id) =>
      adminDb.collection("usuarios").doc(id)
    );
    for (let i = 0; i < refs.length; i += 100) {
      const chunk = refs.slice(i, i + 100);
      const snaps = await adminDb.getAll(...chunk);
      for (const snap of snaps) {
        if (!snap.exists) continue;
        const d = snap.data() || {};
        creatorsMap.set(snap.id, {
          uid: snap.id,
          uenId: typeof d.uenId === "string" ? d.uenId.trim() : "",
          uenNome: typeof d.uenNome === "string" ? d.uenNome.trim() : "",
          diretoriaId:
            typeof d.diretoriaId === "string" ? d.diretoriaId.trim() : "",
          diretoriaNome:
            typeof d.diretoriaNome === "string" ? d.diretoriaNome.trim() : "",
        });
      }
    }
  } catch (error) {
    console.warn(
      "[PLANNER_UEN_LOOKUP] Falha ao consultar UENs dos solicitantes:",
      error?.code || error?.message
    );
  }

  return creatorsMap;
}

function serializeDemanda(id, data = {}, creatorProfile = null) {
  const rawHistorico = Array.isArray(data.historico) ? data.historico : [];
  const historico = rawHistorico.map((item, idx) => ({
    id: item?.id || `hist_${idx}`,
    tipo: item?.tipo || "alteracao",
    deStatus: item?.deStatus || null,
    paraStatus: item?.paraStatus || null,
    revisaoAprovada:
      typeof item?.revisaoAprovada === "boolean" ? item.revisaoAprovada : null,
    autorUid: item?.autorUid || "",
    autorNome: item?.autorNome || "Colaborador",
    autorEmail: item?.autorEmail || "",
    mensagem: typeof item?.mensagem === "string" ? item.mensagem : "",
    data: serializeTimestamp(item?.data),
  }));

  const status = STATUS_VALIDOS.includes(data.status)
    ? data.status
    : "pendentes";

  const revisaoAprovada =
    typeof data.revisaoAprovada === "boolean" ? data.revisaoAprovada : null;

  const revisaoStatus =
    status === "em_revisao"
      ? revisaoAprovada === true
        ? "aprovada"
        : revisaoAprovada === false
        ? "recusada"
        : "pendente"
      : revisaoAprovada === true
      ? "aprovada"
      : revisaoAprovada === false
      ? "recusada"
      : null;

  return {
    id,
    protocolo: data.protocolo || `PLN-${String(id).slice(0, 6).toUpperCase()}`,
    titulo: data.titulo || "",
    descricao: data.descricao || "",
    prioridade: PRIORIDADES_VALIDAS.includes(data.prioridade)
      ? data.prioridade
      : "media",
    tipoDemanda: TIPOS_DEMANDA_VALIDOS.includes(data.tipoDemanda)
      ? data.tipoDemanda
      : "melhoria",
    modulo: data.modulo || "Geral / Plataforma",
    status,
    revisaoStatus,
    revisaoAprovada,
    revisaoMotivo:
      typeof data.revisaoMotivo === "string" ? data.revisaoMotivo : "",
    revisadoPorUid: data.revisadoPorUid || "",
    revisadoPorNome: data.revisadoPorNome || "",
    revisadoEm: serializeTimestamp(data.revisadoEm),
    solicitanteUid: data.solicitanteUid || "",
    nomeSolicitante: data.nomeSolicitante || "Colaborador",
    emailSolicitante: data.emailSolicitante || "",
    cargoSolicitante: data.cargoSolicitante || "",
    uenSolicitanteId:
      data.uenSolicitanteId || creatorProfile?.uenId || "",
    uenSolicitanteNome:
      data.uenSolicitanteNome || creatorProfile?.uenNome || "",
    diretoriaSolicitanteId:
      data.diretoriaSolicitanteId || creatorProfile?.diretoriaId || "",
    diretoriaSolicitanteNome:
      data.diretoriaSolicitanteNome || creatorProfile?.diretoriaNome || "",
    aprovadoPorUid: data.aprovadoPorUid || "",
    aprovadoPorNome: data.aprovadoPorNome || "",
    aprovadoEm: serializeTimestamp(data.aprovadoEm),
    devUid: data.devUid || "",
    nomeDev: data.nomeDev || "",
    emailDev: data.emailDev || "",
    dataAbertura:
      serializeTimestamp(data.dataAbertura) ||
      serializeTimestamp(data.criadoEm),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
    dataFinalizacao: serializeTimestamp(data.dataFinalizacao),
    ultimaMensagemDev:
      typeof data.ultimaMensagemDev === "string" ? data.ultimaMensagemDev : "",
    historico,
  };
}

/**
 * Notifica o fluxo do Power Automate (URL_POWER_AUTOMATE_DEMANDAS) em melhor esforço.
 * Tipos enviados: "abertura" | "alteracao" | "conclusao"
 */
async function notificarPowerAutomateDemanda({
  demanda,
  tipo,
  emailDev = "",
  nomeDev = "",
  mensagem = "",
  statusAnterior = "",
  statusOverride = "",
  statusCodigoOverride = "",
  revisaoAprovada,
  revisaoMotivo = "",
  revisadoPorNome = "",
}) {
  const webhookUrl = process.env.URL_POWER_AUTOMATE_DEMANDAS?.trim();
  if (!webhookUrl) {
    console.warn(
      "[PLANNER_WEBHOOK] URL_POWER_AUTOMATE_DEMANDAS não configurada."
    );
    return { sent: false, reason: "missing_url" };
  }

  const tipoDeAmbiente = process.env.AMBIENT_DEFAULT?.trim() || "";
  const dataFinalizacaoFormatada = demanda?.dataFinalizacao
    ? formatDateTimeBr(demanda.dataFinalizacao)
    : "";

  const statusFinal =
    statusOverride || STATUS_LABELS[demanda?.status] || demanda?.status || "";
  const statusCodigoFinal = statusCodigoOverride || demanda?.status || "";
  const revisaoAprovadaFinal =
    typeof revisaoAprovada === "boolean"
      ? revisaoAprovada
      : typeof demanda?.revisaoAprovada === "boolean"
      ? demanda.revisaoAprovada
      : false;
  const revisaoMotivoFinal =
    typeof revisaoMotivo === "string" && revisaoMotivo.trim()
      ? revisaoMotivo.trim()
      : demanda?.revisaoMotivo || "";

  const payload = {
    tipoDeAmbiente,
    tipo,
    emailSolicitante: demanda?.emailSolicitante || "",
    nomeSolicitante: demanda?.nomeSolicitante || "",
    emailDev: emailDev || demanda?.emailDev || "",
    nomeDev: nomeDev || demanda?.nomeDev || "",
    dataAbertura: demanda?.dataAbertura
      ? formatDateTimeBr(demanda.dataAbertura)
      : "",
    status: statusFinal,
    dataFinalizacao: dataFinalizacaoFormatada,
    mensagem: typeof mensagem === "string" ? mensagem.trim() : "",
    demandaId: demanda?.id || "",
    protocolo: demanda?.protocolo || "",
    titulo: demanda?.titulo || "",
    descricao: demanda?.descricao || "",
    prioridade: demanda?.prioridade || "media",
    tipoDemanda: demanda?.tipoDemanda || "melhoria",
    modulo: demanda?.modulo || "Geral / Plataforma",
    statusCodigo: statusCodigoFinal,
    statusAnterior: statusAnterior
      ? STATUS_LABELS[statusAnterior] || statusAnterior
      : "",
    aprovadoPorNome: demanda?.aprovadoPorNome || "",
    revisaoAprovada: revisaoAprovadaFinal,
    revisaoMotivo: revisaoMotivoFinal,
    revisadoPorNome: revisadoPorNome || demanda?.revisadoPorNome || "",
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
        "[PLANNER_WEBHOOK] Falha HTTP ao acionar Power Automate:",
        response.status
      );
      return { sent: false, status: response.status };
    }

    return { sent: true, status: response.status };
  } catch (error) {
    console.error(
      "[PLANNER_WEBHOOK] Erro ao acionar Power Automate:",
      error?.name || error?.message
    );
    return { sent: false, reason: "request_error" };
  }
}

function validarPermissaoMovimentacao({
  statusAtual,
  novoStatus,
  permissoes,
  revisaoAprovada = null,
}) {
  if (statusAtual === novoStatus) {
    return {
      ok: false,
      error: "A demanda já está posicionada nesta etapa.",
    };
  }

  if (statusAtual === "concluidas") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_STATE",
      error:
        "Demandas concluídas não podem retornar para etapas anteriores da fila.",
    };
  }

  if (novoStatus === "concluidas" && revisaoAprovada === false) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_STATE",
      error:
        "Demandas recusadas em homologação não podem ser movidas para Concluídas. Retorne para ajustes ou realize uma nova aprovação.",
    };
  }

  // Saindo de "pendentes"
  if (statusAtual === "pendentes") {
    if (novoStatus === "aprovadas") {
      if (!permissoes.podeAprovar) {
        return {
          ok: false,
          error:
            " É necessária a permissão de aprovar demandas para aprovar solicitações pendentes.",
        };
      }
      return { ok: true };
    }

    // De "pendentes" direto para etapas de desenvolvimento/conclusão exige aprovar + desenvolver
    if (!permissoes.podeAprovar || !permissoes.podeDesenvolver) {
      return {
        ok: false,
        error:
          "Mover uma demanda pendente diretamente para desenvolvimento exige permissões de aprovação e desenvolvimento.",
      };
    }
    return { ok: true };
  }

  // Retornando para "pendentes"
  if (novoStatus === "pendentes") {
    if (!permissoes.podeAprovar) {
      return {
        ok: false,
        error:
          "Apenas usuários com permissão de aprovação podem retornar uma demanda para Pendentes.",
      };
    }
    if (statusAtual !== "aprovadas" && !permissoes.podeDesenvolver) {
      return {
        ok: false,
        error:
          "Retornar uma demanda já em desenvolvimento para Pendentes exige permissão de desenvolvimento.",
      };
    }
    return { ok: true };
  }

  // Movimentação entre "aprovadas", "em_andamento", "em_revisao" e "concluidas"
  if (!permissoes.podeDesenvolver) {
    return {
      ok: false,
      error:
        "Você não possui permissão de desenvolvimento para tratar e mover demandas entre etapas.",
    };
  }

  return { ok: true };
}

// GET /api/planner -> Lista demandas conforme permissão (todas ou apenas do próprio solicitante)
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "planner", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const uid = auth.access.uid;
    const permissoes = resolvePlannerPermissions(auth.access);

    // Economia de consultas: lê apenas os documentos necessários
    const demandasQuery = permissoes.podeVerTodas
      ? adminDb.collection(DEMANDAS_COLLECTION).get()
      : adminDb
          .collection(DEMANDAS_COLLECTION)
          .where("solicitanteUid", "==", uid)
          .get();

    const [demandasSnap, usuarioAtual] = await Promise.all([
      demandasQuery,
      resolveActorInfo(uid, auth.access.role),
    ]);

    const rawDocs = [];
    demandasSnap.forEach((doc) => {
      rawDocs.push({ id: doc.id, data: doc.data() });
    });

    const creatorsMap = await resolveCreatorsUenMap(rawDocs, usuarioAtual);

    const demandas = rawDocs.map(({ id, data }) =>
      serializeDemanda(
        id,
        data,
        data.solicitanteUid ? creatorsMap.get(data.solicitanteUid) || null : null
      )
    );

    demandas.sort((a, b) => {
      const tA = a.dataAbertura ? new Date(a.dataAbertura).getTime() : 0;
      const tB = b.dataAbertura ? new Date(b.dataAbertura).getTime() : 0;
      return tB - tA;
    });

    return NextResponse.json({
      demandas,
      permissoes,
      usuarioAtual,
    });
  } catch (error) {
    console.error("[PLANNER_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar as demandas do Planner.",
      },
      { status: 500 }
    );
  }
}

// POST /api/planner -> Registra uma nova demanda
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "planner", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const uid = auth.access.uid;
    const permissoes = resolvePlannerPermissions(auth.access);

    if (!permissoes.podeSolicitar) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não possui permissão para solicitar novas demandas.",
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const titulo =
      typeof body?.titulo === "string" ? body.titulo.trim() : "";
    const descricao =
      typeof body?.descricao === "string" ? body.descricao.trim() : "";
    const prioridade = PRIORIDADES_VALIDAS.includes(body?.prioridade)
      ? body.prioridade
      : "media";
    const tipoDemanda = TIPOS_DEMANDA_VALIDOS.includes(body?.tipoDemanda)
      ? body.tipoDemanda
      : "melhoria";
    const modulo =
      typeof body?.modulo === "string" && body.modulo.trim()
        ? body.modulo.trim().slice(0, 80)
        : "Geral / Plataforma";

    if (titulo.length < 3 || titulo.length > 160) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "O título da demanda deve ter entre 3 e 160 caracteres.",
        },
        { status: 400 }
      );
    }

    if (descricao.length < 5 || descricao.length > 5000) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error:
            "Descreva os detalhes da demanda (entre 5 e 5.000 caracteres).",
        },
        { status: 400 }
      );
    }

    const solicitante = await resolveActorInfo(uid, auth.access.role);
    const agora = Timestamp.now();

    // Se o solicitante também tiver pode_aprovar_demandas, entra direto como aprovada
    const autoAprovada = permissoes.podeAprovar === true;
    const statusInicial = autoAprovada ? "aprovadas" : "pendentes";
    const protocolo = gerarProtocolo();

    const novoDoc = {
      protocolo,
      titulo,
      descricao,
      prioridade,
      tipoDemanda,
      modulo,
      status: statusInicial,
      solicitanteUid: uid,
      nomeSolicitante: solicitante.nome,
      emailSolicitante: solicitante.email,
      cargoSolicitante: solicitante.cargo,
      uenSolicitanteId: solicitante.uenId || "",
      uenSolicitanteNome: solicitante.uenNome || "",
      diretoriaSolicitanteId: solicitante.diretoriaId || "",
      diretoriaSolicitanteNome: solicitante.diretoriaNome || "",
      aprovadoPorUid: autoAprovada ? uid : "",
      aprovadoPorNome: autoAprovada ? solicitante.nome : "",
      aprovadoEm: autoAprovada ? agora : null,
      devUid: "",
      nomeDev: "",
      emailDev: "",
      dataAbertura: agora,
      atualizadoEm: agora,
      dataFinalizacao: null,
      ultimaMensagemDev: "",
      revisaoStatus: null,
      revisaoAprovada: null,
      revisaoMotivo: "",
      revisadoPorUid: "",
      revisadoPorNome: "",
      revisadoEm: null,
      historico: [
        {
          id: gerarEventoId(),
          tipo: "abertura",
          deStatus: null,
          paraStatus: statusInicial,
          autorUid: uid,
          autorNome: solicitante.nome,
          autorEmail: solicitante.email,
          mensagem: autoAprovada
            ? "Demanda aberta e aprovada automaticamente."
            : "Demanda registrada e aguardando aprovação.",
          data: agora,
        },
      ],
    };

    const docRef = await adminDb.collection(DEMANDAS_COLLECTION).add(novoDoc);
    const demandaSerializada = serializeDemanda(docRef.id, novoDoc);

    await auditLog("PLANNER_DEMANDA_CRIADA", {
      ip,
      uid,
      demandaId: docRef.id,
      protocolo,
      statusInicial,
      autoAprovada,
    });

    const webhookResult = await notificarPowerAutomateDemanda({
      demanda: demandaSerializada,
      tipo: "abertura",
      emailDev: "",
      nomeDev: "",
      mensagem: "",
    });

    return NextResponse.json(
      {
        demanda: demandaSerializada,
        webhookEnviado: webhookResult.sent,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[PLANNER_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro interno ao registrar a demanda.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/planner -> Movimenta demanda no Kanban, assume tratativa ou edita dados
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "planner", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const uid = auth.access.uid;
    const permissoes = resolvePlannerPermissions(auth.access);

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const action =
      typeof body?.action === "string" ? body.action.trim() : "mover";

    if (!id) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificador da demanda não informado.",
        },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(DEMANDAS_COLLECTION).doc(id);
    const [docSnap, actor] = await Promise.all([
      docRef.get(),
      resolveActorInfo(uid, auth.access.role),
    ]);

    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Demanda não encontrada." },
        { status: 404 }
      );
    }

    const docData = docSnap.data() || {};

    if (!permissoes.podeVerTodas && docData.solicitanteUid !== uid) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não tem acesso a esta demanda.",
        },
        { status: 403 }
      );
    }

    let creatorProfile = null;
    const hasOrgOnDoc =
      Boolean(docData.uenSolicitanteId) ||
      Boolean(docData.uenSolicitanteNome) ||
      Boolean(docData.diretoriaSolicitanteId) ||
      Boolean(docData.diretoriaSolicitanteNome);

    if (!hasOrgOnDoc && docData.solicitanteUid) {
      if (docData.solicitanteUid === uid) {
        creatorProfile = actor;
      } else {
        const creatorsMap = await resolveCreatorsUenMap(
          [{ id, data: docData }],
          actor
        );
        creatorProfile = creatorsMap.get(docData.solicitanteUid) || null;
      }
    }

    const orgBackfill =
      !hasOrgOnDoc &&
      creatorProfile &&
      (creatorProfile.uenId ||
        creatorProfile.uenNome ||
        creatorProfile.diretoriaId ||
        creatorProfile.diretoriaNome)
        ? {
            uenSolicitanteId: creatorProfile.uenId || "",
            uenSolicitanteNome: creatorProfile.uenNome || "",
            diretoriaSolicitanteId: creatorProfile.diretoriaId || "",
            diretoriaSolicitanteNome: creatorProfile.diretoriaNome || "",
          }
        : {};

    const agora = Timestamp.now();

    // Ação 1: Assumir responsabilidade técnica pela demanda (sem mudar de coluna)
    if (action === "assumir") {
      if (!permissoes.podeDesenvolver) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "É necessária a permissão de desenvolver demandas para assumir tratativas.",
          },
          { status: 403 }
        );
      }

      const historicoAtual = Array.isArray(docData.historico)
        ? docData.historico
        : [];
      const novoHistorico = [
        ...historicoAtual,
        {
          id: gerarEventoId(),
          tipo: "atribuicao",
          deStatus: docData.status || "pendentes",
          paraStatus: docData.status || "pendentes",
          autorUid: uid,
          autorNome: actor.nome,
          autorEmail: actor.email,
          mensagem: `${actor.nome} assumiu o desenvolvimento desta demanda.`,
          data: agora,
        },
      ];

      const updates = {
        devUid: uid,
        nomeDev: actor.nome,
        emailDev: actor.email,
        atualizadoEm: agora,
        historico: novoHistorico,
        ...orgBackfill,
      };

      await docRef.update(updates);

      const demandaSerializada = serializeDemanda(
        id,
        {
          ...docData,
          ...updates,
        },
        creatorProfile
      );

      await auditLog("PLANNER_DEMANDA_ASSUMIDA", {
        ip,
        uid,
        demandaId: id,
        protocolo: demandaSerializada.protocolo,
      });

      return NextResponse.json({ demanda: demandaSerializada });
    }

    // Ação 2: Editar informações descritivas da demanda
    if (action === "editar") {
      const isAutorPendente =
        docData.solicitanteUid === uid &&
        (docData.status || "pendentes") === "pendentes" &&
        permissoes.podeSolicitar;

      if (
        !isAutorPendente &&
        !permissoes.podeDesenvolver &&
        !permissoes.podeAprovar
      ) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Você não possui permissão para editar esta demanda.",
          },
          { status: 403 }
        );
      }

      const titulo =
        typeof body?.titulo === "string"
          ? body.titulo.trim()
          : docData.titulo || "";
      const descricao =
        typeof body?.descricao === "string"
          ? body.descricao.trim()
          : docData.descricao || "";
      const prioridade = PRIORIDADES_VALIDAS.includes(body?.prioridade)
        ? body.prioridade
        : docData.prioridade || "media";
      const tipoDemanda = TIPOS_DEMANDA_VALIDOS.includes(body?.tipoDemanda)
        ? body.tipoDemanda
        : docData.tipoDemanda || "melhoria";
      const modulo =
        typeof body?.modulo === "string" && body.modulo.trim()
          ? body.modulo.trim().slice(0, 80)
          : docData.modulo || "Geral / Plataforma";

      if (titulo.length < 3 || titulo.length > 160) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "O título da demanda deve ter entre 3 e 160 caracteres.",
          },
          { status: 400 }
        );
      }

      if (descricao.length < 5 || descricao.length > 5000) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error:
              "A descrição da demanda deve ter entre 5 e 5.000 caracteres.",
          },
          { status: 400 }
        );
      }

      const updates = {
        titulo,
        descricao,
        prioridade,
        tipoDemanda,
        modulo,
        atualizadoEm: agora,
        ...orgBackfill,
      };

      await docRef.update(updates);

      const demandaSerializada = serializeDemanda(
        id,
        {
          ...docData,
          ...updates,
        },
        creatorProfile
      );

      await auditLog("PLANNER_DEMANDA_EDITADA", {
        ip,
        uid,
        demandaId: id,
        protocolo: demandaSerializada.protocolo,
      });

      return NextResponse.json({ demanda: demandaSerializada });
    }

    // Ação 3: Aprovar ou recusar testes em homologação (quando em "em_revisao")
    if (action === "revisar_homologacao") {
      const statusAtual = STATUS_VALIDOS.includes(docData.status)
        ? docData.status
        : "pendentes";

      if (statusAtual !== "em_revisao") {
        return NextResponse.json(
          {
            code: "INVALID_STATE",
            error:
              "Apenas demandas na etapa Em Revisão podem ser validadas em homologação.",
          },
          { status: 400 }
        );
      }

      const isSolicitante = docData.solicitanteUid === uid;
      if (!isSolicitante && !permissoes.podeAprovar) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "Apenas o solicitante ou usuários com permissão de aprovação podem aprovar ou recusar testes em homologação.",
          },
          { status: 403 }
        );
      }

      if (typeof body?.revisaoAprovada !== "boolean") {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error:
              "Informe se os testes em homologação foram aprovados ou recusados.",
          },
          { status: 400 }
        );
      }

      const aprovada = body.revisaoAprovada;
      const motivo =
        typeof body?.motivo === "string"
          ? body.motivo.trim().slice(0, 2000)
          : "";

      const mensagemPadrao = aprovada
        ? `Testes em homologação aprovados por ${actor.nome}. Pronta para fechamento em produção.`
        : `Testes em homologação recusados por ${actor.nome}.`;
      const mensagemEvento = motivo || mensagemPadrao;

      const historicoAtual = Array.isArray(docData.historico)
        ? docData.historico
        : [];

      const novoEvento = {
        id: gerarEventoId(),
        tipo: "revisao_homologacao",
        deStatus: "em_revisao",
        paraStatus: "em_revisao",
        revisaoAprovada: aprovada,
        autorUid: uid,
        autorNome: actor.nome,
        autorEmail: actor.email,
        mensagem: mensagemEvento,
        data: agora,
      };

      const updates = {
        revisaoStatus: aprovada ? "aprovada" : "recusada",
        revisaoAprovada: aprovada,
        revisaoMotivo: motivo,
        revisadoPorUid: uid,
        revisadoPorNome: actor.nome,
        revisadoEm: agora,
        atualizadoEm: agora,
        historico: [...historicoAtual, novoEvento],
        ...orgBackfill,
      };

      await docRef.update(updates);

      const demandaSerializada = serializeDemanda(
        id,
        {
          ...docData,
          ...updates,
        },
        creatorProfile
      );

      await auditLog("PLANNER_DEMANDA_REVISAO_HOMOLOGACAO", {
        ip,
        uid,
        demandaId: id,
        protocolo: demandaSerializada.protocolo,
        revisaoAprovada: aprovada,
        comMotivo: Boolean(motivo),
      });

      const webhookResult = await notificarPowerAutomateDemanda({
        demanda: demandaSerializada,
        tipo: "alteracao",
        emailDev: demandaSerializada.emailDev || "",
        nomeDev: demandaSerializada.nomeDev || "",
        mensagem: mensagemEvento,
        statusAnterior: "em_revisao",
        statusOverride: "Revisado",
        statusCodigoOverride: "revisado",
        revisaoAprovada: aprovada,
        revisaoMotivo: motivo,
        revisadoPorNome: actor.nome,
      });

      return NextResponse.json({
        demanda: demandaSerializada,
        webhookEnviado: webhookResult.sent,
      });
    }

    // Ação 4 (padrão): Movimentação entre etapas do Kanban ("mover")
    const novoStatus =
      typeof body?.novoStatus === "string" ? body.novoStatus.trim() : "";
    const mensagem =
      typeof body?.mensagem === "string"
        ? body.mensagem.trim().slice(0, 2000)
        : "";

    if (!STATUS_VALIDOS.includes(novoStatus)) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Etapa de destino inválida.",
        },
        { status: 400 }
      );
    }

    const statusAtual = STATUS_VALIDOS.includes(docData.status)
      ? docData.status
      : "pendentes";

    const revisaoAprovadaAtual =
      typeof docData.revisaoAprovada === "boolean"
        ? docData.revisaoAprovada
        : null;

    const validacao = validarPermissaoMovimentacao({
      statusAtual,
      novoStatus,
      permissoes,
      revisaoAprovada: revisaoAprovadaAtual,
    });

    if (!validacao.ok) {
      return NextResponse.json(
        {
          code: validacao.code || "FORBIDDEN",
          error: validacao.error.trim(),
        },
        { status: validacao.status || 403 }
      );
    }

    const tipoAutomate =
      novoStatus === "concluidas" ? "conclusao" : "alteracao";

    const historicoAtual = Array.isArray(docData.historico)
      ? docData.historico
      : [];

    const novoEvento = {
      id: gerarEventoId(),
      tipo: tipoAutomate,
      deStatus: statusAtual,
      paraStatus: novoStatus,
      autorUid: uid,
      autorNome: actor.nome,
      autorEmail: actor.email,
      mensagem,
      data: agora,
    };

    const updates = {
      status: novoStatus,
      atualizadoEm: agora,
      historico: [...historicoAtual, novoEvento],
      ...orgBackfill,
    };

    // Registra aprovação quando sai de "pendentes"
    if (statusAtual === "pendentes" && novoStatus !== "pendentes") {
      updates.aprovadoPorUid = uid;
      updates.aprovadoPorNome = actor.nome;
      updates.aprovadoEm = agora;
    }

    // Vincula o desenvolvedor responsável quando quem move tem pode_desenvolver_demandas em etapas técnicas
    if (
      permissoes.podeDesenvolver &&
      ["em_andamento", "em_revisao", "concluidas"].includes(novoStatus)
    ) {
      updates.devUid = uid;
      updates.nomeDev = actor.nome;
      updates.emailDev = actor.email;
    }

    // Controla data de finalização
    if (novoStatus === "concluidas") {
      updates.dataFinalizacao = agora;
    } else {
      updates.dataFinalizacao = null;
    }

    // Controla estado de revisão em homologação ao entrar/voltar de etapas
    if (novoStatus === "em_revisao") {
      updates.revisaoStatus = "pendente";
      updates.revisaoAprovada = null;
      updates.revisaoMotivo = "";
      updates.revisadoPorUid = "";
      updates.revisadoPorNome = "";
      updates.revisadoEm = null;
    } else if (["pendentes", "aprovadas", "em_andamento"].includes(novoStatus)) {
      updates.revisaoStatus = null;
      updates.revisaoAprovada = null;
      updates.revisaoMotivo = "";
      updates.revisadoPorUid = "";
      updates.revisadoPorNome = "";
      updates.revisadoEm = null;
    }

    if (mensagem) {
      updates.ultimaMensagemDev = mensagem;
    }

    await docRef.update(updates);

    const demandaSerializada = serializeDemanda(
      id,
      {
        ...docData,
        ...updates,
      },
      creatorProfile
    );

    await auditLog("PLANNER_DEMANDA_MOVIDA", {
      ip,
      uid,
      demandaId: id,
      protocolo: demandaSerializada.protocolo,
      deStatus: statusAtual,
      paraStatus: novoStatus,
      tipoAutomate,
      comMensagem: Boolean(mensagem),
    });

    const webhookResult = await notificarPowerAutomateDemanda({
      demanda: demandaSerializada,
      tipo: tipoAutomate,
      emailDev: demandaSerializada.emailDev || actor.email,
      nomeDev: demandaSerializada.nomeDev || actor.nome,
      mensagem,
      statusAnterior: statusAtual,
    });

    return NextResponse.json({
      demanda: demandaSerializada,
      webhookEnviado: webhookResult.sent,
    });
  } catch (error) {
    console.error("[PLANNER_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro interno ao atualizar a demanda.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/planner?id=... -> Exclui demanda pendente do próprio autor ou por gestão autorizada
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "planner", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const uid = auth.access.uid;
    const permissoes = resolvePlannerPermissions(auth.access);

    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();

    if (!id) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificador da demanda é obrigatório.",
        },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(DEMANDAS_COLLECTION).doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Demanda não encontrada." },
        { status: 404 }
      );
    }

    const docData = docSnap.data() || {};
    const statusAtual = docData.status || "pendentes";

    const isAutorPendente =
      docData.solicitanteUid === uid &&
      statusAtual === "pendentes" &&
      permissoes.podeSolicitar;

    const isGestorCompleto =
      permissoes.podeVerTodas &&
      permissoes.podeAprovar &&
      permissoes.podeDesenvolver;

    if (!isAutorPendente && !isGestorCompleto) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Apenas o solicitante (enquanto pendente) ou gestores autorizados podem remover demandas.",
        },
        { status: 403 }
      );
    }

    await docRef.delete();

    await auditLog("PLANNER_DEMANDA_EXCLUIDA", {
      ip,
      uid,
      demandaId: id,
      protocolo: docData.protocolo || "",
      statusAnterior: statusAtual,
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("[PLANNER_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro interno ao excluir a demanda.",
      },
      { status: 500 }
    );
  }
}
