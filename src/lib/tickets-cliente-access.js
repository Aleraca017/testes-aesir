import "server-only";
import { adminDb } from "@/lib/firebase";
import { hasPermission } from "@/lib/access";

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

export function normalizeTicketStatus(rawStatus) {
  const norm = String(rawStatus || "pendente")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (!norm || norm === "pendente" || norm === "aberto") return "pendente";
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

export function formatClientVisibleStatus(rawStatus, statusConclusao) {
  const norm = normalizeTicketStatus(rawStatus);
  if (norm === "cancelado cliente" || norm === "cancelado interno") {
    return "Cancelado";
  }
  if (norm === "concluído") {
    return statusConclusao ? `Concluído - ${statusConclusao}` : "Concluído";
  }
  if (norm === "campo") return "Campo";
  if (norm === "análise") return "Análise";
  return "Pendente";
}

/**
 * Resolve o contexto do usuário para acesso ao Histórico de Tickets de Clientes:
 * - Se possuir `clienteId`: usuário cliente (pode ver solicitações do cliente respeitando `visibilidadeTimes`, enviar mensagens e cancelar).
 * - Se NÃO possuir `clienteId`: precisa estritamente da permissão `visualizar_tickets_clientes` (`strict: true`),
 *   operando em modo somente leitura (`canInteract = false`).
 */
export async function resolveClientHistoryContext(access) {
  const uid = access.uid;
  const userSnap = await adminDb.collection("usuarios").doc(uid).get();
  const userData = userSnap.exists ? userSnap.data() || {} : {};

  const userClienteId =
    typeof userData.clienteId === "string" && userData.clienteId.trim()
      ? userData.clienteId.trim()
      : null;
  const userTimeCliente =
    typeof userData.timeCliente === "string" && userData.timeCliente.trim()
      ? userData.timeCliente.trim()
      : null;

  const hasInternalViewPerm = hasPermission(
    access,
    "visualizar_tickets_clientes",
    { strict: true }
  );

  if (!userClienteId && !hasInternalViewPerm) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error:
        "Acesso restrito a usuários vinculados a um cliente ou com permissão 'visualizar_tickets_clientes'.",
    };
  }

  const isClientUser = Boolean(userClienteId);
  const isReadOnlyObserver = !isClientUser && hasInternalViewPerm;

  return {
    ok: true,
    uid,
    userData,
    userNome: userData.nome || userData.email || "Usuário",
    userEmail: userData.email || "",
    userClienteId,
    userTimeCliente,
    isClientUser,
    isReadOnlyObserver,
    canInteract: isClientUser,
    hasInternalViewPerm,
  };
}

/**
 * Calcula quais times de um cliente o usuário pode visualizar.
 */
export function resolveVisibleTeamsForClient({
  clienteData,
  userClienteId,
  activeClienteId,
  userTimeCliente,
  isReadOnlyObserver,
}) {
  const clienteTimes = Array.isArray(clienteData?.times)
    ? clienteData.times.filter((t) => typeof t === "string" && t.trim())
    : [];

  if (clienteTimes.length === 0) {
    return {
      clienteTimes: [],
      effectiveUserTime: null,
      isRestrictedByTeam: false,
      timesVisiveis: [],
    };
  }

  if (isReadOnlyObserver) {
    return {
      clienteTimes,
      effectiveUserTime: null,
      isRestrictedByTeam: false,
      timesVisiveis: [...clienteTimes],
    };
  }

  const effectiveUserTime =
    userClienteId === activeClienteId && userTimeCliente
      ? userTimeCliente
      : clienteTimes.length === 1
      ? clienteTimes[0]
      : null;

  const isRestrictedByTeam = Boolean(effectiveUserTime);
  let timesVisiveis = [...clienteTimes];

  if (isRestrictedByTeam) {
    const rawVis = clienteData?.visibilidadeTimes?.[effectiveUserTime];
    timesVisiveis =
      Array.isArray(rawVis) && rawVis.length > 0
        ? rawVis.filter((t) => clienteTimes.includes(t))
        : [effectiveUserTime];

    if (!timesVisiveis.includes(effectiveUserTime)) {
      timesVisiveis.unshift(effectiveUserTime);
    }
  }

  return {
    clienteTimes,
    effectiveUserTime,
    isRestrictedByTeam,
    timesVisiveis,
  };
}

/**
 * Valida se o usuário (cliente ou observador interno) pode acessar um ticket específico.
 */
export async function authorizeClientTicketAccess({ context, ticketId }) {
  const ticketSnap = await adminDb.collection("tickets").doc(ticketId).get();
  if (!ticketSnap.exists) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "Solicitação não encontrada no banco de dados.",
    };
  }

  const ticketData = ticketSnap.data() || {};
  const ticketClienteId =
    typeof ticketData.clienteId === "string" ? ticketData.clienteId.trim() : "";

  if (context.isClientUser && ticketClienteId !== context.userClienteId) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Você não tem permissão para acessar solicitações de outro cliente.",
    };
  }

  let clienteData = {};
  if (ticketClienteId) {
    const clienteSnap = await adminDb
      .collection("clientes")
      .doc(ticketClienteId)
      .get();
    if (clienteSnap.exists) {
      clienteData = clienteSnap.data() || {};
    }
  }

  const teamCtx = resolveVisibleTeamsForClient({
    clienteData,
    userClienteId: context.userClienteId,
    activeClienteId: ticketClienteId,
    userTimeCliente: context.userTimeCliente,
    isReadOnlyObserver: context.isReadOnlyObserver,
  });

  if (context.isClientUser && teamCtx.isRestrictedByTeam) {
    const ticketTime =
      typeof ticketData.timeCliente === "string"
        ? ticketData.timeCliente.trim()
        : "";

    if (ticketTime) {
      if (!teamCtx.timesVisiveis.includes(ticketTime)) {
        return {
          ok: false,
          status: 403,
          code: "FORBIDDEN",
          error:
            "Seu time não possui permissão para visualizar esta solicitação.",
        };
      }
    } else if (
      teamCtx.clienteTimes.length > 1 &&
      ticketData.criadoPorUid !== context.uid
    ) {
      return {
        ok: false,
        status: 403,
        code: "FORBIDDEN",
        error: "Você não possui permissão para visualizar esta solicitação.",
      };
    }
  }

  return {
    ok: true,
    ticketSnap,
    ticketData,
    clienteData,
    teamCtx,
  };
}
