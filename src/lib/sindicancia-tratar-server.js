import "server-only";
import { adminDb } from "@/lib/firebase";
import {
  DEFAULT_PRAZO_DIAS,
  calculateSindicanciaPrazo,
  normalizeStatusKey,
  toIsoOrNull,
} from "@/lib/sindicancia-tratar";

export const SINDICANCIAS_COLLECTION = "sindicancias";
export const CLIENTES_COLLECTION = "clientes";
export const AGENTES_COLLECTION = "agentes_campo";

export function toSafeString(value) {
  if (typeof value !== "string") return "";
  return value.trim();
}

export function toSafeInt(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

export function sanitizeClientPrazo(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed =
    typeof value === "number" && Number.isFinite(value)
      ? Math.trunc(value)
      : Number.parseInt(String(value).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 36500) return null;
  return parsed;
}

export function buildClientesIndex(clientesSnap) {
  const byId = new Map();
  const bySci2Id = new Map();
  const byNameNorm = new Map();

  clientesSnap.forEach((doc) => {
    const data = doc.data() || {};
    const entry = {
      id: doc.id,
      nome: toSafeString(data.nome),
      corSistema: toSafeString(data.corSistema) || "#3b82f6",
      sci2_cliId: Number.isInteger(data.sci2_cliId) ? data.sci2_cliId : null,
      sci2_cliNome: toSafeString(data.sci2_cliNome),
      prazo: sanitizeClientPrazo(data?.modulosContratados?.sindicancias?.prazo),
    };

    byId.set(doc.id, entry);
    if (entry.sci2_cliId !== null) {
      bySci2Id.set(entry.sci2_cliId, entry);
    }
    const nomeKey = normalizeStatusKey(entry.nome);
    if (nomeKey && !byNameNorm.has(nomeKey)) {
      byNameNorm.set(nomeKey, entry);
    }
    const sci2NomeKey = normalizeStatusKey(entry.sci2_cliNome);
    if (sci2NomeKey && !byNameNorm.has(sci2NomeKey)) {
      byNameNorm.set(sci2NomeKey, entry);
    }
  });

  return { byId, bySci2Id, byNameNorm };
}

export function resolveMatchedCliente(data = {}, indexes) {
  if (!indexes) return null;

  const docIdCandidate = toSafeString(data.clienteDocId);
  if (docIdCandidate && indexes.byId.has(docIdCandidate)) {
    return indexes.byId.get(docIdCandidate);
  }

  if (typeof data.clienteId === "string" && data.clienteId.trim()) {
    const strId = data.clienteId.trim();
    if (indexes.byId.has(strId)) {
      return indexes.byId.get(strId);
    }
  }

  const numericClienteId =
    toSafeInt(data.clienteId) ??
    toSafeInt(data.sci2CliId) ??
    toSafeInt(data.cliId);
  if (numericClienteId !== null && indexes.bySci2Id.has(numericClienteId)) {
    return indexes.bySci2Id.get(numericClienteId);
  }

  const nomeKey = normalizeStatusKey(toSafeString(data.nomeCliente));
  if (nomeKey && indexes.byNameNorm.has(nomeKey)) {
    return indexes.byNameNorm.get(nomeKey);
  }

  return null;
}

export async function resolveSingleClienteForSindicancia(
  data = {},
  { allowFullFallback = false } = {}
) {
  if (!adminDb) return null;

  const docIdCandidate =
    toSafeString(data.clienteDocId) ||
    (typeof data.clienteId === "string" && !/^\d+$/.test(data.clienteId.trim())
      ? data.clienteId.trim()
      : "");

  if (docIdCandidate) {
    const snap = await adminDb
      .collection(CLIENTES_COLLECTION)
      .doc(docIdCandidate)
      .get();
    if (snap.exists) {
      const cData = snap.data() || {};
      return {
        id: snap.id,
        nome: toSafeString(cData.nome),
        corSistema: toSafeString(cData.corSistema) || "#3b82f6",
        prazo: sanitizeClientPrazo(cData?.modulosContratados?.sindicancias?.prazo),
      };
    }
  }

  const numericClienteId =
    toSafeInt(data.clienteId) ??
    toSafeInt(data.sci2CliId) ??
    toSafeInt(data.cliId);

  if (numericClienteId !== null) {
    const snap = await adminDb
      .collection(CLIENTES_COLLECTION)
      .where("sci2_cliId", "==", numericClienteId)
      .limit(1)
      .select("nome", "corSistema", "modulosContratados")
      .get();

    if (!snap.empty) {
      const doc = snap.docs[0];
      const cData = doc.data() || {};
      return {
        id: doc.id,
        nome: toSafeString(cData.nome),
        corSistema: toSafeString(cData.corSistema) || "#3b82f6",
        prazo: sanitizeClientPrazo(cData?.modulosContratados?.sindicancias?.prazo),
      };
    }
  }

  const rawNomeCliente = toSafeString(data.nomeCliente);
  if (!rawNomeCliente) return null;

  const byExactNameSnap = await adminDb
    .collection(CLIENTES_COLLECTION)
    .where("nome", "==", rawNomeCliente)
    .limit(1)
    .select("nome", "corSistema", "modulosContratados")
    .get();

  if (!byExactNameSnap.empty) {
    const doc = byExactNameSnap.docs[0];
    const cData = doc.data() || {};
    return {
      id: doc.id,
      nome: toSafeString(cData.nome),
      corSistema: toSafeString(cData.corSistema) || "#3b82f6",
      prazo: sanitizeClientPrazo(cData?.modulosContratados?.sindicancias?.prazo),
    };
  }

  if (!allowFullFallback) return null;

  const clientesSnap = await adminDb
    .collection(CLIENTES_COLLECTION)
    .select(
      "nome",
      "corSistema",
      "modulosContratados",
      "sci2_cliId",
      "sci2_cliNome"
    )
    .get();
  const indexes = buildClientesIndex(clientesSnap);
  return resolveMatchedCliente(data, indexes);
}

export function serializeHistorico(rawHistorico) {
  if (!Array.isArray(rawHistorico)) return [];
  return rawHistorico.map((entry) => {
    const obj = {
      alteradoPor: toSafeString(entry?.alteradoPor) || "Sistema",
      data: toIsoOrNull(entry?.data),
      status: toSafeString(entry?.status),
    };
    if (typeof entry?.agenteNome === "string" && entry.agenteNome.trim()) {
      obj.agenteNome = entry.agenteNome.trim();
    }
    if (typeof entry?.agenteId === "string" && entry.agenteId.trim()) {
      obj.agenteId = entry.agenteId.trim();
    }
    if (typeof entry?.observacao === "string" && entry.observacao.trim()) {
      obj.observacao = entry.observacao.trim();
    }
    if (typeof entry?.entregueNoPrazo === "boolean") {
      obj.entregueNoPrazo = entry.entregueNoPrazo;
    }
    if (
      typeof entry?.tipoAlteracao === "string" &&
      entry.tipoAlteracao.trim()
    ) {
      obj.tipoAlteracao = entry.tipoAlteracao.trim();
    }
    if (entry?.foraDaSequencia === true) {
      obj.foraDaSequencia = true;
    }
    return obj;
  });
}

export function formatSindicanciaResponse(
  id,
  data = {},
  matchedCliente = null,
  nowMs = Date.now()
) {
  const currentStatus = toSafeString(data.status) || "pendente";
  const rawHistorico = Array.isArray(data.historico) ? data.historico : [];
  const clientPrazo = matchedCliente?.prazo ?? null;
  const prazoPersonalizado = Number.isInteger(clientPrazo);
  const prazoBase = prazoPersonalizado ? clientPrazo : DEFAULT_PRAZO_DIAS;

  const prazoInfo = calculateSindicanciaPrazo({
    dataAbertura: data.dataSindicancia ?? data.criadoEm ?? data.dataAbertura,
    prazoDias: prazoBase,
    historico: rawHistorico,
    diasSuspensosStored: data.diasSuspensos,
    tempoSuspensoMsStored: data.tempoSuspensoMs,
    suspensoEm: data.suspensoEm,
    currentStatus,
    dataFinalizacao: data.dataFinalizacao,
    entregueNoPrazoStored: data.entregueNoPrazo,
    referenceMs: nowMs,
  });

  const statusAntesSuspensao =
    toSafeString(data.statusAntesSuspensao) ||
    prazoInfo.lastNonSuspensoStatus ||
    null;

  return {
    id,
    numeroSindicancia:
      typeof data.numeroSindicancia === "number"
        ? data.numeroSindicancia
        : toSafeInt(data.numeroSindicancia),
    dataSindicancia: toIsoOrNull(
      data.dataSindicancia ?? data.criadoEm ?? data.dataAbertura
    ),
    nomeCliente:
      toSafeString(data.nomeCliente) || matchedCliente?.nome || "Não informado",
    clienteId: data.clienteId ?? null,
    clienteDocId: matchedCliente?.id || toSafeString(data.clienteDocId) || null,
    clienteCor: matchedCliente?.corSistema || null,
    nomeTipoSindicancia: toSafeString(data.nomeTipoSindicancia),
    nomeTipoVeiculo: toSafeString(data.nomeTipoVeiculo),
    nomeModalidade: toSafeString(data.nomeModalidade),
    placa: toSafeString(data.placa).toUpperCase(),
    cidade: toSafeString(data.cidade),
    estado: toSafeString(data.estado),
    descricaoSindicancia: toSafeString(data.descricaoSindicancia),
    criadorSindicancia: toSafeString(data.criadorSindicancia),
    nomeAnalista: toSafeString(data.nomeAnalista),
    analistaUid: toSafeString(data.analistaUid) || null,
    status: currentStatus,
    statusParecer: toSafeString(data.statusParecer),
    statusCampo: toSafeString(data.statusCampo),
    statusAntesSuspensao,
    passouPorCampo: prazoInfo.passouPorCampo,
    agenteId: toSafeString(data.agenteId) || null,
    agenteNome: toSafeString(data.agenteNome) || null,
    prazoDias: prazoInfo.prazoDias,
    prazoPersonalizado,
    diasSuspensos: prazoInfo.diasSuspensos,
    diasSuspensaoAtual: prazoInfo.diasSuspensaoAtual,
    diasSuspensosTotal: prazoInfo.diasSuspensosTotal,
    dataLimiteBase: prazoInfo.dataLimiteBaseIso,
    dataLimite: prazoInfo.dataLimiteIso,
    diasRestantes: prazoInfo.diasRestantes,
    entregueNoPrazo: prazoInfo.entregueNoPrazo,
    dataFinalizacao: prazoInfo.dataFinalizacaoIso,
    dataCancelamento: toIsoOrNull(data.dataCancelamento),
    suspensoEm: prazoInfo.suspensoEmIso,
    atualizadoEm: toIsoOrNull(data.atualizadoEm),
    pagamentoLiberado: Boolean(data.pagamentoLiberado),
    pagamentoLiberadoPorNome: toSafeString(data.pagamentoLiberadoPorNome) || null,
    pagamentoLiberadoEm: toIsoOrNull(data.pagamentoLiberadoEm),
    historico: serializeHistorico(rawHistorico),
  };
}
