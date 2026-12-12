import { adminDb, Timestamp } from "@/lib/firebase";
import { formatDateBr, parseDateParts, pad2 } from "@/lib/escalas-utils";

const TIPOS_VALIDOS = ["5x2", "12x36"];

export function serializeTimestamp(val) {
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

/**
 * Converte "YYYY-MM-DD" para Timestamp às 12:00 UTC (mesmo dia civil em qualquer fuso brasileiro).
 */
export function dateKeyToTimestamp(dateStr) {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  return Timestamp.fromDate(
    new Date(Date.UTC(parts.year, parts.monthIndex, parts.day, 12, 0, 0, 0))
  );
}

/**
 * Converte "YYYY-MM-DD" para mesReferencia ("YYYY-MM").
 */
export function dateKeyToMesReferencia(dateStr) {
  const parts = parseDateParts(dateStr);
  if (!parts) return "";
  return `${parts.year}-${pad2(parts.monthIndex + 1)}`;
}

/**
 * Busca e serializa todas as escalas associadas a um UID (filtrando vínculos do próprio usuário).
 */
export async function carregarEscalasDoUsuario(uid) {
  const [snapTodos, snapAtivos] = await Promise.all([
    adminDb
      .collection("escalas")
      .where("todosUsuarios", "array-contains", uid)
      .get(),
    adminDb
      .collection("escalas")
      .where("usuarios", "array-contains", uid)
      .get(),
  ]);

  const docsMap = new Map();
  snapTodos.forEach((doc) => docsMap.set(doc.id, doc));
  snapAtivos.forEach((doc) => docsMap.set(doc.id, doc));

  const diretoriaIdsPendentes = new Set();
  docsMap.forEach((doc) => {
    const data = doc.data();
    if (!data?.diretoria && data?.diretoriaId) {
      diretoriaIdsPendentes.add(data.diretoriaId);
    }
  });

  const diretoriasMap = new Map();
  if (diretoriaIdsPendentes.size > 0) {
    const dirDocs = await Promise.all(
      Array.from(diretoriaIdsPendentes).map((id) =>
        adminDb.collection("diretorias").doc(id).get()
      )
    );
    dirDocs.forEach((d) => {
      if (d.exists) {
        diretoriasMap.set(d.id, d.data()?.nome || "Não definida");
      }
    });
  }

  const escalas = [];
  docsMap.forEach((doc) => {
    const data = doc.data() || {};
    const uidsAtivos = Array.isArray(data.usuarios) ? data.usuarios : [];
    const ativoNaEscala = uidsAtivos.includes(uid);
    const tipo = TIPOS_VALIDOS.includes(data.tipo) ? data.tipo : "5x2";

    const meusVinculos = (Array.isArray(data.vinculos) ? data.vinculos : [])
      .filter((v) => v?.uid === uid)
      .map((v) => ({
        dataInicioVinculo: serializeTimestamp(v?.dataInicioVinculo),
        dataFimVinculo: serializeTimestamp(v?.dataFimVinculo),
      }));

    escalas.push({
      id: doc.id,
      nome: data.nome || "Escala sem nome",
      diretoriaId: data.diretoriaId || "",
      diretoria:
        data.diretoria ||
        diretoriasMap.get(data.diretoriaId) ||
        "Não definida",
      tipo,
      dataInicio: typeof data.dataInicio === "string" ? data.dataInicio : null,
      diasHomeOffice:
        tipo === "12x36"
          ? []
          : Array.isArray(data.diasHomeOffice)
          ? data.diasHomeOffice
          : [],
      entrada: data.entrada || "",
      saida: data.saida || "",
      ativoNaEscala,
      vinculos: meusVinculos,
    });
  });

  escalas.sort((a, b) => {
    if (a.ativoNaEscala !== b.ativoNaEscala) {
      return a.ativoNaEscala ? -1 : 1;
    }
    return a.nome.localeCompare(b.nome, "pt-BR");
  });

  return escalas;
}

/**
 * Enriquece e serializa documentos de `trocas_wfm` com nomes de usuários e escalas.
 */
export async function enriquecerTrocasWfm(docs) {
  if (!Array.isArray(docs) || docs.length === 0) return [];

  const userIds = new Set();
  const escalaIds = new Set();

  for (const doc of docs) {
    const data = typeof doc.data === "function" ? doc.data() : doc;
    if (data?.solicitanteId) userIds.add(data.solicitanteId);
    if (data?.solicitadoId) userIds.add(data.solicitadoId);
    if (data?.aprovadoPorUid) userIds.add(data.aprovadoPorUid);
    if (data?.escalaId) escalaIds.add(data.escalaId);
  }

  const [userSnaps, escalaSnaps] = await Promise.all([
    Promise.all(
      Array.from(userIds).map((id) =>
        adminDb.collection("usuarios").doc(id).get()
      )
    ),
    Promise.all(
      Array.from(escalaIds).map((id) =>
        adminDb.collection("escalas").doc(id).get()
      )
    ),
  ]);

  const usersMap = new Map();
  userSnaps.forEach((snap) => {
    if (snap.exists) {
      const u = snap.data() || {};
      usersMap.set(snap.id, {
        nome: u.nome || "Colaborador",
        email: u.email || "",
        cargo: u.cargo || "",
        diretoria: u.diretoriaNome || u.diretoria || "",
      });
    }
  });

  const escalasMap = new Map();
  escalaSnaps.forEach((snap) => {
    if (snap.exists) {
      const e = snap.data() || {};
      escalasMap.set(snap.id, {
        nome: e.nome || "Escala",
        entrada: e.entrada || "",
        saida: e.saida || "",
      });
    }
  });

  const result = docs.map((doc) => {
    const data = doc.data() || {};
    const solicitanteInfo = usersMap.get(data.solicitanteId);
    const solicitadoInfo = data.solicitadoId
      ? usersMap.get(data.solicitadoId)
      : null;
    const escalaInfo = data.escalaId ? escalasMap.get(data.escalaId) : null;

    return {
      id: doc.id,
      aprovadoEm: serializeTimestamp(data.aprovadoEm),
      aprovadoPorNome: data.aprovadoPorNome || "",
      aprovadoPorUid: data.aprovadoPorUid || "",
      atualizadoEm: serializeTimestamp(data.atualizadoEm),
      criadoEm: serializeTimestamp(data.criadoEm),
      dataFolgaColega: serializeTimestamp(data.dataFolgaColega),
      dataFolgaSolicitante: serializeTimestamp(data.dataFolgaSolicitante),
      diretoriaNome: data.diretoriaNome || "",
      diretoriaUid: data.diretoriaUid || "",
      escalaId: data.escalaId || "",
      escalaNome: escalaInfo?.nome || "",
      escalaHorario:
        escalaInfo?.entrada && escalaInfo?.saida
          ? `${escalaInfo.entrada} – ${escalaInfo.saida}`
          : "",
      mesReferencia: data.mesReferencia || "",
      solicitanteId: data.solicitanteId || "",
      solicitanteNome: solicitanteInfo?.nome || "Colaborador",
      solicitanteEmail: solicitanteInfo?.email || "",
      solicitanteCargo: solicitanteInfo?.cargo || "",
      solicitanteDiretoria:
        solicitanteInfo?.diretoria || data.diretoriaNome || "",
      solicitadoId: data.solicitadoId || "",
      solicitadoNome: solicitadoInfo?.nome || (data.solicitadoId ? "Colega" : ""),
      solicitadoEmail: solicitadoInfo?.email || "",
      solicitadoCargo: solicitadoInfo?.cargo || "",
      solicitadoDiretoria:
        solicitadoInfo?.diretoria ||
        (data.solicitadoId ? data.diretoriaNome || "" : ""),
      status: data.status || "aguardando solicitado",
      tipo: data.tipo || "12x36",
    };
  });

  result.sort((a, b) => {
    const tA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
    const tB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
    return tB - tA;
  });

  return result;
}

/**
 * Notifica o fluxo do Power Automate (Teams/E-mail) sobre a transição da troca WFM.
 * Executado em melhor esforço no servidor para não bloquear a persistência no Firestore.
 */
export async function notificarPowerAutomateTrocaWfm(troca) {
  const webhookUrl = process.env.URL_POWER_AUTOMATE_TROCAS_DE_FOLGA?.trim();
  if (!webhookUrl) {
    console.warn(
      "[TROCAS_WFM_WEBHOOK] URL_POWER_AUTOMATE_TROCAS_DE_FOLGA não configurada."
    );
    return { sent: false, reason: "missing_url" };
  }

  const tipoDeAmbiente = process.env.AMBIENT_DEFAULT?.trim() || "";

  const payload = {
    status: troca?.status || "",
    tipoDeAmbiente,
    trocaId: troca?.id || "",
    tipo: troca?.tipo || "",
    diretoriaNome: troca?.diretoriaNome || "",
    diretoriaUid: troca?.diretoriaUid || "",
    escalaNome: troca?.escalaNome || "",
    solicitanteId: troca?.solicitanteId || "",
    solicitanteNome: troca?.solicitanteNome || "",
    solicitanteEmail: troca?.solicitanteEmail || "",
    solicitadoId: troca?.solicitadoId || "",
    solicitadoNome: troca?.solicitadoNome || "",
    solicitadoEmail: troca?.solicitadoEmail || "",
    aprovadoPorNome: troca?.aprovadoPorNome || "",
    aprovadoPorUid: troca?.aprovadoPorUid || "",
    dataFolgaSolicitante: troca?.dataFolgaSolicitante
      ? formatDateBr(troca.dataFolgaSolicitante)
      : "",
    dataFolgaColega: troca?.dataFolgaColega
      ? formatDateBr(troca.dataFolgaColega)
      : "",
    mesReferencia: troca?.mesReferencia || "",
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
        "[TROCAS_WFM_WEBHOOK] Falha HTTP ao acionar Power Automate:",
        response.status
      );
      return { sent: false, status: response.status };
    }

    return { sent: true, status: response.status };
  } catch (error) {
    console.error(
      "[TROCAS_WFM_WEBHOOK] Erro ao acionar Power Automate:",
      error?.name || error?.message
    );
    return { sent: false, reason: "request_error" };
  }
}

