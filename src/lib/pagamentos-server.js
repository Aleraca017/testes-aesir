import "server-only";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { canAccessRoute, hasPermission } from "@/lib/access";
import {
  PAGAMENTO_ORIGENS,
  PAGAMENTO_STATUS_PADRAO,
  PERMISSAO_LIBERAR_PAGAMENTOS,
  isNotaFiscalObrigatoria,
  isPagamentoTecnicoOrigem,
  isValidHttpUrl,
  isValidPagamentoOrigem,
  isValidPagamentoTipoForOrigem,
  parseDecimalReais,
  parseSafeInt,
  parseTelefoneInt,
  resolveTipoPagamento,
  toTrimmedString,
} from "@/lib/pagamentos";
import {
  normalizeUenKey,
  toSafeUenMapKey,
  validateAvaliacaoRespostas,
} from "@/lib/agente-rating";
import { resolveRatingConfigForUen } from "@/lib/agente-rating-server";
import { isTerminalStatus as isSindicanciaTerminalStatus } from "@/lib/sindicancia-tratar";
import { isGlobalTerminalStatus as isTicketTerminalStatus } from "@/lib/solicitacao-trilha";

export const PAGAMENTOS_COLLECTION = "pagamentos";
export const AGENTES_COLLECTION = "agentes_campo";
export const TECNICOS_COLLECTION = "tecnicos_internos";
export const SINDICANCIAS_COLLECTION = "sindicancias";
export const TICKETS_COLLECTION = "tickets";
export const RELATORIOS_COLLECTION = "relatorios_manutencao";

export const ORIGEM_ROTA_MAP = {
  [PAGAMENTO_ORIGENS.SINDICANCIA]: "inteligencia-sindicancia-tratar",
  [PAGAMENTO_ORIGENS.TICKET]: "tickets-interno-tratativas",
  [PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO]:
    "inteligencia-telecom-manutencao-relatorios",
};

const PERMISSAO_LANCAR_PAGAMENTOS_SOFT = "lancar_pagamentos_soft";
const PERMISSAO_LANCAR_PAGAMENTOS_SCI2 = "lancar_pagamentos_sci2";

export function canLiberarPagamentos(access) {
  return hasPermission(access, PERMISSAO_LIBERAR_PAGAMENTOS, { strict: true });
}

export function canLancarPagamentosSoft(access) {
  return hasPermission(access, PERMISSAO_LANCAR_PAGAMENTOS_SOFT, {
    strict: true,
  });
}

export function canLancarPagamentosSci2(access) {
  return hasPermission(access, PERMISSAO_LANCAR_PAGAMENTOS_SCI2, {
    strict: true,
  });
}

export async function authorizeOrigemAccess(request, origem) {
  if (origem && isValidPagamentoOrigem(origem)) {
    return authorize({ rota: ORIGEM_ROTA_MAP[origem], request });
  }

  // Sem origem específica (ex.: scope=apoios genérico): exige acesso a pelo menos um dos 3 módulos
  const auth = await authorize({ request });
  if (!auth.ok) return auth;

  const hasAny = Object.values(ORIGEM_ROTA_MAP).some((rota) =>
    canAccessRoute(auth.access, rota)
  );
  if (!hasAny) {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({
          code: "FORBIDDEN",
          error: "Você não tem acesso aos módulos de pagamentos.",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      ),
    };
  }
  return auth;
}

