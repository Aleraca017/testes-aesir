import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { normalizeUf } from "@/constants/brasil-ufs";
import {
  CLIENTES_COLLECTION,
  SINDICANCIAS_COLLECTION,
  toSafeInt,
} from "@/lib/sindicancia-tratar-server";
import {
  MAX_DESCRIPTION_LENGTH,
  MIN_DESCRIPTION_LENGTH,
  buildReferenciaExterna,
  getTodayBrtIsoDate,
  isValidIsoDate,
  isoDateToSafeUtcDate,
  toPositiveInt,
  toTrimmedString,
  validateEmailAddress,
  validatePlaca,
} from "@/lib/sindicancia-nova";

const ROTA_PERMISSAO = "inteligencia-sindicancia-nova";
const SCI2_POST_TIMEOUT_MS = 25_000;
const POWER_AUTOMATE_TIMEOUT_MS = 8_000;
const CONFIG_COLLECTION = "config_sindicancias";
const DISTRIBUICAO_DOC_ID = "distribuicao";

/**
 * Notifica o fluxo do Power Automate (URL_POWER_AUTOMATE_SINDICANCIAS) em melhor esforço.
 */
async function notificarPowerAutomateSindicancia(dados) {
  const webhookUrl = process.env.URL_POWER_AUTOMATE_SINDICANCIAS?.trim();
  if (!webhookUrl) {
    console.warn(
      "[SINDICANCIA_NOVA_WEBHOOK] URL_POWER_AUTOMATE_SINDICANCIAS não configurada."
    );
    return { sent: false, reason: "missing_url" };
  }

  const tipoDeAmbiente = process.env.AMBIENT_DEFAULT?.trim() || "";

  const payload = {
    tipoDeAmbiente,
    id: dados.id || "",
    inqId: dados.inqId || "",
    numeroSindicancia:
      typeof dados.numeroSindicancia === "number" ? dados.numeroSindicancia : 0,
    inqReportDescription: dados.inqReportDescription || "",
    referenciaExterna: dados.referenciaExterna || "",
    origem: "AESIR",
    status: "pendente",
    clienteId: typeof dados.clienteId === "number" ? dados.clienteId : 0,
    clienteDocId: dados.clienteDocId || "",
    clienteNome: dados.clienteNome || "",
    clienteCor: dados.clienteCor || "",
    tipoEventoId: typeof dados.tipoEventoId === "number" ? dados.tipoEventoId : 0,
    tipoEventoNome: dados.tipoEventoNome || "",
    tipoVeiculoId:
      typeof dados.tipoVeiculoId === "number" ? dados.tipoVeiculoId : 0,
    tipoVeiculoNome: dados.tipoVeiculoNome || "",
    modalidadeId: typeof dados.modalidadeId === "number" ? dados.modalidadeId : 0,
    modalidadeNome: dados.modalidadeNome || "",
    placa: dados.placa || "",
    marcaVeiculo: dados.marcaVeiculo || "",
    modeloVeiculo: dados.modeloVeiculo || "",
    associado: dados.associado || "",
    dataFatos: dados.dataFatos || "",
    estadoId: typeof dados.estadoId === "number" ? dados.estadoId : 0,
    estadoUf: dados.estadoUf || "",
    estadoNome: dados.estadoNome || "",
    cidadeId: typeof dados.cidadeId === "number" ? dados.cidadeId : 0,
    cidadeNome: dados.cidadeNome || "",
    descricaoSindicancia: dados.descricaoSindicancia || "",
    analistaUid: dados.analistaUid || "",
    analistaNome: dados.analistaNome || "",
    analistaSci2Id:
      typeof dados.analistaSci2Id === "number" ? dados.analistaSci2Id : 0,
    solicitanteNome: dados.solicitanteNome || "",
    solicitanteEmail: dados.solicitanteEmail || "",
    criadoPorUid: dados.criadoPorUid || "",
    criadoPorNome: dados.criadoPorNome || "",
    criadoPorEmail: dados.criadoPorEmail || "",
    criadoEm: dados.criadoEm || "",
  };

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(POWER_AUTOMATE_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.error(
        "[SINDICANCIA_NOVA_WEBHOOK] Falha HTTP ao acionar Power Automate:",
        response.status
      );
      return { sent: false, status: response.status };
    }

    return { sent: true, status: response.status };
  } catch (error) {
    console.error(
      "[SINDICANCIA_NOVA_WEBHOOK] Erro ao acionar Power Automate:",
      error?.name === "TimeoutError" || error?.name === "AbortError"
        ? "Timeout ao enviar webhook"
        : error?.message || "Erro desconhecido"
    );
    return { sent: false, reason: "fetch_error" };
  }
}

