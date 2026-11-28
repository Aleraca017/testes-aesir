import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const PLANTAO_ATUAL_COLLECTION = "dips_plantao_atual";
const PLANTAO_ATUAL_DOC = "ativo";
const PLANTAO_HISTORICO_COLLECTION = "dips_plantao_historico";
const PLANTAO_QUADROS_COLLECTION = "dips_plantao_quadros";
const PLANTAO_QUADROS_DOC = "geral";
const MAX_LOGS = 120;

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

async function resolveUsuarioInfo(auth) {
  const session = await getSession().catch(() => null);
  const uid = auth.access?.uid || session?.uid || "";
  let nome = session?.name || "";
  let email = session?.email || "";

  if (uid && adminDb && (!nome || !email)) {
    try {
      const userSnap = await adminDb.collection("usuarios").doc(uid).get();
      if (userSnap.exists) {
        const u = userSnap.data() || {};
        if (!nome) nome = u.nome || u.nomeCompleto || "";
        if (!email) email = u.email || "";
      }
    } catch {
      // fallback silencioso
    }
  }

  return {
    uid,
    email: email || "sem-email",
    nome: nome || email || uid || "Operador",
  };
}

function getPeriodoBr(dateInput) {
  try {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return "Diurno";
    const hourStr = new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    }).format(d);
    const hour = Number.parseInt(hourStr, 10);
    return hour >= 6 && hour < 18 ? "Diurno" : "Noturno";
  } catch {
    return "Diurno";
  }
}

function appendLog(logs = [], entry) {
  const agoraIso = new Date().toISOString();
  const next = [
    {
      id: randomUUID(),
      ...entry,
      periodo: entry.periodo || getPeriodoBr(agoraIso),
      dataHora: agoraIso,
    },
    ...(Array.isArray(logs) ? logs : []),
  ];
  return next.slice(0, MAX_LOGS);
}

function formatPlantaoAtual(data) {
  if (!data) return null;
  return {
    inicio: serializeTimestamp(data.inicio),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
    usuarioId: data.usuarioId || "",
    usuarioEmail: data.usuarioEmail || "",
    usuarioNome: data.usuarioNome || "",
    possuiSiteComProblema: Boolean(data.possuiSiteComProblema),
    sitesComProblemas: Array.isArray(data.sitesComProblemas)
      ? data.sitesComProblemas
      : [],
    sitesComProblemasTexto: data.sitesComProblemasTexto || "",
    informacaoProximoPlantonista: data.informacaoProximoPlantonista || "",
  };
}

function formatQuadros(data = {}, { canManage = false, uid = "", cutoffMs = 0, logsLimit = 10 } = {}) {
  const rawLogs = Array.isArray(data.historicoLogs) ? data.historicoLogs : [];
  const filteredLogs = rawLogs
    .filter((log) => {
      if (!canManage && log?.usuario?.uid !== uid) return false;
      if (cutoffMs > 0 && log?.dataHora) {
        const ms = new Date(log.dataHora).getTime();
        if (Number.isFinite(ms) && ms < cutoffMs) return false;
      }
      return true;
    })
    .map((log) => ({
      ...log,
      periodo: log.periodo || getPeriodoBr(log.dataHora),
    }));

  const cap = canManage ? logsLimit : 10;
  const visibleLogs = filteredLogs.slice(0, cap);

  return {
    informacoesGerais: Array.isArray(data.informacoesGerais)
      ? data.informacoesGerais
      : [],
    anotacoesGerais: Array.isArray(data.anotacoesGerais)
      ? data.anotacoesGerais
      : [],
    historicoLogs: visibleLogs,
    hasMoreLogs: canManage && filteredLogs.length > cap,
  };
}

function formatHistoricoDoc(doc) {
  const d = doc.data() || {};
  const inicioIso = serializeTimestamp(d.inicio);
  return {
    id: doc.id,
    usuarioNome: d.usuarioNome || "",
    usuarioEmail: d.usuarioEmail || "",
    inicio: inicioIso,
    fim: serializeTimestamp(d.fim),
    periodo: d.periodo || getPeriodoBr(inicioIso),
    duracaoMinutos: Number(d.duracaoMinutos || 0),
    possuiSiteComProblema: Boolean(d.possuiSiteComProblema),
    sitesComProblemasTexto: d.sitesComProblemasTexto || "",
    informacaoProximoPlantonista: d.informacaoProximoPlantonista || "",
    derrubado: Boolean(d.derrubado),
    encerradoPorNome: d.encerradoPor?.nome || "",
  };
}