export function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") {
    const d = ts.toDate();
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (ts instanceof Date) {
    return Number.isNaN(ts.getTime()) ? null : ts.toISOString();
  }
  if (typeof ts === "string") {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

export function toFirestoreTimestampOrNull(val) {
  if (!val) return null;
  if (val instanceof Timestamp) return val;
  if (typeof val?.toDate === "function") {
    const d = val.toDate();
    return Number.isNaN(d.getTime()) ? null : Timestamp.fromDate(d);
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : Timestamp.fromDate(val);
  }
  if (typeof val === "string") {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : Timestamp.fromDate(d);
  }
  return null;
}

export async function listApoiosAtivos() {
  if (!adminDb) return [];
  const snap = await adminDb
    .collection(AGENTES_COLLECTION)
    .select(
      "nome",
      "nomeGrupo",
      "sci2Id",
      "telefone",
      "cidade",
      "uf",
      "ativo",
      "chavePix"
    )
    .get();

  const apoios = [];
  snap.forEach((doc) => {
    const d = doc.data() || {};
    if (d.ativo === false) return;
    const nome = toTrimmedString(d.nome);
    if (!nome) return;

    const nomeGrupo = toTrimmedString(d.nomeGrupo);
    const sci2Id = parseSafeInt(d.sci2Id);
    const telefone = parseTelefoneInt(d.telefone);

    const camposFaltantes = [];
    if (!nomeGrupo) camposFaltantes.push("nomeGrupo");
    if (telefone === null) camposFaltantes.push("telefone");

    apoios.push({
      id: doc.id,
      tipoBeneficiario: "agente",
      nome,
      nomeGrupo,
      sci2Id: sci2Id !== null && sci2Id > 0 ? sci2Id : null,
      telefone: telefone ?? null,
      chavePix: toTrimmedString(d.chavePix),
      cidade: toTrimmedString(d.cidade),
      uf: toTrimmedString(d.uf).toUpperCase(),
      cadastroCompleto: camposFaltantes.length === 0,
      camposFaltantes,
    });
  });

  apoios.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return apoios;
}

export async function listTecnicosAtivos() {
  if (!adminDb) return [];
  const snap = await adminDb
    .collection(TECNICOS_COLLECTION)
    .select("nome", "documento", "telefone", "chavePix", "ativo")
    .get();

  const tecnicos = [];
  snap.forEach((doc) => {
    const d = doc.data() || {};
    if (d.ativo === false) return;
    const nome = toTrimmedString(d.nome);
    if (!nome) return;

    const documento = toTrimmedString(d.documento);
    const chavePix = toTrimmedString(d.chavePix);
    const telefone = parseTelefoneInt(d.telefone);

    const camposFaltantes = [];
    if (telefone === null) camposFaltantes.push("telefone");

    tecnicos.push({
      id: doc.id,
      tipoBeneficiario: "tecnico",
      nome,
      documento,
      telefone: telefone ?? null,
      chavePix,
      cadastroCompleto: camposFaltantes.length === 0,
      camposFaltantes,
    });
  });

  tecnicos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return tecnicos;
}

async function resolveUenIdByNome(uenNome) {
  const targetNorm = normalizeUenKey(uenNome);
  if (!adminDb || !targetNorm) return "";
  const uensSnap = await adminDb.collection("uens").select("nome").get();
  for (const doc of uensSnap.docs) {
    if (normalizeUenKey(String(doc.data()?.nome || "")) === targetNorm) {
      return doc.id;
    }
  }
  return "";
}

async function resolveDiretoriaFromUen({ uenId, uenNome }) {
  if (!adminDb) return { diretoriaId: "", diretoriaNome: "" };

  let uenData = null;
  const cleanUenId = toTrimmedString(uenId);
  const cleanUenNome = toTrimmedString(uenNome);

  if (cleanUenId) {
    const uenSnap = await adminDb.collection("uens").doc(cleanUenId).get();
    if (uenSnap.exists) {
      uenData = uenSnap.data() || {};
    }
  }

  if (!uenData && cleanUenNome) {
    const targetUpper = cleanUenNome.toUpperCase();
    const uensSnap = await adminDb
      .collection("uens")
      .select("nome", "diretoriaID", "diretoriaId")
      .get();
    for (const doc of uensSnap.docs) {
      const d = doc.data() || {};
      if (toTrimmedString(d.nome).toUpperCase() === targetUpper) {
        uenData = d;
        break;
      }
    }
  }

  if (!uenData) return { diretoriaId: "", diretoriaNome: "" };

  const dirId = toTrimmedString(uenData.diretoriaID || uenData.diretoriaId);
  if (!dirId) return { diretoriaId: "", diretoriaNome: "" };

  const dirSnap = await adminDb.collection("diretorias").doc(dirId).get();
  const dirNome = dirSnap.exists ? toTrimmedString(dirSnap.data()?.nome) : "";
  return { diretoriaId: dirId, diretoriaNome: dirNome };
}

async function resolveClienteDocById(clienteDocId) {
  const cleanId = toTrimmedString(clienteDocId);
  if (!adminDb || !cleanId) return null;
  const snap = await adminDb.collection("clientes").doc(cleanId).get();
  if (!snap.exists) return null;
  return { id: snap.id, ...(snap.data() || {}) };
}

async function resolveClienteDocForSindicancia(data = {}) {
  if (!adminDb) return null;

  const docIdCandidate =
    toTrimmedString(data.clienteDocId) ||
    (typeof data.clienteId === "string" && !/^\d+$/.test(data.clienteId.trim())
      ? data.clienteId.trim()
      : "");

  if (docIdCandidate) {
    const byId = await resolveClienteDocById(docIdCandidate);
    if (byId) return byId;
  }

  const numericClienteId =
    parseSafeInt(data.clienteId) ??
    parseSafeInt(data.sci2CliId) ??
    parseSafeInt(data.cliId);

  if (numericClienteId !== null) {
    const snap = await adminDb
      .collection("clientes")
      .where("sci2_cliId", "==", numericClienteId)
      .limit(1)
      .get();
    if (!snap.empty) {
      const doc = snap.docs[0];
      return { id: doc.id, ...(doc.data() || {}) };
    }
  }

  const rawNome = toTrimmedString(data.nomeCliente);
  if (rawNome) {
    const byNameSnap = await adminDb
      .collection("clientes")
      .where("nome", "==", rawNome)
      .limit(1)
      .get();
    if (!byNameSnap.empty) {
      const doc = byNameSnap.docs[0];
      return { id: doc.id, ...(doc.data() || {}) };
    }
  }

  return null;
}

async function resolveDiretoria({
  explicitId,
  explicitNome,
  uenId,
  uenNome,
  clienteDoc,
}) {
  let diretoriaId = toTrimmedString(explicitId);
  let diretoriaNome = toTrimmedString(explicitNome);

  if (diretoriaId && !diretoriaNome && adminDb) {
    const snap = await adminDb.collection("diretorias").doc(diretoriaId).get();
    if (snap.exists) {
      diretoriaNome = toTrimmedString(snap.data()?.nome);
    }
  }

  if (!diretoriaId || !diretoriaNome) {
    const fromUen = await resolveDiretoriaFromUen({ uenId, uenNome });
    if (!diretoriaId && fromUen.diretoriaId) diretoriaId = fromUen.diretoriaId;
    if (!diretoriaNome && fromUen.diretoriaNome) {
      diretoriaNome = fromUen.diretoriaNome;
    }
  }

  if ((!diretoriaId || !diretoriaNome) && clienteDoc) {
    const cliDirId = toTrimmedString(
      clienteDoc.diretoriaResponsavelId ||
        clienteDoc.diretoriaId ||
        clienteDoc.diretoriaID
    );
    const cliDirNome = toTrimmedString(
      clienteDoc.diretoriaResponsavelNome || clienteDoc.diretoriaNome
    );
    if (!diretoriaId && cliDirId) diretoriaId = cliDirId;
    if (!diretoriaNome && cliDirNome) diretoriaNome = cliDirNome;

    if (diretoriaId && !diretoriaNome && adminDb) {
      const snap = await adminDb.collection("diretorias").doc(diretoriaId).get();
      if (snap.exists) {
        diretoriaNome = toTrimmedString(snap.data()?.nome);
      }
    }

    if ((!diretoriaId || !diretoriaNome) && clienteDoc.uenResponsavelId) {
      const fromCliUen = await resolveDiretoriaFromUen({
        uenId: clienteDoc.uenResponsavelId,
        uenNome: clienteDoc.uenResponsavelNome,
      });
      if (!diretoriaId && fromCliUen.diretoriaId) {
        diretoriaId = fromCliUen.diretoriaId;
      }
      if (!diretoriaNome && fromCliUen.diretoriaNome) {
        diretoriaNome = fromCliUen.diretoriaNome;
      }
    }
  }

  return { diretoriaId, diretoriaNome };
}

export async function listPagamentosPorReferencia({ origem, referenciaId }) {
  if (!adminDb || !isValidPagamentoOrigem(origem) || !referenciaId) return [];

  const fieldByOrigem = {
    [PAGAMENTO_ORIGENS.SINDICANCIA]: "sindicanciaId",
    [PAGAMENTO_ORIGENS.TICKET]: "ticketId",
    [PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO]: "relatorioId",
  };

  const refField = fieldByOrigem[origem];
  const snap = await adminDb
    .collection(PAGAMENTOS_COLLECTION)
    .where(refField, "==", referenciaId)
    .get();

  const items = [];
  snap.forEach((doc) => {
    items.push(formatPagamentoResponse(doc.id, doc.data()));
  });

  items.sort((a, b) => {
    const msA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
    const msB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
    return msB - msA;
  });

  return items;
}

export function formatPagamentoResponse(id, data = {}) {
  const parsedApoioIdSci2 = parseSafeInt(data.apoioIdSci2);
  const apoioIdSci2 =
    parsedApoioIdSci2 !== null && parsedApoioIdSci2 > 0
      ? parsedApoioIdSci2
      : null;

  const base = {
    id,
    origem: toTrimmedString(data.origem),
    tipo: toTrimmedString(data.tipo),
    status: toTrimmedString(data.status) || PAGAMENTO_STATUS_PADRAO,
    inicio: serializeTimestamp(data.inicio),
    fim: serializeTimestamp(data.fim),
    apoioId: toTrimmedString(data.apoioId),
    apoioTipo:
      toTrimmedString(data.apoioTipo) ||
      (toTrimmedString(data.origem) === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO
        ? "tecnico"
        : "agente"),
    apoioNome: toTrimmedString(data.apoioNome),
    apoioGrupo: toTrimmedString(data.apoioGrupo),
    apoioIdSci2,
    apoioTelefone: parseTelefoneInt(data.apoioTelefone),
    apoioDocumento: toTrimmedString(data.apoioDocumento),
    apoioChavePix: toTrimmedString(data.apoioChavePix),
    valor: typeof data.valor === "number" ? data.valor : 0,
    criadoEm: serializeTimestamp(data.criadoEm),
    criadoPorId: toTrimmedString(data.criadoPorId),
    criadoPorNome: toTrimmedString(data.criadoPorNome),
    criadoPorEmail: toTrimmedString(data.criadoPorEmail),
    horaAdicional: Boolean(data.horaAdicional),
    horaAdicionalQtd:
      typeof data.horaAdicionalQtd === "number" ? data.horaAdicionalQtd : 0,
    kmAdicional: Boolean(data.kmAdicional),
    kmAdicionalQtd:
      typeof data.kmAdicionalQtd === "number" ? data.kmAdicionalQtd : 0,
    valorExtra: Boolean(data.valorExtra),
    valorExtraQtd:
      typeof data.valorExtraQtd === "number" ? data.valorExtraQtd : 0,
    objetivo: toTrimmedString(data.objetivo),
    observacao: toTrimmedString(data.observacao ?? data["observação"]),
    clienteNome: toTrimmedString(data.clienteNome),
    clienteId:
      data.clienteId !== null && data.clienteId !== undefined
        ? String(data.clienteId).trim()
        : "",
    diretoriaNome: toTrimmedString(data.diretoriaNome),
    diretoriaId: toTrimmedString(data.diretoriaId),
    notaFiscalUrl: toTrimmedString(data.notaFiscalUrl),
    uenNome: toTrimmedString(data.uenNome),
    uenId: toTrimmedString(data.uenId),
    avaliacaoAgente:
      data.avaliacaoAgente && typeof data.avaliacaoAgente === "object"
        ? {
            uenId: toTrimmedString(data.avaliacaoAgente.uenId),
            uenNome: toTrimmedString(data.avaliacaoAgente.uenNome),
            uenKey: toTrimmedString(data.avaliacaoAgente.uenKey),
            media:
              typeof data.avaliacaoAgente.media === "number"
                ? data.avaliacaoAgente.media
                : null,
            estrelas:
              typeof data.avaliacaoAgente.estrelas === "number"
                ? data.avaliacaoAgente.estrelas
                : 0,
            respostas:
              data.avaliacaoAgente.respostas &&
              typeof data.avaliacaoAgente.respostas === "object"
                ? data.avaliacaoAgente.respostas
                : null,
            perguntas: Array.isArray(data.avaliacaoAgente.perguntas)
              ? data.avaliacaoAgente.perguntas
              : [],
            avaliadoEm: serializeTimestamp(data.avaliacaoAgente.avaliadoEm),
            avaliadoPorId: toTrimmedString(data.avaliacaoAgente.avaliadoPorId),
            avaliadoPorNome: toTrimmedString(
              data.avaliacaoAgente.avaliadoPorNome
            ),
          }
        : null,
    lancadoEm: serializeTimestamp(data.lancadoEm),
    lancadoPor: toTrimmedString(data.lancadoPor),
    lancadoPorEmail: toTrimmedString(data.lancadoPorEmail),
    lancamentoTipo: toTrimmedString(data.lancamentoTipo),
  };

  if (data.sindicanciaId) {
    base.sindicanciaId = toTrimmedString(data.sindicanciaId);
    base.sindicanciaPlaca = toTrimmedString(data.sindicanciaPlaca);
    base.sindicanciaNumero = parseSafeInt(data.sindicanciaNumero);
  }

  if (data.ticketId) {
    base.ticketId = toTrimmedString(data.ticketId);
    base.ticketTipoNome = toTrimmedString(data.ticketTipoNome);
    base.ticketTipoId = toTrimmedString(data.ticketTipoId);
    base.ticketProtocolo = toTrimmedString(data.ticketProtocolo);
  }

  if (data.relatorioId) {
    base.relatorioId = toTrimmedString(data.relatorioId);
    base.relatorioSiteId = toTrimmedString(data.relatorioSiteId);
    base.relatorioSiteNome = toTrimmedString(data.relatorioSiteNome);
    base.relatorioDataAbertura = serializeTimestamp(data.relatorioDataAbertura);
    base.relatorioDataFinal = serializeTimestamp(data.relatorioDataFinal);
    base.relatorioCriador = toTrimmedString(data.relatorioCriador);
  }

  return base;
}

/**
 * Carrega e resolve o contexto completo (cliente, diretoria, UEN, campos específicos e regras de bloqueio)
 * para sindicância, ticket ou relatório de manutenção.
 */
export async function resolveOrigemContext({
  origem,
  referenciaId,
  relatorioOverride = null,
}) {
  if (!isValidPagamentoOrigem(origem)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_ORIGIN",
      error: "Origem do pagamento inválida.",
    };
  }

  const cleanId = toTrimmedString(referenciaId);
  if (!cleanId) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      error: "Identificador de referência é obrigatório.",
    };
  }

  if (origem === PAGAMENTO_ORIGENS.SINDICANCIA) {
    if (!adminDb) {
      return {
        ok: false,
        status: 503,
        code: "SERVER_ERROR",
        error: "Banco de dados indisponível.",
      };
    }

    const snap = await adminDb
      .collection(SINDICANCIAS_COLLECTION)
      .doc(cleanId)
      .get();
    if (!snap.exists) {
      return {
        ok: false,
        status: 404,
        code: "NOT_FOUND",
        error: "Sindicância não encontrada.",
      };
    }

    const data = snap.data() || {};
    const status = toTrimmedString(data.status) || "pendente";
    const isClosed = isSindicanciaTerminalStatus(status);
    const clienteDoc = await resolveClienteDocForSindicancia(data);

    const clienteId =
      clienteDoc?.id ||
      toTrimmedString(data.clienteDocId) ||
      (data.clienteId !== null && data.clienteId !== undefined
        ? String(data.clienteId).trim()
        : "");
    const clienteNome =
      toTrimmedString(data.nomeCliente) ||
      toTrimmedString(clienteDoc?.nome) ||
      "";

    const uenNome = "NS";
    const [uenId, diretoriaRes] = await Promise.all([
      resolveUenIdByNome(uenNome),
      resolveDiretoria({
        explicitId: data.diretoriaId || data.diretoriaID,
        explicitNome: data.diretoriaNome,
        uenNome,
        clienteDoc,
      }),
    ]);
    const { diretoriaId, diretoriaNome } = diretoriaRes;

    const sindicanciaPlaca = toTrimmedString(data.placa).toUpperCase();
    const sindicanciaNumero = parseSafeInt(data.numeroSindicancia);

    return {
      ok: true,
      origem,
      referenciaId: snap.id,
      status,
      isClosed,
      pagamentoLiberado: Boolean(data.pagamentoLiberado),
      pagamentoLiberadoPorNome: toTrimmedString(data.pagamentoLiberadoPorNome),
      pagamentoLiberadoEm: serializeTimestamp(data.pagamentoLiberadoEm),
      defaultApoioId: toTrimmedString(data.agenteId),
      clienteId,
      clienteNome,
      diretoriaId,
      diretoriaNome,
      uenId,
      uenNome,
      specificFields: {
        sindicanciaId: snap.id,
        sindicanciaPlaca,
        sindicanciaNumero,
        uenId,
        uenNome,
      },
      summaryLabel: sindicanciaNumero
        ? `Sindicância #${sindicanciaNumero}${sindicanciaPlaca ? ` • ${sindicanciaPlaca}` : ""}`
        : `Sindicância ${snap.id}`,
    };
  }

  if (origem === PAGAMENTO_ORIGENS.TICKET) {
    if (!adminDb) {
      return {
        ok: false,
        status: 503,
        code: "SERVER_ERROR",
        error: "Banco de dados indisponível.",
      };
    }

    const snap = await adminDb.collection(TICKETS_COLLECTION).doc(cleanId).get();
    if (!snap.exists) {
      return {
        ok: false,
        status: 404,
        code: "NOT_FOUND",
        error: "Ticket não encontrado.",
      };
    }

    const data = snap.data() || {};
    const status =
      toTrimmedString(data.statusTicket) ||
      toTrimmedString(data.status) ||
      "pendente";
    const isClosed = isTicketTerminalStatus(status);

    const clienteId =
      data.clienteId !== null && data.clienteId !== undefined
        ? String(data.clienteId).trim()
        : "";
    const clienteDoc = clienteId ? await resolveClienteDocById(clienteId) : null;
    const clienteNome =
      toTrimmedString(data.clienteNome) ||
      toTrimmedString(clienteDoc?.nome) ||
      "";

    let uenId =
      toTrimmedString(data.uenId) ||
      toTrimmedString(clienteDoc?.uenResponsavelId);
    let uenNome = toTrimmedString(data.uenNome);
    if (!uenNome && uenId) {
      const uenSnap = await adminDb.collection("uens").doc(uenId).get();
      if (uenSnap.exists) {
        uenNome = toTrimmedString(uenSnap.data()?.nome);
      }
    }
    if (!uenNome && clienteDoc?.uenResponsavelNome) {
      uenNome = toTrimmedString(clienteDoc.uenResponsavelNome);
    }
    if (!uenId && uenNome) {
      uenId = await resolveUenIdByNome(uenNome);
    }

    const { diretoriaId, diretoriaNome } = await resolveDiretoria({
      explicitId: data.diretoriaId || data.diretoriaID,
      explicitNome: data.diretoriaNome,
      uenId,
      uenNome,
      clienteDoc,
    });

    const ticketTipoId = toTrimmedString(
      data.solicitacaoId || data.solicitacoes || data["solicitações"]
    );
    const ticketTipoNome = toTrimmedString(
      data.solicitacaoNome || data.categoria
    );
    const ticketProtocolo = toTrimmedString(data.protocolo);

    return {
      ok: true,
      origem,
      referenciaId: snap.id,
      status,
      isClosed,
      pagamentoLiberado: Boolean(data.pagamentoLiberado),
      pagamentoLiberadoPorNome: toTrimmedString(data.pagamentoLiberadoPorNome),
      pagamentoLiberadoEm: serializeTimestamp(data.pagamentoLiberadoEm),
      defaultApoioId: "",
      clienteId,
      clienteNome,
      diretoriaId,
      diretoriaNome,
      uenId,
      uenNome,
      specificFields: {
        ticketId: snap.id,
        ticketTipoNome,
        ticketTipoId,
        ticketProtocolo,
        uenId,
        uenNome,
      },
      summaryLabel: ticketProtocolo
        ? `Ticket ${ticketProtocolo}`
        : `Ticket ${snap.id}`,
    };
  }

  // Relatório de Manutenção (banco centraisDb)
  if (!centraisDb || !adminDb) {
    return {
      ok: false,
      status: 503,
      code: "SERVER_ERROR",
      error: "Serviço de banco de dados indisponível.",
    };
  }

  let data = relatorioOverride;
  if (!data) {
    const snap = await centraisDb
      .collection(RELATORIOS_COLLECTION)
      .doc(cleanId)
      .get();
    if (!snap.exists) {
      return {
        ok: false,
        status: 404,
        code: "NOT_FOUND",
        error: "Relatório de manutenção não encontrado.",
      };
    }
    data = snap.data() || {};
  }

  const status = toTrimmedString(data.status) || "Pendente";
  const dbBasicos =
    data.dadosBasicos && typeof data.dadosBasicos === "object"
      ? data.dadosBasicos
      : {};
  const fin =
    data.finalizacaoInterna && typeof data.finalizacaoInterna === "object"
      ? data.finalizacaoInterna
      : null;

  const clienteId =
    data.clienteId !== null && data.clienteId !== undefined
      ? String(data.clienteId).trim()
      : "";
  const clienteDoc = clienteId ? await resolveClienteDocById(clienteId) : null;
  const clienteNome =
    toTrimmedString(data.clienteNome) ||
    toTrimmedString(clienteDoc?.nome) ||
    "";

  const uenNome = "NST";
  const [uenId, diretoriaRes] = await Promise.all([
    resolveUenIdByNome(uenNome),
    resolveDiretoria({
      explicitId: data.diretoriaId || data.diretoriaID,
      explicitNome: data.diretoriaNome,
      uenNome,
      clienteDoc,
    }),
  ]);
  const { diretoriaId, diretoriaNome } = diretoriaRes;

  const relatorioSiteId = toTrimmedString(dbBasicos.siteId);
  const relatorioSiteNome = toTrimmedString(dbBasicos.siteNome);
  const relatorioDataAbertura = toFirestoreTimestampOrNull(data.criadoEm);
  const relatorioDataFinal = toFirestoreTimestampOrNull(fin?.finalizadoEm);
  const relatorioCriador = toTrimmedString(data.criadoPorNome);

  return {
    ok: true,
    origem,
    referenciaId: cleanId,
    status,
    isClosed: status === "Concluido",
    pagamentoLiberado: false,
    pagamentoLiberadoPorNome: "",
    pagamentoLiberadoEm: null,
    defaultApoioId: toTrimmedString(dbBasicos.prestadorId),
    clienteId,
    clienteNome,
    diretoriaId,
    diretoriaNome,
    uenId,
    uenNome,
    specificFields: {
      relatorioId: cleanId,
      relatorioSiteId,
      relatorioSiteNome,
      relatorioDataAbertura,
      relatorioDataFinal,
      relatorioCriador,
      uenId,
      uenNome,
    },
    summaryLabel: relatorioSiteNome
      ? `Relatório • ${relatorioSiteNome}`
      : `Relatório ${cleanId}`,
  };
}

