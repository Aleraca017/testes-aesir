import "server-only";
import { adminDb } from "@/lib/firebase";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";
import { normalizeTicketAnalistas } from "@/lib/ticket-analistas";

export function toIsoStringOrNull(val) {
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

export function normalizeText(str) {
  if (typeof str !== "string") return "";
  return str
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function normalizeTicketStatus(rawStatus) {
  const norm = normalizeText(String(rawStatus || "pendente"));

  if (!norm || norm === "pendente" || norm === "aberto") return "pendente";
  if (norm.includes("suspens")) return "suspenso";
  if (
    norm.includes("analise") ||
    norm.includes("tratativa") ||
    norm.includes("andamento")
  ) {
    return "análise";
  }
  if (norm.includes("campo")) return "campo";
  if (norm === "concluido" || norm === "concluida" || norm === "finalizado") {
    return "concluído";
  }
  if (norm.includes("cancelad") && norm.includes("cliente")) {
    return "cancelado cliente";
  }
  if (norm.includes("cancelad") && norm.includes("interno")) {
    return "cancelado interno";
  }
  if (norm.includes("cancelad")) return "cancelado interno";
  return "pendente";
}

export function isTicketCancelled(normalizedStatus) {
  return (
    normalizedStatus === "cancelado cliente" ||
    normalizedStatus === "cancelado interno"
  );
}

export function isTicketFinalized(normalizedStatus) {
  return (
    normalizedStatus === "concluído" || isTicketCancelled(normalizedStatus)
  );
}

/**
 * Converte o status interno do ticket para a visão externa do cliente.
 * Tanto "cancelado cliente" quanto "cancelado interno" são exibidos apenas como "Cancelado".
 */
export function formatStatusForClient(rawStatus, rawConclusao = "") {
  const normalized = normalizeTicketStatus(rawStatus);
  const conclusaoLimpa =
    typeof rawConclusao === "string" ? rawConclusao.trim() : "";

  if (isTicketCancelled(normalized)) {
    return {
      statusCliente: "cancelado",
      statusExibicao: "Cancelado",
      isCancelado: true,
      isFinalizado: true,
      podeCancelar: false,
    };
  }

  if (normalized === "concluído") {
    return {
      statusCliente: "concluído",
      statusExibicao: conclusaoLimpa
        ? `Concluído - ${conclusaoLimpa}`
        : "Concluído",
      isCancelado: false,
      isFinalizado: true,
      podeCancelar: false,
    };
  }

  if (normalized === "suspenso") {
    return {
      statusCliente: "suspenso",
      statusExibicao: "Suspenso",
      isCancelado: false,
      isFinalizado: false,
      podeCancelar: true,
    };
  }

  if (normalized === "campo") {
    return {
      statusCliente: "campo",
      statusExibicao: "Campo",
      isCancelado: false,
      isFinalizado: false,
      podeCancelar: true,
    };
  }

  if (normalized === "análise") {
    return {
      statusCliente: "análise",
      statusExibicao: "Análise",
      isCancelado: false,
      isFinalizado: false,
      podeCancelar: true,
    };
  }

  return {
    statusCliente: "pendente",
    statusExibicao: "Pendente",
    isCancelado: false,
    isFinalizado: false,
    podeCancelar: true,
  };
}

/**
 * Sanitiza o mapa de visibilidade entre times seguindo exatamente a regra de gerencia/clientes.
 * Cada time sempre enxerga as próprias solicitações, além dos times explicitamente liberados.
 */
export function sanitizeVisibilidadeTimes(visibilidadeTimes, clienteTimes) {
  const result = {};
  const validList = Array.isArray(clienteTimes)
    ? clienteTimes
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter(Boolean)
    : [];
  const validSet = new Set(validList);
  if (validSet.size === 0) return result;

  const rawMap =
    visibilidadeTimes && typeof visibilidadeTimes === "object"
      ? visibilidadeTimes
      : {};

  for (const timeOrigem of validSet) {
    const listaRaw = Array.isArray(rawMap[timeOrigem])
      ? rawMap[timeOrigem]
      : [timeOrigem];
    const filtrados = Array.from(
      new Set(
        listaRaw
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter((t) => validSet.has(t))
      )
    );
    if (!filtrados.includes(timeOrigem)) {
      filtrados.unshift(timeOrigem);
    }
    result[timeOrigem] = filtrados;
  }

  return result;
}

/**
 * Resolve o contexto do usuário autenticado e suas regras de visibilidade de cliente e times.
 */
export async function resolveClienteHistoricoContext({
  auth,
  queryClienteId = "",
}) {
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

  const isUsuarioCliente =
    Boolean(userClienteId) || auth.access.role === "cliente";

  // Usuários vinculados a cliente (ou com role cliente) ficam estritamente travados ao seu clienteId
  const activeClienteId = isUsuarioCliente
    ? userClienteId
    : typeof queryClienteId === "string" && queryClienteId.trim()
    ? queryClienteId.trim()
    : null;

  const usuarioBase = {
    uid,
    nome: userData.nome || userData.email || "Cliente",
    email: userData.email || "",
    cargo: userData.cargo || "",
    role: auth.access.role,
    isAdmin: auth.access.isAdmin,
    isUsuarioCliente,
    clienteId: userClienteId,
    timeCliente: userTimeCliente,
  };

  if (!activeClienteId) {
    return {
      usuario: usuarioBase,
      cliente: null,
      clienteTimes: [],
      visibilidadeMap: {},
      effectiveUserTime: null,
      isRestrictedByTeam: false,
      timesVisiveis: [],
    };
  }

  const clienteSnap = await adminDb
    .collection("clientes")
    .doc(activeClienteId)
    .get();

  if (!clienteSnap.exists) {
    return {
      usuario: usuarioBase,
      cliente: null,
      clienteTimes: [],
      visibilidadeMap: {},
      effectiveUserTime: userTimeCliente,
      isRestrictedByTeam: Boolean(isUsuarioCliente && userTimeCliente),
      timesVisiveis: userTimeCliente ? [userTimeCliente] : [],
    };
  }

  const clienteData = clienteSnap.data() || {};
  const clienteTimes = Array.isArray(clienteData.times)
    ? clienteData.times
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter(Boolean)
    : [];

  const visibilidadeMap = sanitizeVisibilidadeTimes(
    clienteData.visibilidadeTimes,
    clienteTimes
  );

  // Resolve o time efetivo do usuário cliente
  const effectiveUserTime = isUsuarioCliente
    ? userTimeCliente || (clienteTimes.length === 1 ? clienteTimes[0] : null)
    : null;

  const isRestrictedByTeam = Boolean(
    isUsuarioCliente && clienteTimes.length > 0 && effectiveUserTime
  );

  let timesVisiveis = [];
  if (clienteTimes.length > 0) {
    if (isRestrictedByTeam) {
      const matchedTeam =
        clienteTimes.find((t) => t === effectiveUserTime) ||
        clienteTimes.find(
          (t) => normalizeText(t) === normalizeText(effectiveUserTime)
        ) ||
        null;

      if (matchedTeam && Array.isArray(visibilidadeMap[matchedTeam])) {
        timesVisiveis = [...visibilidadeMap[matchedTeam]];
      } else {
        timesVisiveis = [effectiveUserTime];
      }

      if (
        !timesVisiveis.some(
          (t) => normalizeText(t) === normalizeText(effectiveUserTime)
        )
      ) {
        timesVisiveis.unshift(effectiveUserTime);
      }
    } else {
      timesVisiveis = [...clienteTimes];
    }
  }

  return {
    usuario: {
      ...usuarioBase,
      timeCliente: effectiveUserTime,
    },
    cliente: {
      id: clienteSnap.id,
      nome: clienteData.nome || "Cliente",
      corSistema: clienteData.corSistema || "#3b82f6",
      times: clienteTimes,
      visibilidadeTimes: visibilidadeMap,
    },
    clienteTimes,
    visibilidadeMap,
    effectiveUserTime,
    isRestrictedByTeam,
    timesVisiveis,
  };
}

/**
 * Valida se o contexto do usuário pode visualizar/interagir com um ticket específico.
 * Garante isolamento total por cliente e respeito à regra de visibilidade entre times.
 */
export function canContextAccessTicket(ctx, ticketData) {
  if (!ctx || !ticketData) return false;

  // Usuário interno sem cliente fixo (preview/suporte) pode visualizar quando autorizado na rota
  if (!ctx.usuario.isUsuarioCliente) {
    if (ctx.cliente?.id && ticketData.clienteId !== ctx.cliente.id) {
      return false;
    }
    return true;
  }

  // Usuário cliente: precisa ter cliente vinculado e o ticket deve pertencer exatamente a este cliente
  if (!ctx.cliente?.id || !ticketData.clienteId) return false;
  if (ticketData.clienteId !== ctx.cliente.id) return false;

  // Aplica regra de visibilidade entre times configurada em gerencia/clientes
  if (ctx.isRestrictedByTeam) {
    const ticketTime =
      typeof ticketData.timeCliente === "string"
        ? ticketData.timeCliente.trim()
        : "";

    if (ticketTime) {
      const ticketTimeNorm = normalizeText(ticketTime);
      const allowed = ctx.timesVisiveis.some(
        (t) => normalizeText(t) === ticketTimeNorm
      );
      if (!allowed) return false;
    } else if (ctx.clienteTimes.length > 1) {
      // Tickets sem time em clientes com múltiplos times só ficam visíveis para quem os abriu
      if (ticketData.criadoPorUid !== ctx.usuario.uid) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Serializa um documento de ticket de forma segura para o portal externo do cliente.
 * Remove campos internos (blocoNotasInterno, valor, diretoria/UEN internos e distinção de tipo de cancelamento).
 */
export function serializeTicketForClient(
  docId,
  data,
  { includeDetails = false } = {}
) {
  const safeData = data || {};
  const rawCidade = safeData.cidade || safeData.estadoCidade?.cidade || "";
  const rawUf = safeData.uf || safeData.estadoCidade?.uf || "";
  const cidade = typeof rawCidade === "string" ? rawCidade.trim() : "";
  const uf = typeof rawUf === "string" ? rawUf.trim().toUpperCase() : "";
  const cidadeUf = cidade && uf ? `${cidade} - ${uf}` : cidade || uf || "-";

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
      : typeof safeData["statusConclusão"] === "string" &&
        safeData["statusConclusão"].trim()
      ? safeData["statusConclusão"].trim()
      : "";

  const statusMeta = formatStatusForClient(rawStatusTicket, rawStatusConclusao);

  const categoriaTicket = (
    safeData.solicitacaoNome ||
    safeData.categoria ||
    "Geral"
  ).trim();

  const analistas = normalizeTicketAnalistas(safeData).map((a) => ({
    uid: a.uid,
    nome: a.nome,
  }));
  const tratadoPorNome =
    analistas.length > 0
      ? analistas.map((a) => a.nome).filter(Boolean).join(", ")
      : null;

  const base = {
    id: docId,
    protocolo: safeData.protocolo || docId.slice(0, 8).toUpperCase(),
    titulo: safeData.titulo || "Sem título informado",
    clienteId: safeData.clienteId || "",
    clienteNome: safeData.clienteNome || "Cliente",
    clienteCor: safeData.clienteCor || "#3b82f6",
    timeCliente: safeData.timeCliente || "",
    solicitacaoId: safeData.solicitacaoId || "",
    solicitacaoNome: categoriaTicket,
    categoria: categoriaTicket,
    cidade,
    uf,
    cidadeUf,
    tratadoPor: analistas,
    tratadoPorNome,
    dataAbertura: dataAberturaIso,
    ultimaAtualizacao: ultimaAtualizacaoIso,
    statusCliente: statusMeta.statusCliente,
    statusExibicao: statusMeta.statusExibicao,
    isCancelado: statusMeta.isCancelado,
    isFinalizado: statusMeta.isFinalizado,
    podeCancelar: statusMeta.podeCancelar,
    slaHoras: typeof safeData.slaHoras === "number" ? safeData.slaHoras : 24,
    criadoPorUid: safeData.criadoPorUid || "",
    criadoPorNome: safeData.criadoPorNome || "",
    criadoPorEmail: safeData.criadoPorEmail || "",
    qtdAnexos: Array.isArray(safeData.anexos) ? safeData.anexos.length : 0,
  };

  if (includeDetails) {
    return {
      ...base,
      respostas: Array.isArray(safeData.respostas) ? safeData.respostas : [],
      anexos: Array.isArray(safeData.anexos) ? safeData.anexos : [],
    };
  }

  return base;
}

export function inferAutorOrigem(data) {
  if (String(data?.tipo || "").toLowerCase() === "sistema") {
    return "sistema";
  }
  if (typeof data?.autorOrigem === "string" && data.autorOrigem.trim()) {
    return data.autorOrigem.trim().toLowerCase();
  }
  const role = String(data?.autorRole || "").toLowerCase();
  if (role === "sistema") {
    return "sistema";
  }
  if (role === "cliente" || Boolean(data?.autorClienteId)) {
    return "cliente";
  }
  if (role === "externo" || role === "terceiro") {
    return "externo";
  }
  return "interno";
}

export function mapCheckpointDocForClient(doc) {
  const data = doc.data() || {};
  const autorOrigem = inferAutorOrigem(data);
  return {
    id: doc.id,
    tipo: data.tipo || (autorOrigem === "sistema" ? "sistema" : "mensagem"),
    eventoTipo: data.eventoTipo || null,
    eventoMeta: data.eventoMeta || null,
    texto: data.texto || "",
    autorUid: data.autorUid || "",
    autorNome: data.autorNome || (autorOrigem === "sistema" ? "Sistema" : "Atendimento"),
    autorRole: data.autorRole || (autorOrigem === "sistema" ? "sistema" : "operador"),
    autorOrigem,
    autorTimeCliente: data.autorTimeCliente || "",
    imagens: Array.isArray(data.imagens) ? data.imagens : [],
    videos: Array.isArray(data.videos) ? data.videos : [],
    arquivos: Array.isArray(data.arquivos) ? data.arquivos : [],
    audios: Array.isArray(data.audios) ? data.audios : [],
    audio: data.audio || null,
    replyTo: data.replyTo || null,
    marco: data.marco || null,
    excluido: Boolean(data.excluido),
    criadoEm: toIsoStringOrNull(data.criadoEm),
  };
}