async function fetchPlantoesHistorico({ canManage, uid, cursorFimIso = "" }) {
  if (canManage) {
    let query = centraisDb
      .collection(PLANTAO_HISTORICO_COLLECTION)
      .orderBy("fim", "desc");

    if (cursorFimIso) {
      const d = new Date(cursorFimIso);
      if (!Number.isNaN(d.getTime())) {
        query = query.startAfter(Timestamp.fromDate(d));
      }
    }

    const snap = await query.limit(11).get();
    const docs = snap.docs;
    const hasMore = docs.length > 10;
    const items = docs.slice(0, 10).map(formatHistoricoDoc);
    return { items, hasMore };
  }

  // Sem permissão de gestor: apenas os últimos 10 do próprio usuário
  try {
    const snap = await centraisDb
      .collection(PLANTAO_HISTORICO_COLLECTION)
      .where("usuarioId", "==", uid)
      .orderBy("fim", "desc")
      .limit(10)
      .get();
    return { items: snap.docs.map(formatHistoricoDoc), hasMore: false };
  } catch {
    // Fallback caso índice composto (usuarioId + fim) não exista ainda
    const snap = await centraisDb
      .collection(PLANTAO_HISTORICO_COLLECTION)
      .orderBy("fim", "desc")
      .limit(50)
      .get();
    const items = snap.docs
      .filter((doc) => doc.data()?.usuarioId === uid)
      .slice(0, 10)
      .map(formatHistoricoDoc);
    return { items, hasMore: false };
  }
}

// GET /api/inteligencia/telecom/plantao/atual
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");

    // Carrega sites_odeen sob demanda quando o plantonista marca problemas em site
    if (scope === "sites") {
      if (!adminDb) {
        return NextResponse.json(
          { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
          { status: 503 }
        );
      }
      const snap = await adminDb
        .collection("sites_odeen")
        .select("nome", "msan", "ativo")
        .get();
      const sites = [];
      snap.forEach((doc) => {
        const d = doc.data() || {};
        if (d.ativo === false) return;
        sites.push({
          id: doc.id,
          nome: typeof d.nome === "string" ? d.nome : doc.id,
          msan: typeof d.msan === "string" ? d.msan : "",
        });
      });
      sites.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ sites });
    }

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco 'centrais' indisponível." },
        { status: 503 }
      );
    }

    const cursorFimIso = (searchParams.get("plantoesBefore") || "").trim();
    const logsLimitParam = Number.parseInt(
      searchParams.get("logsLimit") || "10",
      10
    );
    const logsLimit = Number.isFinite(logsLimitParam)
      ? Math.max(10, Math.min(120, logsLimitParam))
      : 10;

    const usuario = await resolveUsuarioInfo(auth);
    const canManage = hasPermission(auth.access, "gerenciar_plantao_dips", {
      strict: true,
    });

    // Paginação incremental (+10) exclusiva para usuários com gerenciar_plantao_dips
    if (scope === "more_plantoes") {
      if (!canManage) {
        return NextResponse.json(
          { code: "FORBIDDEN", error: "Sem permissão para carregar mais plantões." },
          { status: 403 }
        );
      }
      const { items, hasMore } = await fetchPlantoesHistorico({
        canManage: true,
        uid: usuario.uid,
        cursorFimIso,
      });
      return NextResponse.json({
        ultimosPlantoes: items,
        hasMorePlantoes: hasMore,
      });
    }

    const [atualSnap, quadrosSnap, historicoRes] = await Promise.all([
      centraisDb
        .collection(PLANTAO_ATUAL_COLLECTION)
        .doc(PLANTAO_ATUAL_DOC)
        .get(),
      centraisDb
        .collection(PLANTAO_QUADROS_COLLECTION)
        .doc(PLANTAO_QUADROS_DOC)
        .get(),
      fetchPlantoesHistorico({ canManage, uid: usuario.uid }),
    ]);

    const plantaoRaw = atualSnap.exists ? atualSnap.data() : null;
    const isOwner = Boolean(plantaoRaw && plantaoRaw.usuarioId === usuario.uid);
    const bloqueado = Boolean(plantaoRaw && !isOwner && !canManage);

    if (bloqueado) {
      return NextResponse.json({
        bloqueado: true,
        podeGerenciar: false,
        isOwner: false,
        meuUsuario: usuario,
        plantaoResumo: {
          usuarioNome: plantaoRaw.usuarioNome || "Operador",
          inicio: serializeTimestamp(plantaoRaw.inicio),
        },
        plantaoAtual: null,
        quadros: null,
        ultimosPlantoes: [],
        hasMorePlantoes: false,
      });
    }

    // Limita os logs exibidos aos últimos 10 plantões
    const ultimosPlantoes = historicoRes.items;
    const oldestShift = ultimosPlantoes[ultimosPlantoes.length - 1];
    const cutoffMs = oldestShift?.inicio
      ? new Date(oldestShift.inicio).getTime()
      : 0;

    return NextResponse.json({
      bloqueado: false,
      podeGerenciar: canManage,
      isOwner,
      meuUsuario: usuario,
      plantaoAtual: formatPlantaoAtual(plantaoRaw),
      quadros: formatQuadros(quadrosSnap.exists ? quadrosSnap.data() : {}, {
        canManage,
        uid: usuario.uid,
        cutoffMs: Number.isFinite(cutoffMs) ? cutoffMs : 0,
        logsLimit,
      }),
      ultimosPlantoes,
      hasMorePlantoes: historicoRes.hasMore,
    });
  } catch (error) {
    console.error("[PLANTAO_ATUAL_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao consultar plantão." },
      { status: 500 }
    );
  }
}