/**
 * Valida todo o payload de pagamento e monta o documento final pronto para gravar em 'pagamentos'.
 */
export async function validateAndBuildPagamentoDocument({
  origem,
  referenciaId,
  body,
  access,
  relatorioOverride = null,
  nowTimestamp = Timestamp.now(),
}) {
  if (!adminDb) {
    return {
      ok: false,
      status: 503,
      code: "SERVER_ERROR",
      error: "Banco de dados indisponível.",
    };
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_BODY",
      error: "Dados do pagamento inválidos.",
    };
  }

  // 1. Valida campos do formulário informados pelo usuário
  const isTecnico = isPagamentoTecnicoOrigem(origem);
  const apoioId = toTrimmedString(body.apoioId);
  if (!apoioId) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "apoioId",
      error: isTecnico
        ? "Selecione o técnico responsável."
        : "Selecione o apoio responsável.",
    };
  }

  const valor = parseDecimalReais(body.valor);
  if (valor === null || valor <= 0) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "valor",
      error: "Informe um valor de pagamento válido maior que zero.",
    };
  }

  const tipo = resolveTipoPagamento(origem, body.tipo);
  if (!isValidPagamentoTipoForOrigem(origem, tipo)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "tipo",
      error:
        origem === PAGAMENTO_ORIGENS.TICKET
          ? "Selecione um tipo de pagamento válido (recuperacaoDeAtivos, prontaResposta, guincho, investigacao ou preservacao)."
          : "Tipo de pagamento inválido para esta origem.",
    };
  }

  const inicioTs = toFirestoreTimestampOrNull(body.inicio);
  if (!inicioTs) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "inicio",
      error: "Informe uma data e hora de início válidas.",
    };
  }

  const fimTs = toFirestoreTimestampOrNull(body.fim);
  if (!fimTs) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "fim",
      error: "Informe uma data e hora de fim válidas.",
    };
  }

  if (fimTs.toMillis() < inicioTs.toMillis()) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "fim",
      error: "A data/hora de fim não pode ser anterior à data/hora de início.",
    };
  }

  if (typeof body.horaAdicional !== "boolean") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "horaAdicional",
      error: "Informe se houve hora adicional.",
    };
  }
  const horaAdicional = body.horaAdicional;
  let horaAdicionalQtd = 0;
  if (horaAdicional) {
    const parsedHora = parseSafeInt(body.horaAdicionalQtd);
    if (parsedHora === null || parsedHora <= 0) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_INPUT",
        field: "horaAdicionalQtd",
        error: "Informe a quantidade inteira de horas adicionais (maior que zero).",
      };
    }
    horaAdicionalQtd = parsedHora;
  }

  if (typeof body.kmAdicional !== "boolean") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "kmAdicional",
      error: "Informe se houve km adicional.",
    };
  }
  const kmAdicional = body.kmAdicional;
  let kmAdicionalQtd = 0;
  if (kmAdicional) {
    const parsedKm = parseSafeInt(body.kmAdicionalQtd);
    if (parsedKm === null || parsedKm <= 0) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_INPUT",
        field: "kmAdicionalQtd",
        error: "Informe a quantidade inteira de km adicionais (maior que zero).",
      };
    }
    kmAdicionalQtd = parsedKm;
  }

  if (typeof body.valorExtra !== "boolean") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "valorExtra",
      error: "Informe se houve valores extras.",
    };
  }
  const valorExtra = body.valorExtra;
  let valorExtraQtd = 0;
  if (valorExtra) {
    const parsedExtra = parseDecimalReais(body.valorExtraQtd);
    if (parsedExtra === null || parsedExtra <= 0) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_INPUT",
        field: "valorExtraQtd",
        error: "Informe o valor extra (em reais) maior que zero.",
      };
    }
    valorExtraQtd = parsedExtra;
  }

  const objetivo = toTrimmedString(body.objetivo);
  if (!objetivo) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "objetivo",
      error: "Informe o objetivo da operação.",
    };
  }

  const observacao = toTrimmedString(body.observacao ?? body["observação"]);
  const notaFiscalUrl = toTrimmedString(body.notaFiscalUrl);
  const nfObrigatoria = isNotaFiscalObrigatoria(origem);

  if (nfObrigatoria && !notaFiscalUrl) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "notaFiscalUrl",
      error:
        "A Nota Fiscal (notaFiscalUrl) é obrigatória para sindicâncias e relatórios de manutenção.",
    };
  }
  if (notaFiscalUrl && !isValidHttpUrl(notaFiscalUrl)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      field: "notaFiscalUrl",
      error: "A URL da Nota Fiscal informada é inválida.",
    };
  }

  // 2. Carrega em paralelo: beneficiário (tecnicos_internos ou agentes_campo), usuário criador (usuarios) e contexto da origem
  const destinatarioCollection = isTecnico
    ? TECNICOS_COLLECTION
    : AGENTES_COLLECTION;
  const [destinatarioSnap, userSnap, contextRes] = await Promise.all([
    adminDb.collection(destinatarioCollection).doc(apoioId).get(),
    adminDb.collection("usuarios").doc(access.uid).get(),
    resolveOrigemContext({ origem, referenciaId, relatorioOverride }),
  ]);

  if (!contextRes.ok) {
    return contextRes;
  }

  if (!destinatarioSnap.exists) {
    return {
      ok: false,
      status: 404,
      code: "APOIO_NOT_FOUND",
      field: "apoioId",
      error: isTecnico
        ? "O técnico selecionado não foi encontrado no cadastro de técnicos."
        : "O apoio selecionado não foi encontrado no cadastro de agentes.",
    };
  }

  const destData = destinatarioSnap.data() || {};
  if (destData.ativo === false) {
    return {
      ok: false,
      status: 400,
      code: "APOIO_DISABLED",
      field: "apoioId",
      error: isTecnico
        ? "O técnico selecionado está desabilitado."
        : "O apoio selecionado está desabilitado.",
    };
  }

  const apoioNome = toTrimmedString(destData.nome);
  const apoioTelefone = parseTelefoneInt(destData.telefone);
  let apoioGrupo = "";
  let apoioIdSci2 = null;
  let apoioDocumento = "";
  const apoioChavePix = toTrimmedString(destData.chavePix);

  if (isTecnico) {
    apoioDocumento = toTrimmedString(destData.documento);
    if (!apoioNome) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_APOIO",
        field: "apoioId",
        error: "O técnico selecionado não possui nome cadastrado.",
      };
    }
    if (apoioTelefone === null) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_APOIO",
        field: "apoioId",
        error:
          "O técnico selecionado não possui telefone válido cadastrado. Atualize em Telecom > Manutenção > Técnicos.",
      };
    }
  } else {
    apoioGrupo = toTrimmedString(destData.nomeGrupo);
    const parsedApoioIdSci2 = parseSafeInt(destData.sci2Id);
    apoioIdSci2 =
      parsedApoioIdSci2 !== null && parsedApoioIdSci2 > 0
        ? parsedApoioIdSci2
        : null;

    if (!apoioNome) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_APOIO",
        field: "apoioId",
        error: "O apoio selecionado não possui nome cadastrado.",
      };
    }
    if (!apoioGrupo) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_APOIO",
        field: "apoioId",
        error:
          "O apoio selecionado não possui grupo (nomeGrupo) cadastrado. Atualize em Recrutamento > Agentes.",
      };
    }
    if (apoioTelefone === null) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_APOIO",
        field: "apoioId",
        error:
          "O apoio selecionado não possui telefone válido cadastrado. Atualize em Recrutamento > Agentes.",
      };
    }
  }

  // 3. Dados do criador
  const userData = userSnap.exists ? userSnap.data() || {} : {};
  const criadoPorId = access.uid;
  const criadoPorEmail =
    toTrimmedString(userData.email) || toTrimmedString(access.email);
  const criadoPorNome =
    toTrimmedString(userData.nome) || criadoPorEmail || "Usuário";

  if (!criadoPorId || !criadoPorNome || !criadoPorEmail) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CREATOR",
      error: "Não foi possível identificar os dados do usuário solicitante.",
    };
  }

  // 4. Valida campos obrigatórios de cliente e diretoria resolvidos do contexto
  if (!contextRes.clienteId || !contextRes.clienteNome) {
    return {
      ok: false,
      status: 400,
      code: "MISSING_CLIENT",
      error:
        "Não foi possível identificar o cliente (ID/nome) vinculado a este registro.",
    };
  }

  if (!contextRes.diretoriaId || !contextRes.diretoriaNome) {
    return {
      ok: false,
      status: 400,
      code: "MISSING_DIRETORIA",
      error:
        "Não foi possível resolver a diretoria (ID/nome) vinculada a este registro ou UEN. Verifique o cadastro de Equipes/Clientes.",
    };
  }

  // 5. Valida campos obrigatórios específicos da origem
  const spec = contextRes.specificFields;
  if (origem === PAGAMENTO_ORIGENS.SINDICANCIA) {
    if (!spec.sindicanciaId) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_SINDICANCIA_FIELD",
        error: "Identificador da sindicância ausente.",
      };
    }
    if (!spec.sindicanciaPlaca) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_SINDICANCIA_FIELD",
        error:
          "A sindicância precisa ter a placa preenchida para solicitar pagamento.",
      };
    }
    if (spec.sindicanciaNumero === null) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_SINDICANCIA_FIELD",
        error:
          "A sindicância precisa ter o número (numeroSindicancia) preenchido para solicitar pagamento.",
      };
    }
  } else if (origem === PAGAMENTO_ORIGENS.TICKET) {
    if (!spec.ticketId || !spec.ticketTipoId || !spec.ticketTipoNome) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_TICKET_FIELD",
        error:
          "O ticket não possui tipo de solicitação (solicitacaoId/solicitacaoNome) válido.",
      };
    }
    if (!spec.ticketProtocolo) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_TICKET_FIELD",
        error: "O ticket não possui protocolo cadastrado.",
      };
    }
    if (!spec.uenNome) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_TICKET_FIELD",
        error: "O ticket não possui UEN (uenNome) vinculada.",
      };
    }
  } else if (origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO) {
    if (!spec.relatorioId || !spec.relatorioSiteId || !spec.relatorioSiteNome) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_RELATORIO_FIELD",
        error: "O relatório de manutenção não possui site vinculado.",
      };
    }
    if (!spec.relatorioDataAbertura) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_RELATORIO_FIELD",
        error: "O relatório de manutenção não possui data de abertura (criadoEm).",
      };
    }
  }

  // 5b. Valida configuração de Rating da UEN (exigido apenas para Diretoria de Inteligência / DIPS)
  const ratingConfig = await resolveRatingConfigForUen({
    uenId: contextRes.uenId,
    uenNome: contextRes.uenNome,
    diretoriaId: contextRes.diretoriaId,
    diretoriaNome: contextRes.diretoriaNome,
  });

  let avaliacaoAgente = null;
  if (ratingConfig.required !== false) {
    if (!ratingConfig.configured) {
      const uenLabel =
        contextRes.uenNome || ratingConfig.uenNome || "deste registro";
      return {
        ok: false,
        status: 400,
        code: "RATING_UEN_NOT_CONFIGURED",
        field: "avaliacao",
        error: `Envio bloqueado: a UEN (${uenLabel}) ainda não possui as 5 perguntas de avaliação configuradas em Recrutamento > Rating.`,
      };
    }

    const rawAvaliacaoRespostas =
      body?.avaliacao && typeof body.avaliacao === "object"
        ? body.avaliacao.respostas ?? body.avaliacao
        : null;

    const avaliacaoValidation = validateAvaliacaoRespostas(
      rawAvaliacaoRespostas,
      ratingConfig.perguntas
    );

    if (!avaliacaoValidation.ok) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_RATING",
        field: "avaliacao",
        error: avaliacaoValidation.error,
      };
    }

    const resolvedUenId = ratingConfig.uenId || contextRes.uenId || "";
    const resolvedUenNome = contextRes.uenNome || ratingConfig.uenNome || "";
    const uenKey =
      toSafeUenMapKey(resolvedUenNome) || resolvedUenId || "GERAL";

    avaliacaoAgente = {
      uenId: resolvedUenId,
      uenNome: resolvedUenNome,
      uenKey,
      media: avaliacaoValidation.media,
      estrelas: avaliacaoValidation.estrelas,
      respostas: avaliacaoValidation.respostas,
      perguntas: avaliacaoValidation.detalhes,
      avaliadoEm: nowTimestamp,
      avaliadoPorId: criadoPorId,
      avaliadoPorNome: criadoPorNome,
    };
  }

  // 6. Monta documento final
  const docData = {
    origem,
    tipo,
    status: PAGAMENTO_STATUS_PADRAO,
    inicio: inicioTs,
    fim: fimTs,
    apoioId: destinatarioSnap.id,
    apoioTipo: isTecnico ? "tecnico" : "agente",
    apoioNome,
    ...(apoioGrupo ? { apoioGrupo } : {}),
    ...(apoioIdSci2 !== null ? { apoioIdSci2 } : {}),
    ...(apoioDocumento ? { apoioDocumento } : {}),
    ...(apoioChavePix ? { apoioChavePix } : {}),
    apoioTelefone,
    valor,
    criadoEm: nowTimestamp,
    criadoPorId,
    criadoPorNome,
    criadoPorEmail,
    horaAdicional,
    horaAdicionalQtd,
    kmAdicional,
    kmAdicionalQtd,
    valorExtra,
    valorExtraQtd,
    objetivo,
    observacao,
    clienteNome: contextRes.clienteNome,
    clienteId: contextRes.clienteId,
    diretoriaNome: contextRes.diretoriaNome,
    diretoriaId: contextRes.diretoriaId,
    notaFiscalUrl,
    ...(avaliacaoAgente ? { avaliacaoAgente } : {}),
    ...spec,
  };

  return {
    ok: true,
    docData,
    avaliacaoAgente,
    context: contextRes,
    criadoPorNome,
  };
}