function sanitizeUidList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const list = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const uid = item.trim();
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    list.push(uid);
  }
  return list;
}

/**
 * Seleciona atomicamente o próximo analista elegível na fila circular (round-robin).
 * - Considera apenas usuários ativos, não-clientes, com sindicante === true e sindicanteIdSci2 válido.
 * - Garante que, havendo 2 ou mais analistas, nunca repete o analista da última distribuição.
 * - Move o analista escolhido para o final da fila em config_sindicancias/distribuicao.
 */
async function reservarProximoAnalista() {
  const usuariosSnap = await adminDb
    .collection("usuarios")
    .where("sindicante", "==", true)
    .select("nome", "email", "ativo", "clienteId", "role", "sindicanteIdSci2")
    .get();

  const elegiveis = [];
  usuariosSnap.forEach((doc) => {
    const data = doc.data() || {};
    if (data.ativo === false) return;
    if (data.clienteId || data.role === "cliente") return;
    const sindicanteIdSci2 = toPositiveInt(data.sindicanteIdSci2);
    if (sindicanteIdSci2 === null) return;

    const nome =
      toTrimmedString(data.nome) ||
      toTrimmedString(data.email) ||
      "Analista sem nome";

    elegiveis.push({
      uid: doc.id,
      nome,
      sindicanteIdSci2,
    });
  });

  if (elegiveis.length === 0) {
    return null;
  }

  elegiveis.sort((a, b) => {
    const byName = a.nome.localeCompare(b.nome, "pt-BR");
    return byName !== 0 ? byName : a.uid.localeCompare(b.uid);
  });

  const elegiveisMap = new Map(elegiveis.map((a) => [a.uid, a]));
  const distRef = adminDb.collection(CONFIG_COLLECTION).doc(DISTRIBUICAO_DOC_ID);

  return await adminDb.runTransaction(async (tx) => {
    const distSnap = await tx.get(distRef);
    const distData = distSnap.exists ? distSnap.data() || {} : {};
    const filaSalva = sanitizeUidList(distData.fila);
    const ultimoAnalistaUid = toTrimmedString(distData.ultimoAnalistaUid);

    const filaExistente = filaSalva.filter((uid) => elegiveisMap.has(uid));
    const filaExistenteSet = new Set(filaExistente);
    const novosUids = elegiveis
      .map((a) => a.uid)
      .filter((uid) => !filaExistenteSet.has(uid));

    const filaReconciliada = [...novosUids, ...filaExistente];

    if (
      filaReconciliada.length >= 2 &&
      ultimoAnalistaUid &&
      filaReconciliada[0] === ultimoAnalistaUid
    ) {
      filaReconciliada.push(filaReconciliada.shift());
    }

    const escolhidoUid = filaReconciliada[0];
    const escolhido = elegiveisMap.get(escolhidoUid);
    const novaFila = [...filaReconciliada.slice(1), escolhidoUid];

    tx.set(
      distRef,
      {
        fila: novaFila,
        ultimoAnalistaUid: escolhido.uid,
        ultimoAnalistaNome: escolhido.nome,
        ultimoAnalistaSci2Id: escolhido.sindicanteIdSci2,
        ultimaDistribuicaoEm: Timestamp.now(),
      },
      { merge: true }
    );

    return {
      analista: escolhido,
      previousState: {
        fila: filaSalva,
        ultimoAnalistaUid,
        ultimoAnalistaNome: toTrimmedString(distData.ultimoAnalistaNome),
        ultimoAnalistaSci2Id: toPositiveInt(distData.ultimoAnalistaSci2Id),
      },
    };
  });
}