// POST /api/inteligencia/telecom/plantao/atual
// Assumir plantão (cria documento em dips_plantao_atual/ativo de forma atômica)
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco 'centrais' indisponível." },
        { status: 503 }
      );
    }

    const usuario = await resolveUsuarioInfo(auth);
    const agora = Timestamp.now();
    const atualRef = centraisDb
      .collection(PLANTAO_ATUAL_COLLECTION)
      .doc(PLANTAO_ATUAL_DOC);
    const quadrosRef = centraisDb
      .collection(PLANTAO_QUADROS_COLLECTION)
      .doc(PLANTAO_QUADROS_DOC);

    const txResult = await centraisDb.runTransaction(async (tx) => {
      const atualSnap = await tx.get(atualRef);
      if (atualSnap.exists) {
        return { ok: false, holder: atualSnap.data()?.usuarioNome || "outro operador" };
      }

      const quadrosSnap = await tx.get(quadrosRef);
      const quadrosData = quadrosSnap.exists ? quadrosSnap.data() || {} : {};

      const novoPlantao = {
        inicio: agora,
        atualizadoEm: agora,
        usuarioId: usuario.uid,
        usuarioEmail: usuario.email,
        usuarioNome: usuario.nome,
        possuiSiteComProblema: false,
        sitesComProblemas: [],
        sitesComProblemasTexto: "",
        informacaoProximoPlantonista: "",
      };

      tx.set(atualRef, novoPlantao);
      tx.set(
        quadrosRef,
        {
          informacoesGerais: Array.isArray(quadrosData.informacoesGerais)
            ? quadrosData.informacoesGerais
            : [],
          anotacoesGerais: Array.isArray(quadrosData.anotacoesGerais)
            ? quadrosData.anotacoesGerais
            : [],
          historicoLogs: appendLog(quadrosData.historicoLogs, {
            tipo: "plantao_aberto",
            descricao: `${usuario.nome} assumiu o plantão.`,
            usuario,
          }),
        },
        { merge: true }
      );

      return { ok: true, novoPlantao };
    });

    if (!txResult.ok) {
      return NextResponse.json(
        {
          code: "CONFLICT",
          error: `Já existe um plantão em andamento por ${txResult.holder}.`,
        },
        { status: 409 }
      );
    }

    await auditLog("dips_plantao_assumido", {
      ip,
      uid: usuario.uid,
      usuarioNome: usuario.nome,
    });

    return NextResponse.json(
      {
        success: true,
        plantaoAtual: formatPlantaoAtual(txResult.novoPlantao),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[PLANTAO_ATUAL_POST]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao assumir plantão." },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/telecom/plantao/atual
// Ações: salvar_dados | encerrar | derrubar | adicionar_info | ler_info | adicionar_anotacao | remover_anotacao
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco 'centrais' indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "").trim();
    const usuario = await resolveUsuarioInfo(auth);
    const canManage = hasPermission(auth.access, "gerenciar_plantao_dips", {
      strict: true,
    });

    const atualRef = centraisDb
      .collection(PLANTAO_ATUAL_COLLECTION)
      .doc(PLANTAO_ATUAL_DOC);
    const quadrosRef = centraisDb
      .collection(PLANTAO_QUADROS_COLLECTION)
      .doc(PLANTAO_QUADROS_DOC);

    const [atualSnap, quadrosSnap] = await Promise.all([
      atualRef.get(),
      quadrosRef.get(),
    ]);

    if (!atualSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Não há plantão em andamento no momento." },
        { status: 404 }
      );
    }

    const atual = atualSnap.data() || {};
    const isOwner = atual.usuarioId === usuario.uid;

    if (action === "derrubar") {
      if (!canManage) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Permissão 'gerenciar_plantao_dips' necessária para derrubar o plantonista.",
          },
          { status: 403 }
        );
      }
    } else if (!isOwner && !canManage) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "O plantão está bloqueado para outro operador em andamento.",
        },
        { status: 403 }
      );
    }

    const quadros = quadrosSnap.exists ? quadrosSnap.data() || {} : {};
    const agora = Timestamp.now();

    if (action === "salvar_dados") {
      const possuiSiteComProblema = Boolean(body?.possuiSiteComProblema);
      const sitesComProblemas = Array.isArray(body?.sitesComProblemas)
        ? body.sitesComProblemas
            .filter((s) => s && typeof s === "object" && s.siteId)
            .map((s) => ({
              siteId: String(s.siteId),
              siteNome: String(s.siteNome || ""),
              msan: String(s.msan || ""),
              observacao: String(s.observacao || "").trim(),
            }))
        : [];
      const sitesComProblemasTexto = String(
        body?.sitesComProblemasTexto || ""
      ).trim();
      const informacaoProximoPlantonista = String(
        body?.informacaoProximoPlantonista || ""
      ).trim();

      await atualRef.update({
        possuiSiteComProblema,
        sitesComProblemas: possuiSiteComProblema ? sitesComProblemas : [],
        sitesComProblemasTexto: possuiSiteComProblema ? sitesComProblemasTexto : "",
        informacaoProximoPlantonista,
        atualizadoEm: agora,
      });

      const updated = (await atualRef.get()).data();
      return NextResponse.json({
        success: true,
        plantaoAtual: formatPlantaoAtual(updated),
      });
    }

    if (action === "adicionar_info") {
      const titulo = String(body?.titulo || "").trim();
      const mensagem = String(body?.mensagem || "").trim();
      if (!titulo || !mensagem) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Título e mensagem são obrigatórios." },
          { status: 400 }
        );
      }

      const novaInfo = {
        id: randomUUID(),
        titulo,
        mensagem,
        adicionadoPor: usuario,
        adicionadoEm: new Date().toISOString(),
        leituras: [],
      };

      const informacoesGerais = [
        novaInfo,
        ...(Array.isArray(quadros.informacoesGerais) ? quadros.informacoesGerais : []),
      ];
      const historicoLogs = appendLog(quadros.historicoLogs, {
        tipo: "info_adicionada",
        descricao: `${usuario.nome} adicionou o aviso "${titulo}".`,
        usuario,
      });

      await quadrosRef.set(
        {
          informacoesGerais,
          anotacoesGerais: Array.isArray(quadros.anotacoesGerais)
            ? quadros.anotacoesGerais
            : [],
          historicoLogs,
        },
        { merge: true }
      );

      return NextResponse.json({
        success: true,
        quadros: formatQuadros(
          { ...quadros, informacoesGerais, historicoLogs },
          { canManage, uid: usuario.uid }
        ),
      });
    }

    if (action === "ler_info") {
      const infoId = String(body?.infoId || "").trim();
      const list = Array.isArray(quadros.informacoesGerais)
        ? quadros.informacoesGerais
        : [];
      const target = list.find((i) => i.id === infoId);
      if (!target) {
        return NextResponse.json(
          { code: "NOT_FOUND", error: "Informação não encontrada." },
          { status: 404 }
        );
      }

      const jaLeu = (target.leituras || []).some((l) => l.uid === usuario.uid);
      if (jaLeu) {
        return NextResponse.json({
          success: true,
          quadros: formatQuadros(quadros, { canManage, uid: usuario.uid }),
        });
      }

      const informacoesGerais = list.map((item) =>
        item.id === infoId
          ? {
              ...item,
              leituras: [
                ...(Array.isArray(item.leituras) ? item.leituras : []),
                { ...usuario, lidoEm: new Date().toISOString() },
              ],
            }
          : item
      );

      const historicoLogs = appendLog(quadros.historicoLogs, {
        tipo: "info_lida",
        descricao: `${usuario.nome} marcou como lido o aviso "${target.titulo}".`,
        usuario,
      });

      await quadrosRef.set(
        {
          informacoesGerais,
          anotacoesGerais: Array.isArray(quadros.anotacoesGerais)
            ? quadros.anotacoesGerais
            : [],
          historicoLogs,
        },
        { merge: true }
      );

      return NextResponse.json({
        success: true,
        quadros: formatQuadros(
          { ...quadros, informacoesGerais, historicoLogs },
          { canManage, uid: usuario.uid }
        ),
      });
    }

    if (action === "adicionar_anotacao") {
      const texto = String(body?.texto || "").trim();
      if (!texto) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Digite o texto da anotação." },
          { status: 400 }
        );
      }

      const novaAnotacao = {
        id: randomUUID(),
        texto,
        adicionadoPor: usuario,
        adicionadoEm: new Date().toISOString(),
        removida: false,
      };

      const anotacoesGerais = [
        novaAnotacao,
        ...(Array.isArray(quadros.anotacoesGerais) ? quadros.anotacoesGerais : []),
      ];
      const historicoLogs = appendLog(quadros.historicoLogs, {
        tipo: "anotacao_adicionada",
        descricao: `${usuario.nome} adicionou anotação: "${texto.slice(0, 80)}".`,
        usuario,
      });

      await quadrosRef.set(
        {
          informacoesGerais: Array.isArray(quadros.informacoesGerais)
            ? quadros.informacoesGerais
            : [],
          anotacoesGerais,
          historicoLogs,
        },
        { merge: true }
      );

      return NextResponse.json({
        success: true,
        quadros: formatQuadros(
          { ...quadros, anotacoesGerais, historicoLogs },
          { canManage, uid: usuario.uid }
        ),
      });
    }

    if (action === "remover_anotacao") {
      const anotacaoId = String(body?.anotacaoId || "").trim();
      const list = Array.isArray(quadros.anotacoesGerais)
        ? quadros.anotacoesGerais
        : [];
      const target = list.find((a) => a.id === anotacaoId && !a.removida);
      if (!target) {
        return NextResponse.json(
          { code: "NOT_FOUND", error: "Anotação não encontrada." },
          { status: 404 }
        );
      }

      // Mantém registro marcado como removida ou remove da lista ativa mantendo log completo
      const anotacoesGerais = list.filter((a) => a.id !== anotacaoId);
      const historicoLogs = appendLog(quadros.historicoLogs, {
        tipo: "anotacao_removida",
        descricao: `${usuario.nome} removeu a anotação de ${
          target.adicionadoPor?.nome || "operador"
        }: "${String(target.texto || "").slice(0, 80)}".`,
        usuario,
      });

      await quadrosRef.set(
        {
          informacoesGerais: Array.isArray(quadros.informacoesGerais)
            ? quadros.informacoesGerais
            : [],
          anotacoesGerais,
          historicoLogs,
        },
        { merge: true }
      );

      return NextResponse.json({
        success: true,
        quadros: formatQuadros(
          { ...quadros, anotacoesGerais, historicoLogs },
          { canManage, uid: usuario.uid }
        ),
      });
    }

    if (action === "encerrar" || action === "derrubar") {
      const isDerrubado = action === "derrubar";
      const motivoDerrubada = isDerrubado
        ? String(body?.motivo || "Encerramento administrativo").trim()
        : "";

      const possuiSiteComProblema =
        typeof body?.possuiSiteComProblema === "boolean"
          ? body.possuiSiteComProblema
          : Boolean(atual.possuiSiteComProblema);
      const sitesComProblemas = Array.isArray(body?.sitesComProblemas)
        ? body.sitesComProblemas
        : Array.isArray(atual.sitesComProblemas)
        ? atual.sitesComProblemas
        : [];
      const sitesComProblemasTexto =
        typeof body?.sitesComProblemasTexto === "string"
          ? body.sitesComProblemasTexto.trim()
          : atual.sitesComProblemasTexto || "";
      const informacaoProximoPlantonista =
        typeof body?.informacaoProximoPlantonista === "string"
          ? body.informacaoProximoPlantonista.trim()
          : atual.informacaoProximoPlantonista || "";

      const inicioDate =
        typeof atual.inicio?.toDate === "function"
          ? atual.inicio.toDate()
          : new Date();
      const duracaoMinutos = Math.max(
        0,
        Math.round((Date.now() - inicioDate.getTime()) / 60000)
      );
      const periodo = getPeriodoBr(inicioDate);

      const historicoLogs = appendLog(quadros.historicoLogs, {
        tipo: isDerrubado ? "plantao_derrubado" : "plantao_fechado",
        descricao: isDerrubado
          ? `${usuario.nome} derrubou o plantão de ${atual.usuarioNome}. Motivo: ${motivoDerrubada}`
          : `${usuario.nome} encerrou o plantão (${duracaoMinutos} min).`,
        usuario,
        periodo,
      });

      const batch = centraisDb.batch();
      const histRef = centraisDb.collection(PLANTAO_HISTORICO_COLLECTION).doc();
      batch.set(histRef, {
        inicio: atual.inicio || agora,
        fim: agora,
        periodo,
        duracaoMinutos,
        usuarioId: atual.usuarioId || "",
        usuarioEmail: atual.usuarioEmail || "",
        usuarioNome: atual.usuarioNome || "",
        possuiSiteComProblema,
        sitesComProblemas: possuiSiteComProblema ? sitesComProblemas : [],
        sitesComProblemasTexto: possuiSiteComProblema
          ? sitesComProblemasTexto
          : "",
        informacaoProximoPlantonista,
        derrubado: isDerrubado,
        motivoDerrubada,
        encerradoPor: usuario,
        informacoesGeraisSnapshot: Array.isArray(quadros.informacoesGerais)
          ? quadros.informacoesGerais
          : [],
        anotacoesGeraisSnapshot: Array.isArray(quadros.anotacoesGerais)
          ? quadros.anotacoesGerais
          : [],
        criadoEm: agora,
      });
      batch.delete(atualRef);
      batch.set(
        quadrosRef,
        {
          informacoesGerais: Array.isArray(quadros.informacoesGerais)
            ? quadros.informacoesGerais
            : [],
          anotacoesGerais: Array.isArray(quadros.anotacoesGerais)
            ? quadros.anotacoesGerais
            : [],
          historicoLogs,
        },
        { merge: true }
      );
      await batch.commit();

      await auditLog(
        isDerrubado ? "dips_plantao_derrubado" : "dips_plantao_encerrado",
        {
          ip,
          uid: usuario.uid,
          plantonistaUid: atual.usuarioId,
          duracaoMinutos,
        }
      );

      return NextResponse.json({
        success: true,
        encerrado: true,
        plantaoAtual: null,
      });
    }

    return NextResponse.json(
      { code: "INVALID_INPUT", error: "Ação inválida." },
      { status: 400 }
    );
  } catch (error) {
    console.error("[PLANTAO_ATUAL_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao atualizar plantão." },
      { status: 500 }
    );
  }
}