export function buildControlePagamentos({
  origem,
  context,
  pagamentos = [],
  access,
}) {
  const podeLiberarPagamentos = canLiberarPagamentos(access);

  if (origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO) {
    const limiteAtingido = pagamentos.length >= 1;
    const isConcluido = context.status === "Concluido";
    const canCreate = context.status === "campoPreenchido" && !limiteAtingido;
    let motivoBloqueio = "";
    if (limiteAtingido) {
      motivoBloqueio =
        "Este relatório de manutenção já possui o pagamento registrado (limite de 1 por relatório).";
    } else if (isConcluido) {
      motivoBloqueio =
        "Relatório já concluído. O pagamento de relatórios é registrado na finalização.";
    } else if (context.status === "Pendente") {
      motivoBloqueio =
        "Aguarde o preenchimento em campo. O pagamento será solicitado obrigatoriamente na finalização interna.";
    }

    return {
      isClosed: context.isClosed,
      canCreate,
      pagamentoLiberado: false,
      pagamentoLiberadoPorNome: "",
      pagamentoLiberadoEm: null,
      podeLiberarPagamentos: false,
      limitePorRegistro: 1,
      limiteAtingido,
      motivoBloqueio,
    };
  }

  // Sindicância ou Ticket (sem limite de quantidade; bloqueado quando fechado salvo liberação excepcional de 1 uso)
  const isClosed = Boolean(context.isClosed);
  const pagamentoLiberado = Boolean(context.pagamentoLiberado);
  const canCreate = !isClosed || pagamentoLiberado;
  let motivoBloqueio = "";
  if (isClosed && !pagamentoLiberado) {
    motivoBloqueio =
      origem === PAGAMENTO_ORIGENS.SINDICANCIA
        ? "Esta sindicância está encerrada. Solicite a um gestor com permissão para liberar 1 pagamento."
        : "Este ticket está encerrado ou cancelado. Solicite a um gestor com permissão para liberar 1 pagamento.";
  }

  return {
    isClosed,
    canCreate,
    pagamentoLiberado,
    pagamentoLiberadoPorNome: context.pagamentoLiberadoPorNome || "",
    pagamentoLiberadoEm: context.pagamentoLiberadoEm || null,
    podeLiberarPagamentos,
    limitePorRegistro: null,
    limiteAtingido: false,
    motivoBloqueio,
  };
}