/**
 * Em caso de falha ao criar a sindicância no SCI2, devolve o analista reservado
 * para a frente da fila (best-effort) para que ele não perca a vez.
 */
async function reverterReservaAnalista(escolhidoUid, previousState) {
  try {
    const distRef = adminDb
      .collection(CONFIG_COLLECTION)
      .doc(DISTRIBUICAO_DOC_ID);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(distRef);
      if (!snap.exists) return;
      const data = snap.data() || {};
      const filaAtual = sanitizeUidList(data.fila).filter(
        (uid) => uid !== escolhidoUid
      );
      const novaFila = [escolhidoUid, ...filaAtual];

      const patch = { fila: novaFila };
      if (toTrimmedString(data.ultimoAnalistaUid) === escolhidoUid) {
        patch.ultimoAnalistaUid = previousState?.ultimoAnalistaUid || "";
        patch.ultimoAnalistaNome = previousState?.ultimoAnalistaNome || "";
        patch.ultimoAnalistaSci2Id =
          previousState?.ultimoAnalistaSci2Id ?? null;
      }

      tx.set(distRef, patch, { merge: true });
    });
  } catch (err) {
    console.error(
      "[SINDICANCIA_NOVA_ROLLBACK_FILA_WARN]",
      err?.code || err?.message
    );
  }
}

function stripUndefinedDeep(value) {
  if (value === undefined) return null;
  if (value === null || typeof value !== "object") return value;
  if (
    value instanceof Timestamp ||
    value instanceof Date ||
    typeof value.toDate === "function"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item));
  }
  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue;
    clean[k] = stripUndefinedDeep(v);
  }
  return clean;
}

function extractSci2ErrorMessage(data, status) {
  if (!data) {
    return `A API SCI2 retornou erro (HTTP ${status}) ao criar a sindicância.`;
  }
  if (typeof data === "string" && data.trim()) {
    return data.trim();
  }
  if (typeof data.message === "string" && data.message.trim()) {
    return data.message.trim();
  }
  if (Array.isArray(data.message) && data.message.length > 0) {
    return data.message.map((m) => String(m)).join("; ");
  }
  if (typeof data.error === "string" && data.error.trim()) {
    return data.error.trim();
  }
  return `A API SCI2 retornou erro (HTTP ${status}) ao criar a sindicância.`;
}

function parseSci2CreationResponse(raw) {
  const source =
    raw?.data &&
    typeof raw.data === "object" &&
    !Array.isArray(raw.data) &&
    (raw.data.inqId !== undefined ||
      raw.data.inqReportNumber !== undefined ||
      raw.data.inqReportDescription !== undefined)
      ? raw.data
      : raw && typeof raw === "object" && !Array.isArray(raw)
      ? raw
      : {};

  const inqId =
    source.inqId !== undefined && source.inqId !== null
      ? String(source.inqId).trim()
      : "";
  const inqReportNumber = toSafeInt(source.inqReportNumber);
  const inqReportDescription = toTrimmedString(source.inqReportDescription);

  const sanitizedRaw = stripUndefinedDeep(source);

  return {
    inqId,
    inqReportNumber,
    inqReportDescription,
    sanitizedRaw,
  };
}