/**
 * Notifica o fluxo do Power Automate (URL_POWER_AUTOMATE_PAGAMENTOS) quando um pagamento é solicitado.
 * Executado em melhor esforço no servidor para não bloquear a gravação no Firestore.
 */
export async function notificarPowerAutomatePagamento(pagamento) {
  const webhookUrl = process.env.URL_POWER_AUTOMATE_PAGAMENTOS?.trim();
  if (!webhookUrl) {
    console.warn(
      "[PAGAMENTOS_WEBHOOK] URL_POWER_AUTOMATE_PAGAMENTOS não configurada."
    );
    return { sent: false, reason: "missing_url" };
  }

  const tipoDeAmbiente = process.env.AMBIENT_DEFAULT?.trim() || "";

  const payload = {
    tipoDeAmbiente,
    pagamentoId: pagamento?.id || "",
    origem: pagamento?.origem || "",
    tipo: pagamento?.tipo || "",
    status: pagamento?.status || PAGAMENTO_STATUS_PADRAO,
    inicio: pagamento?.inicio || "",
    fim: pagamento?.fim || "",
    uenNome: pagamento?.uenNome || "",
    apoioId: pagamento?.apoioId || "",
    apoioTipo: pagamento?.apoioTipo || "",
    apoioNome: pagamento?.apoioNome || "",
    apoioGrupo: pagamento?.apoioGrupo || "",
    ...(typeof pagamento?.apoioIdSci2 === "number" && pagamento.apoioIdSci2 > 0
      ? { apoioIdSci2: pagamento.apoioIdSci2 }
      : {}),
    apoioDocumento: pagamento?.apoioDocumento || "",
    apoioChavePix: pagamento?.apoioChavePix || "",
    apoioTelefone:
      typeof pagamento?.apoioTelefone === "number"
        ? pagamento.apoioTelefone
        : 0,
    valor: typeof pagamento?.valor === "number" ? pagamento.valor : 0,
    criadoEm: pagamento?.criadoEm || "",
    criadoPorId: pagamento?.criadoPorId || "",
    criadoPorNome: pagamento?.criadoPorNome || "",
    criadoPorEmail: pagamento?.criadoPorEmail || "",
    horaAdicional: Boolean(pagamento?.horaAdicional),
    horaAdicionalQtd:
      typeof pagamento?.horaAdicionalQtd === "number"
        ? pagamento.horaAdicionalQtd
        : 0,
    kmAdicional: Boolean(pagamento?.kmAdicional),
    kmAdicionalQtd:
      typeof pagamento?.kmAdicionalQtd === "number"
        ? pagamento.kmAdicionalQtd
        : 0,
    valorExtra: Boolean(pagamento?.valorExtra),
    valorExtraQtd:
      typeof pagamento?.valorExtraQtd === "number"
        ? pagamento.valorExtraQtd
        : 0,
    objetivo: pagamento?.objetivo || "",
    observacao: pagamento?.observacao || "",
    clienteId: pagamento?.clienteId || "",
    clienteNome: pagamento?.clienteNome || "",
    diretoriaId: pagamento?.diretoriaId || "",
    diretoriaNome: pagamento?.diretoriaNome || "",
    notaFiscalUrl: pagamento?.notaFiscalUrl || "",
    sindicanciaId: pagamento?.sindicanciaId || "",
    sindicanciaPlaca: pagamento?.sindicanciaPlaca || "",
    sindicanciaNumero:
      typeof pagamento?.sindicanciaNumero === "number"
        ? pagamento.sindicanciaNumero
        : 0,
    ticketId: pagamento?.ticketId || "",
    ticketTipoNome: pagamento?.ticketTipoNome || "",
    ticketTipoId: pagamento?.ticketTipoId || "",
    ticketProtocolo: pagamento?.ticketProtocolo || "",
    relatorioId: pagamento?.relatorioId || "",
    relatorioSiteId: pagamento?.relatorioSiteId || "",
    relatorioSiteNome: pagamento?.relatorioSiteNome || "",
    relatorioDataAbertura: pagamento?.relatorioDataAbertura || "",
    relatorioDataFinal: pagamento?.relatorioDataFinal || "",
    relatorioCriador: pagamento?.relatorioCriador || "",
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
        "[PAGAMENTOS_WEBHOOK] Falha HTTP ao acionar Power Automate:",
        response.status
      );
      return { sent: false, status: response.status };
    }

    return { sent: true, status: response.status };
  } catch (error) {
    console.error(
      "[PAGAMENTOS_WEBHOOK] Erro ao acionar Power Automate:",
      error?.name || error?.message
    );
    return { sent: false, reason: "request_error" };
  }
}