// POST /api/inteligencia/sindicancia/nova -> Cria a sindicância no SCI2 (/sindicancias) e grava no Firestore
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: ROTA_PERMISSAO,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const baseUrl = process.env.SCI2_BASE_URL_APISCI2?.trim()?.replace(/\/+$/, "");
    const apiKey = process.env.ALEXANDRE_KEY?.trim();

    if (!baseUrl || !apiKey) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Integração com a API SCI2 não está configurada no servidor.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { code: "INVALID_BODY", error: "Payload inválido." },
        { status: 400 }
      );
    }

    // Validação rigorosa de todos os campos obrigatórios
    const cliId = toPositiveInt(body.cliId);
    const itpId = toPositiveInt(body.itpId);
    const vetId = toPositiveInt(body.vetId);
    const iqmId = toPositiveInt(body.iqmId);
    const estId = toPositiveInt(body.estId);
    const locNu = toPositiveInt(body.locNu);

    if (cliId === null) {
      return NextResponse.json(
        { code: "INVALID_INPUT", field: "cliId", error: "Selecione o cliente." },
        { status: 400 }
      );
    }
    if (itpId === null) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "itpId",
          error: "Selecione o tipo de evento.",
        },
        { status: 400 }
      );
    }
    if (vetId === null) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "vetId",
          error: "Selecione o tipo de veículo.",
        },
        { status: 400 }
      );
    }
    if (iqmId === null) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "iqmId",
          error: "Selecione a modalidade.",
        },
        { status: 400 }
      );
    }
    if (estId === null) {
      return NextResponse.json(
        { code: "INVALID_INPUT", field: "estId", error: "Selecione o estado." },
        { status: 400 }
      );
    }
    if (locNu === null) {
      return NextResponse.json(
        { code: "INVALID_INPUT", field: "locNu", error: "Selecione a cidade." },
        { status: 400 }
      );
    }

    const placaCheck = validatePlaca(body.inqPlate);
    if (!placaCheck.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", field: "inqPlate", error: placaCheck.error },
        { status: 400 }
      );
    }

    const inqDateFacts = toTrimmedString(body.inqDateFacts);
    if (!isValidIsoDate(inqDateFacts)) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "inqDateFacts",
          error: "Informe uma data dos fatos válida (AAAA-MM-DD).",
        },
        { status: 400 }
      );
    }
    const dataFatosDate = isoDateToSafeUtcDate(inqDateFacts);
    if (!dataFatosDate) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "inqDateFacts",
          error: "Data dos fatos inválida.",
        },
        { status: 400 }
      );
    }

    const inqName = toTrimmedString(body.inqName)
      .replace(/\s+/g, " ")
      .slice(0, 160);
    if (inqName.length < 2) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "inqName",
          error: "Informe o nome do associado.",
        },
        { status: 400 }
      );
    }

    const inqBrand = toTrimmedString(body.inqBrand).slice(0, 120);
    if (!inqBrand) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "inqBrand",
          error: "Selecione ou informe a marca do veículo.",
        },
        { status: 400 }
      );
    }

    const inqModel = toTrimmedString(body.inqModel).slice(0, 160);
    if (!inqModel) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "inqModel",
          error: "Selecione ou informe o modelo do veículo.",
        },
        { status: 400 }
      );
    }

    const inqDescription = toTrimmedString(body.inqDescription).slice(
      0,
      MAX_DESCRIPTION_LENGTH
    );
    if (inqDescription.length < MIN_DESCRIPTION_LENGTH) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "inqDescription",
          error: `Informe uma descrição com pelo menos ${MIN_DESCRIPTION_LENGTH} caracteres.`,
        },
        { status: 400 }
      );
    }

    const solicitanteNome = toTrimmedString(body?.solicitante?.nome)
      .replace(/\s+/g, " ")
      .slice(0, 120);
    if (solicitanteNome.length < 2) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "solicitante",
          error: "Selecione ou cadastre um solicitante válido.",
        },
        { status: 400 }
      );
    }

    const solicitanteEmailCheck = validateEmailAddress(body?.solicitante?.email);
    if (!solicitanteEmailCheck.ok) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "solicitante",
          error: solicitanteEmailCheck.error,
        },
        { status: 400 }
      );
    }

    // Metadados legíveis dos selects para salvar no banco do AESIR (compatível com Tratar / Metas)
    const meta =
      body.meta && typeof body.meta === "object" && !Array.isArray(body.meta)
        ? body.meta
        : {};
    const clienteNome = toTrimmedString(meta.clienteNome).slice(0, 160);
    const tipoEventoLabel = toTrimmedString(meta.tipoEventoLabel).slice(0, 120);
    const tipoVeiculoLabel = toTrimmedString(meta.tipoVeiculoLabel).slice(0, 120);
    const modalidadeLabel = toTrimmedString(meta.modalidadeLabel).slice(0, 120);
    const estadoLabel = toTrimmedString(meta.estadoLabel).slice(0, 120);
    const estadoUf =
      normalizeUf(meta.estadoUf || "") ||
      toTrimmedString(meta.estadoUf).toUpperCase().slice(0, 2);
    const cidadeLabel = toTrimmedString(meta.cidadeLabel).slice(0, 160);

    // Referência externa gerada autoritativamente no servidor com data de abertura (BRT) + placa normalizada sem hífen
    const aberturaIsoDate = getTodayBrtIsoDate();
    const referenciaExterna = buildReferenciaExterna(
      aberturaIsoDate,
      placaCheck.normalized
    );

    // Valida que o cliente selecionado existe no banco com sci2_cliId válido
    const clienteSnap = await adminDb
      .collection(CLIENTES_COLLECTION)
      .where("sci2_cliId", "==", cliId)
      .limit(1)
      .select("nome", "corSistema")
      .get();

    if (clienteSnap.empty) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          field: "cliId",
          error:
            "Cliente não encontrado ou sem vínculo SCI2 válido no cadastro de clientes.",
        },
        { status: 400 }
      );
    }

    const matchedClienteDocId = clienteSnap.docs[0].id;
    const matchedClienteData = clienteSnap.docs[0].data() || {};
    const matchedClienteNome = toTrimmedString(matchedClienteData.nome);
    const matchedClienteCor =
      toTrimmedString(matchedClienteData.corSistema) || "#3b82f6";

    // Distribuição automática em fila circular (obrigatório ter analista ativo com vínculo SCI2)
    const reservaAnalista = await reservarProximoAnalista();
    if (!reservaAnalista?.analista) {
      return NextResponse.json(
        {
          code: "NO_ANALYST_AVAILABLE",
          error:
            "Nenhum analista de sindicância ativo com vínculo no SCI2 está configurado. Configure ao menos um analista em Configurações de Sindicância antes de abrir novas sindicâncias.",
        },
        { status: 422 }
      );
    }

    const analistaDistribuido = reservaAnalista.analista;

    const sci2RequestPayload = {
      cliId,
      itpId,
      vetId,
      inqPlate: placaCheck.normalized,
      iqmId,
      estId,
      locNu,
      inqDateFacts,
      inqName,
      inqBrand,
      inqModel,
      inqDescription,
      usuIdAnalyst: analistaDistribuido.sindicanteIdSci2,
      solicitante: {
        nome: solicitanteNome,
        email: solicitanteEmailCheck.value,
      },
      referenciaExterna,
    };

    let sci2Response;
    try {
      sci2Response = await fetch(`${baseUrl}/sindicancias`, {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(sci2RequestPayload),
        cache: "no-store",
        signal: AbortSignal.timeout(SCI2_POST_TIMEOUT_MS),
      });
    } catch (fetchErr) {
      await reverterReservaAnalista(
        analistaDistribuido.uid,
        reservaAnalista.previousState
      );
      throw fetchErr;
    }

    const sci2RawBody = await sci2Response
      .json()
      .catch(async () => await sci2Response.text().catch(() => null));

    if (!sci2Response.ok) {
      await reverterReservaAnalista(
        analistaDistribuido.uid,
        reservaAnalista.previousState
      );

      const upstreamError = extractSci2ErrorMessage(
        sci2RawBody,
        sci2Response.status
      );
      console.error(
        "[SINDICANCIA_NOVA_SCI2_POST_ERR]",
        JSON.stringify({
          status: sci2Response.status,
          cliId,
          placa: placaCheck.normalized,
          usuIdAnalyst: analistaDistribuido.sindicanteIdSci2,
          message: upstreamError,
        })
      );

      return NextResponse.json(
        {
          code: "SCI2_UPSTREAM_ERROR",
          error: upstreamError,
        },
        {
          status:
            sci2Response.status >= 400 && sci2Response.status < 500 ? 422 : 502,
        }
      );
    }

    const parsedSci2 = parseSci2CreationResponse(sci2RawBody);
    const uid = auth.access.uid;

    // Só lê usuário no Firestore após confirmação de criação no SCI2 (economia de leituras)
    let criadorNome = "Usuário";
    let criadorEmail = "";

    try {
      const userSnap = await adminDb.collection("usuarios").doc(uid).get();

      if (userSnap.exists) {
        const u = userSnap.data() || {};
        criadorNome =
          toTrimmedString(u.nome) || toTrimmedString(u.email) || "Usuário";
        criadorEmail = toTrimmedString(u.email);
      }
    } catch (lookupErr) {
      console.error(
        "[SINDICANCIA_NOVA_LOOKUP_WARN]",
        lookupErr?.code || lookupErr?.message
      );
    }

    const agora = Timestamp.now();
    const docPayload = stripUndefinedDeep({
      ...parsedSci2.sanitizedRaw,
      inqId: parsedSci2.inqId,
      inqReportNumber: parsedSci2.inqReportNumber,
      inqReportDescription: parsedSci2.inqReportDescription,
      numeroSindicancia: parsedSci2.inqReportNumber,
      sci2Retorno: parsedSci2.sanitizedRaw,
      dataSindicancia: agora,
      criadoEm: agora,
      atualizadoEm: agora,
      criadorSindicancia: criadorNome,
      criadoPorUid: uid,
      descricaoSindicancia: inqDescription,
      nomeCliente: clienteNome || matchedClienteNome || "",
      clienteId: cliId,
      ...(matchedClienteDocId ? { clienteDocId: matchedClienteDocId } : {}),
      nomeAnalista: analistaDistribuido.nome,
      analistaUid: analistaDistribuido.uid,
      usuIdAnalyst: analistaDistribuido.sindicanteIdSci2,
      nomeTipoSindicancia: tipoEventoLabel,
      itpId,
      nomeTipoVeiculo: tipoVeiculoLabel,
      vetId,
      nomeModalidade: modalidadeLabel,
      iqmId,
      placa: placaCheck.normalized,
      cidade: cidadeLabel,
      estado: estadoUf || estadoLabel,
      estadoNome: estadoLabel,
      estId,
      locNu,
      dataFatos: Timestamp.fromDate(dataFatosDate),
      inqDateFacts,
      associado: inqName,
      marcaVeiculo: inqBrand,
      modeloVeiculo: inqModel,
      solicitante: {
        nome: solicitanteNome,
        email: solicitanteEmailCheck.value,
      },
      referenciaExterna,
      origem: "AESIR",
      status: "pendente",
      statusParecer: "",
      statusCampo: "",
      historico: [
        {
          alteradoPor: criadorNome,
          data: agora,
          status: "Pendente",
          observacao:
            parsedSci2.inqReportNumber !== null
              ? `Sindicância aberta via AESIR, criada no SCi2 (#${parsedSci2.inqReportNumber}) e distribuída para ${analistaDistribuido.nome}.`
              : `Sindicância aberta via AESIR, criada no SCi2 e distribuída para ${analistaDistribuido.nome}.`,
        },
      ],
    });

    let createdDocId = null;
    try {
      const docRef = await adminDb
        .collection(SINDICANCIAS_COLLECTION)
        .add(docPayload);
      createdDocId = docRef.id;
    } catch (firestoreErr) {
      console.error(
        "[SINDICANCIA_NOVA_FIRESTORE_ERR]",
        JSON.stringify({
          code: firestoreErr?.code || "desconhecido",
          message: firestoreErr?.message || "",
          inqId: parsedSci2.inqId,
          inqReportNumber: parsedSci2.inqReportNumber,
          referenciaExterna,
        })
      );

      return NextResponse.json(
        {
          code: "PARTIAL_SAVE",
          sci2Criada: true,
          error:
            "A sindicância foi criada no SCI2, mas ocorreu uma falha ao gravar localmente. Evite reenviar para não duplicar no SCI2 e importe-a pela tela de Integração.",
          sci2: {
            inqId: parsedSci2.inqId,
            inqReportNumber: parsedSci2.inqReportNumber,
            inqReportDescription: parsedSci2.inqReportDescription,
          },
          referenciaExterna,
        },
        { status: 502 }
      );
    }

    await auditLog("sindicancia_criada", {
      ip,
      criadoPorUid: uid,
      sindicanciaId: createdDocId,
      numeroSindicancia: parsedSci2.inqReportNumber,
      inqId: parsedSci2.inqId,
      cliId,
      placa: placaCheck.normalized,
      referenciaExterna,
      analistaUid: analistaDistribuido.uid,
      nomeAnalista: analistaDistribuido.nome,
      usuIdAnalyst: analistaDistribuido.sindicanteIdSci2,
    });

    const criadoEmIso = agora.toDate().toISOString();

    await notificarPowerAutomateSindicancia({
      id: createdDocId,
      inqId: parsedSci2.inqId,
      numeroSindicancia: parsedSci2.inqReportNumber,
      inqReportDescription: parsedSci2.inqReportDescription,
      referenciaExterna,
      clienteId: cliId,
      clienteDocId: matchedClienteDocId || "",
      clienteNome: clienteNome || matchedClienteNome || "",
      clienteCor: matchedClienteCor,
      tipoEventoId: itpId,
      tipoEventoNome: tipoEventoLabel,
      tipoVeiculoId: vetId,
      tipoVeiculoNome: tipoVeiculoLabel,
      modalidadeId: iqmId,
      modalidadeNome: modalidadeLabel,
      placa: placaCheck.normalized,
      marcaVeiculo: inqBrand,
      modeloVeiculo: inqModel,
      associado: inqName,
      dataFatos: inqDateFacts,
      estadoId: estId,
      estadoUf: estadoUf || "",
      estadoNome: estadoLabel,
      cidadeId: locNu,
      cidadeNome: cidadeLabel,
      descricaoSindicancia: inqDescription,
      analistaUid: analistaDistribuido.uid,
      analistaNome: analistaDistribuido.nome,
      analistaSci2Id: analistaDistribuido.sindicanteIdSci2,
      solicitanteNome,
      solicitanteEmail: solicitanteEmailCheck.value,
      criadoPorUid: uid,
      criadoPorNome: criadorNome,
      criadoPorEmail: criadorEmail,
      criadoEm: criadoEmIso,
    });

    return NextResponse.json(
      {
        success: true,
        id: createdDocId,
        numeroSindicancia: parsedSci2.inqReportNumber,
        inqId: parsedSci2.inqId,
        inqReportNumber: parsedSci2.inqReportNumber,
        inqReportDescription: parsedSci2.inqReportDescription,
        referenciaExterna,
        placa: placaCheck.normalized,
        clienteNome: clienteNome || matchedClienteNome || "",
        nomeAnalista: analistaDistribuido.nome,
        usuIdAnalyst: analistaDistribuido.sindicanteIdSci2,
        solicitante: {
          nome: solicitanteNome,
          email: solicitanteEmailCheck.value,
        },
        criadoEm: criadoEmIso,
      },
      { status: 201 }
    );
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("[SINDICANCIA_NOVA_POST]", error?.code || error?.message);

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao criar a sindicância no SCI2."
          : "Não foi possível abrir a sindicância no momento.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
