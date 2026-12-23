import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { BRASIL_UF_SET } from "@/constants/brasil-ufs";
import {
  DEFAULT_PRAZO_DIAS,
  SINDICANCIA_SEQUENCIA_FIXA,
  STATUS_CANCELADO,
  STATUS_SUSPENSO,
  brtDayEndDate,
  computeSuspensionBreakdown,
  getAllowedTransitions,
  isCampoStatus,
  isCanceladoStatus,
  isFinalizadoStatus,
  isSuspensoStatus,
  isTerminalStatus,
  normalizeStatusKey,
  toBrtDayNumber,
  toIsoOrNull,
  toMillis,
} from "@/lib/sindicancia-tratar";
import {
  AGENTES_COLLECTION,
  CLIENTES_COLLECTION,
  SINDICANCIAS_COLLECTION,
  buildClientesIndex,
  formatSindicanciaResponse,
  resolveMatchedCliente,
  resolveSingleClienteForSindicancia,
  toSafeString,
} from "@/lib/sindicancia-tratar-server";

const CONFIG_COLLECTION = "config_sindicancias";
const CONFIG_DOC_ID = "opcoes";
const DEFAULT_INITIAL_LIMIT = 40;
const DEFAULT_MORE_LIMIT = 20;
const MAX_QUERY_LIMIT = 500;
const MAX_FIELD_LEN = 120;
const SCI2_TIMEOUT_MS = 20_000;

function getSci2Config() {
  const baseUrl = (
    process.env.SCI2_BASE_URL_APISCI2 ||
    process.env.SCI2_BASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const apiKey = process.env.ALEXANDRE_KEY?.trim();
  return { baseUrl, apiKey };
}

function toPositiveInt(value) {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  return null;
}

function extractRawArray(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function normalizePareceresList(rawList) {
  const seen = new Set();
  const list = [];

  for (const item of rawList) {
    const value = toPositiveInt(item?.value ?? item?.id ?? item?.ismId);
    const label = toSafeString(item?.label ?? item?.nome ?? item?.name ?? "");
    if (value === null || !label || seen.has(value)) continue;
    seen.add(value);
    list.push({ value, label });
  }

  return list.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

async function resolveUsuIdAnalystForSindicancia(existingData, currentUserData) {
  const direct = toPositiveInt(existingData?.usuIdAnalyst);
  if (direct !== null) return direct;

  const analistaUid = toSafeString(existingData?.analistaUid);
  if (analistaUid) {
    const snap = await adminDb.collection("usuarios").doc(analistaUid).get();
    if (snap.exists) {
      const id = toPositiveInt(snap.data()?.sindicanteIdSci2);
      if (id !== null) return id;
    }
  }

  const nomeAnalista = toSafeString(existingData?.nomeAnalista);
  if (nomeAnalista) {
    const targetNorm = nomeAnalista.toLocaleLowerCase("pt-BR");
    const sindicantesSnap = await adminDb
      .collection("usuarios")
      .where("sindicante", "==", true)
      .select("nome", "sindicanteIdSci2")
      .get();

    let matchedId = null;
    sindicantesSnap.forEach((doc) => {
      if (matchedId !== null) return;
      const d = doc.data() || {};
      if (toSafeString(d.nome).toLocaleLowerCase("pt-BR") === targetNorm) {
        matchedId = toPositiveInt(d.sindicanteIdSci2);
      }
    });
    if (matchedId !== null) return matchedId;
  }

  return toPositiveInt(currentUserData?.sindicanteIdSci2);
}

const ALL_VALID_STATUS_KEYS = new Set(
  [...SINDICANCIA_SEQUENCIA_FIXA, STATUS_SUSPENSO, STATUS_CANCELADO].map((s) =>
    normalizeStatusKey(s)
  )
);

function sanitizeStringArray(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const list = [];
  for (const val of raw) {
    if (typeof val !== "string") continue;
    const trimmed = val.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(trimmed);
  }
  return list.sort((a, b) => a.localeCompare(b, "pt-BR"));
}

// GET /api/inteligencia/sindicancia/tratar
// - padrão: lista sindicâncias com prazo resolvido e fluxo fixo
// - ?scope=agentes: busca sob demanda apenas os agentes ativos quando status 'CAMPO' for selecionado
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: "inteligencia-sindicancia-tratar",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope")?.trim();

    if (scope === "pareceres") {
      const { baseUrl, apiKey } = getSci2Config();
      if (!baseUrl || !apiKey) {
        return NextResponse.json(
          {
            code: "SERVER_ERROR",
            error:
              "Integração com a API SCI2 não está configurada no servidor.",
          },
          { status: 503 }
        );
      }

      const response = await fetch(`${baseUrl}/sindicancias/pareceres`, {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(SCI2_TIMEOUT_MS),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return NextResponse.json(
          {
            code: "UPSTREAM_ERROR",
            error:
              data?.message ||
              data?.error ||
              "A API SCI2 retornou um erro ao listar os pareceres.",
          },
          { status: 502 }
        );
      }

      const pareceres = normalizePareceresList(extractRawArray(data));
      return NextResponse.json({ pareceres });
    }

    if (scope === "agentes") {
      const agentesSnap = await adminDb
        .collection(AGENTES_COLLECTION)
        .select("nome", "nomeGrupo", "telefone", "cidade", "uf", "ativo")
        .get();

      const agentes = [];
      agentesSnap.forEach((doc) => {
        const d = doc.data() || {};
        if (d.ativo === false) return;
        const nome = toSafeString(d.nome);
        if (!nome) return;
        agentes.push({
          id: doc.id,
          nome,
          nomeGrupo: toSafeString(d.nomeGrupo),
          telefone: d.telefone ?? null,
          cidade: toSafeString(d.cidade),
          uf: toSafeString(d.uf).toUpperCase(),
        });
      });

      agentes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ agentes });
    }

    if (scope === "opcoes") {
      if (!hasPermission(auth.access, "editar_dados_sind", { strict: true })) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "Você não possui permissão para carregar opções de edição de dados.",
          },
          { status: 403 }
        );
      }

      const [configSnap, usuariosSnap] = await Promise.all([
        adminDb.collection(CONFIG_COLLECTION).doc(CONFIG_DOC_ID).get(),
        adminDb
          .collection("usuarios")
          .select("nome", "clienteId", "role", "ativo")
          .get(),
      ]);

      const cfgData = configSnap.exists ? configSnap.data() || {} : {};
      const tiposServico = sanitizeStringArray(cfgData.tipoEvento);
      const tiposVeiculo = sanitizeStringArray(cfgData.tipoVeiculo);

      const analistaSeen = new Set();
      const analistas = [];
      usuariosSnap.forEach((doc) => {
        const d = doc.data() || {};
        if (d.ativo === false) return;
        if (d.clienteId || d.role === "cliente") return;
        const nome = toSafeString(d.nome);
        if (!nome) return;
        const key = nome.toLocaleLowerCase("pt-BR");
        if (analistaSeen.has(key)) return;
        analistaSeen.add(key);
        analistas.push(nome);
      });
      analistas.sort((a, b) => a.localeCompare(b, "pt-BR"));

      return NextResponse.json({
        tiposServico,
        tiposVeiculo,
        analistas,
      });
    }

    const cursorId = toSafeString(searchParams.get("cursorId"));
    const limitParam = Number.parseInt(searchParams.get("limit") || "", 10);
    const defaultLimit = cursorId ? DEFAULT_MORE_LIMIT : DEFAULT_INITIAL_LIMIT;
    const queryLimit =
      Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(limitParam, MAX_QUERY_LIMIT)
        : defaultLimit;

    let sindicanciasQuery = adminDb
      .collection(SINDICANCIAS_COLLECTION)
      .orderBy("dataSindicancia", "desc");

    if (cursorId) {
      const cursorSnap = await adminDb
        .collection(SINDICANCIAS_COLLECTION)
        .doc(cursorId)
        .get();

      if (!cursorSnap.exists) {
        return NextResponse.json(
          {
            code: "INVALID_CURSOR",
            error: "Referência de paginação não encontrada.",
          },
          { status: 400 }
        );
      }

      sindicanciasQuery = sindicanciasQuery.startAfter(cursorSnap);
    }

    const sindicanciasSnap = await sindicanciasQuery.limit(queryLimit + 1).get();
    const rawDocs = sindicanciasSnap.docs;
    const hasMore = rawDocs.length > queryLimit;
    const pageDocs = hasMore ? rawDocs.slice(0, queryLimit) : rawDocs;
    const nextCursorId =
      pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;

    if (pageDocs.length === 0) {
      return NextResponse.json({
        sindicancias: [],
        hasMore: false,
        nextCursorId: null,
        sequenciaFixa: SINDICANCIA_SEQUENCIA_FIXA,
        serverNowMs: Date.now(),
        minhasPermissoes: auth.access?.acoes || {},
      });
    }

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

    const clienteIndexes = buildClientesIndex(clientesSnap);
    const nowMs = Date.now();

    const sindicancias = pageDocs.map((doc) => {
      const data = doc.data() || {};
      const matchedCliente = resolveMatchedCliente(data, clienteIndexes);
      return formatSindicanciaResponse(doc.id, data, matchedCliente, nowMs);
    });

    return NextResponse.json({
      sindicancias,
      hasMore,
      nextCursorId,
      sequenciaFixa: SINDICANCIA_SEQUENCIA_FIXA,
      serverNowMs: nowMs,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[SINDICANCIA_TRATAR_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar as tratativas de sindicâncias.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/sindicancia/tratar -> Atualiza o andamento seguindo o fluxo fixo, registra histórico e calcula suspensão/prazo
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "inteligencia-sindicancia-tratar",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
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

    const action = toSafeString(body.action);
    const id = toSafeString(body.id);
    const expectedUpdatedAt = toSafeString(body.expectedUpdatedAt);

    if (!id) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificador da sindicância é obrigatório.",
        },
        { status: 400 }
      );
    }

    const uid = auth.access.uid;
    const docRef = adminDb.collection(SINDICANCIAS_COLLECTION).doc(id);
    const userRef = adminDb.collection("usuarios").doc(uid);

    let cachedMatchedCliente;
    const getMatchedCliente = async (data, { allowFullFallback }) => {
      if (cachedMatchedCliente !== undefined && !allowFullFallback) {
        return cachedMatchedCliente;
      }
      const resolved = await resolveSingleClienteForSindicancia(data, {
        allowFullFallback,
      });
      cachedMatchedCliente = resolved;
      return resolved;
    };

    // Edição de Serviço/Tipo, Analista, Local/Placa e Agente (exige permissão estrita 'editar_dados_sind')
    if (action === "edit_dados") {
      if (!hasPermission(auth.access, "editar_dados_sind", { strict: true })) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "Você não possui permissão (editar_dados_sind) para editar os dados da sindicância.",
          },
          { status: 403 }
        );
      }

      const nextTipoSindicancia = toSafeString(body.nomeTipoSindicancia).slice(
        0,
        MAX_FIELD_LEN
      );
      const nextTipoVeiculo = toSafeString(body.nomeTipoVeiculo).slice(
        0,
        MAX_FIELD_LEN
      );
      const nextAnalista = toSafeString(body.nomeAnalista).slice(
        0,
        MAX_FIELD_LEN
      );
      const nextCidade = toSafeString(body.cidade).slice(0, MAX_FIELD_LEN);
      const nextEstado = toSafeString(body.estado).toUpperCase();
      const nextPlaca = toSafeString(body.placa)
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, "")
        .slice(0, 12);
      const nextAgenteId = toSafeString(body.agenteId);

      if (nextEstado && !BRASIL_UF_SET.has(nextEstado)) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Informe uma UF brasileira válida (ex.: SP, RJ, MG).",
          },
          { status: 400 }
        );
      }

      const txResult = await adminDb.runTransaction(async (tx) => {
        const reads = [tx.get(docRef), tx.get(userRef)];
        if (nextAgenteId) {
          reads.push(
            tx.get(adminDb.collection(AGENTES_COLLECTION).doc(nextAgenteId))
          );
        }
        const [docSnap, userSnap, agenteSnap] = await Promise.all(reads);

        if (!docSnap.exists) {
          return {
            ok: false,
            status: 404,
            payload: { code: "NOT_FOUND", error: "Sindicância não encontrada." },
          };
        }

        const existingData = docSnap.data() || {};
        const currentUpdatedIso = toIsoOrNull(existingData.atualizadoEm);

        if (
          expectedUpdatedAt &&
          currentUpdatedIso &&
          expectedUpdatedAt !== currentUpdatedIso
        ) {
          const matchedCliente = await getMatchedCliente(existingData, {
            allowFullFallback: false,
          });
          return {
            ok: false,
            status: 409,
            payload: {
              code: "CONFLICT",
              error:
                "Esta sindicância acabou de ser atualizada por outro usuário. Os dados foram sincronizados.",
              sindicancia: formatSindicanciaResponse(
                id,
                existingData,
                matchedCliente,
                Date.now()
              ),
            },
          };
        }

        let resolvedAgenteId = null;
        let resolvedAgenteNome = null;

        if (nextAgenteId) {
          if (!agenteSnap || !agenteSnap.exists) {
            return {
              ok: false,
              status: 404,
              payload: {
                code: "NOT_FOUND",
                error: "O agente selecionado não foi encontrado.",
              },
            };
          }
          const agenteData = agenteSnap.data() || {};
          if (agenteData.ativo === false) {
            return {
              ok: false,
              status: 400,
              payload: {
                code: "AGENTE_DISABLED",
                error: "O agente selecionado está desabilitado.",
              },
            };
          }
          const agNome = toSafeString(agenteData.nome);
          if (!agNome) {
            return {
              ok: false,
              status: 400,
              payload: {
                code: "INVALID_AGENTE",
                error: "O agente selecionado não possui nome cadastrado.",
              },
            };
          }
          resolvedAgenteId = agenteSnap.id;
          resolvedAgenteNome = agNome;
        }

        const changedLabels = [];
        if (nextTipoSindicancia !== toSafeString(existingData.nomeTipoSindicancia)) {
          changedLabels.push("Serviço/Tipo");
        }
        if (nextTipoVeiculo !== toSafeString(existingData.nomeTipoVeiculo)) {
          changedLabels.push("Tipo de Veículo");
        }
        if (nextAnalista !== toSafeString(existingData.nomeAnalista)) {
          changedLabels.push("Analista");
        }
        if (
          nextCidade !== toSafeString(existingData.cidade) ||
          nextEstado !== toSafeString(existingData.estado).toUpperCase()
        ) {
          changedLabels.push("Local");
        }
        if (nextPlaca !== toSafeString(existingData.placa).toUpperCase()) {
          changedLabels.push("Placa");
        }
        const prevAgenteId = toSafeString(existingData.agenteId) || null;
        const prevAgenteNome = toSafeString(existingData.agenteNome) || null;
        if (
          resolvedAgenteId !== prevAgenteId ||
          resolvedAgenteNome !== prevAgenteNome
        ) {
          changedLabels.push("Agente");
        }

        const matchedCliente = await getMatchedCliente(existingData, {
          allowFullFallback: false,
        });

        if (changedLabels.length === 0) {
          return {
            ok: true,
            unchanged: true,
            changedLabels: [],
            existingData,
            sindicancia: formatSindicanciaResponse(
              id,
              existingData,
              matchedCliente,
              Date.now()
            ),
          };
        }

        const agora = Timestamp.now();
        const agoraMs = agora.toDate().getTime();
        const userData = userSnap.exists ? userSnap.data() || {} : {};
        const alteredByName =
          toSafeString(userData.nome) ||
          toSafeString(userData.email) ||
          "Analista";
        const currentStatus = toSafeString(existingData.status) || "pendente";
        const existingHistorico = Array.isArray(existingData.historico)
          ? existingData.historico
          : [];

        const historyEntry = {
          alteradoPor: alteredByName,
          data: agora,
          status: currentStatus,
          tipoAlteracao: "edicao_dados",
          ...(resolvedAgenteId && resolvedAgenteNome
            ? {
                agenteId: resolvedAgenteId,
                agenteNome: resolvedAgenteNome,
              }
            : {}),
          observacao: `Dados editados (${changedLabels.join(", ")}).`,
        };

        const updatePayload = {
          nomeTipoSindicancia: nextTipoSindicancia,
          nomeTipoVeiculo: nextTipoVeiculo,
          nomeAnalista: nextAnalista,
          cidade: nextCidade,
          estado: nextEstado,
          placa: nextPlaca,
          agenteId: resolvedAgenteId,
          agenteNome: resolvedAgenteNome,
          atualizadoEm: agora,
          historico: [...existingHistorico, historyEntry],
        };

        tx.update(docRef, updatePayload);

        return {
          ok: true,
          unchanged: false,
          changedLabels,
          existingData,
          updatePayload,
          sindicancia: formatSindicanciaResponse(
            id,
            { ...existingData, ...updatePayload },
            matchedCliente,
            agoraMs
          ),
        };
      });

      if (!txResult.ok) {
        return NextResponse.json(txResult.payload, { status: txResult.status });
      }

      if (!txResult.unchanged) {
        await auditLog("sindicancia_dados_editados", {
          ip,
          editadoPorUid: uid,
          sindicanciaId: id,
          numeroSindicancia: txResult.existingData.numeroSindicancia ?? null,
          camposAlterados: txResult.changedLabels,
        });
      }

      return NextResponse.json({
        success: true,
        unchanged: txResult.unchanged,
        sindicancia: txResult.sindicancia,
      });
    }

    const requestedStatus = toSafeString(body.novoStatus);
    const agenteId = toSafeString(body.agenteId);
    const observacao = toSafeString(body.observacao);
    const expectedStatus = toSafeString(body.expectedStatus);
    const ismId = toPositiveInt(body.ismId);
    const parecerLabel = toSafeString(body.parecerLabel).slice(0, MAX_FIELD_LEN);

    if (!requestedStatus) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Novo status da sindicância é obrigatório.",
        },
        { status: 400 }
      );
    }

    const isFinalizing = isFinalizadoStatus(requestedStatus);
    if (isFinalizing && ismId === null) {
      return NextResponse.json(
        {
          code: "MISSING_PARECER",
          error: "Selecione um parecer válido para finalizar a sindicância.",
        },
        { status: 400 }
      );
    }

    // Permissão estrita 'alterar_status_sind': mesmo administradores precisam tê-la atribuída
    const canAlterarStatusLivre = hasPermission(
      auth.access,
      "alterar_status_sind",
      { strict: true }
    );

    let resolvedUsuIdAnalyst = null;
    let sci2Synced = false;

    // Antes da transação do Firestore, sincroniza o parecer no SCI2 (PATCH /sindicancias/{inqId})
    if (isFinalizing) {
      const [preDocSnap, preUserSnap] = await Promise.all([
        docRef.get(),
        userRef.get(),
      ]);

      if (!preDocSnap.exists) {
        return NextResponse.json(
          { code: "NOT_FOUND", error: "Sindicância não encontrada." },
          { status: 404 }
        );
      }

      const preData = preDocSnap.data() || {};
      const preCurrentStatus = toSafeString(preData.status) || "pendente";
      const preUpdatedIso = toIsoOrNull(preData.atualizadoEm);

      const preStatusConflict =
        Boolean(expectedStatus) &&
        normalizeStatusKey(expectedStatus) !==
          normalizeStatusKey(preCurrentStatus);
      const preUpdatedConflict =
        Boolean(expectedUpdatedAt) &&
        Boolean(preUpdatedIso) &&
        expectedUpdatedAt !== preUpdatedIso;

      if (preStatusConflict || preUpdatedConflict) {
        const matchedCliente = await getMatchedCliente(preData, {
          allowFullFallback: false,
        });
        return NextResponse.json(
          {
            code: "CONFLICT",
            error: `Esta sindicância acabou de ser atualizada por outro usuário (${preCurrentStatus.toUpperCase()}). Os dados foram sincronizados.`,
            sindicancia: formatSindicanciaResponse(
              id,
              preData,
              matchedCliente,
              Date.now()
            ),
          },
          { status: 409 }
        );
      }

      const inqIdRaw =
        preData.inqId !== undefined && preData.inqId !== null
          ? String(preData.inqId).trim()
          : preData.sci2Retorno?.inqId !== undefined &&
            preData.sci2Retorno?.inqId !== null
          ? String(preData.sci2Retorno.inqId).trim()
          : "";

      if (inqIdRaw) {
        const { baseUrl, apiKey } = getSci2Config();
        if (!baseUrl || !apiKey) {
          return NextResponse.json(
            {
              code: "SERVER_ERROR",
              error:
                "Integração com a API SCI2 não está configurada no servidor.",
            },
            { status: 503 }
          );
        }

        resolvedUsuIdAnalyst = await resolveUsuIdAnalystForSindicancia(
          preData,
          preUserSnap.exists ? preUserSnap.data() || {} : {}
        );

        if (resolvedUsuIdAnalyst === null) {
          return NextResponse.json(
            {
              code: "MISSING_SCI2_ANALYST",
              error:
                "Não foi possível identificar o vínculo SCI2 do analista (usuIdAnalyst) para finalizar no SCI2. Verifique o vínculo do analista em Configurações de Sindicância.",
            },
            { status: 422 }
          );
        }

        const sci2PatchRes = await fetch(
          `${baseUrl}/sindicancias/${encodeURIComponent(inqIdRaw)}`,
          {
            method: "PATCH",
            headers: {
              "x-api-key": apiKey,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({
              usuIdAnalyst: resolvedUsuIdAnalyst,
              ismId,
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(SCI2_TIMEOUT_MS),
          }
        );

        const sci2PatchBody = await sci2PatchRes.json().catch(() => null);
        if (!sci2PatchRes.ok) {
          const upstreamMsg =
            sci2PatchBody?.message ||
            sci2PatchBody?.error ||
            `A API SCI2 retornou erro (HTTP ${sci2PatchRes.status}) ao finalizar a sindicância.`;
          console.error(
            "[SINDICANCIA_TRATAR_SCI2_PATCH_ERR]",
            JSON.stringify({
              status: sci2PatchRes.status,
              inqId: inqIdRaw,
              usuIdAnalyst: resolvedUsuIdAnalyst,
              ismId,
              message: upstreamMsg,
            })
          );
          return NextResponse.json(
            {
              code: "SCI2_UPSTREAM_ERROR",
              error: upstreamMsg,
            },
            {
              status:
                sci2PatchRes.status >= 400 && sci2PatchRes.status < 500
                  ? 422
                  : 502,
            }
          );
        }

        sci2Synced = true;
      }
    }

    const txResult = await adminDb.runTransaction(async (tx) => {
      const [docSnap, userSnap] = await Promise.all([
        tx.get(docRef),
        tx.get(userRef),
      ]);

      if (!docSnap.exists) {
        return {
          ok: false,
          status: 404,
          payload: { code: "NOT_FOUND", error: "Sindicância não encontrada." },
        };
      }

      const existingData = docSnap.data() || {};
      const existingHistorico = Array.isArray(existingData.historico)
        ? existingData.historico
        : [];

      const currentStatus = toSafeString(existingData.status) || "pendente";
      const currentUpdatedIso = toIsoOrNull(existingData.atualizadoEm);

      const statusConflict =
        Boolean(expectedStatus) &&
        normalizeStatusKey(expectedStatus) !== normalizeStatusKey(currentStatus);
      const updatedAtConflict =
        Boolean(expectedUpdatedAt) &&
        Boolean(currentUpdatedIso) &&
        expectedUpdatedAt !== currentUpdatedIso;

      if (statusConflict || updatedAtConflict) {
        const matchedCliente = await getMatchedCliente(existingData, {
          allowFullFallback: false,
        });
        return {
          ok: false,
          status: 409,
          payload: {
            code: "CONFLICT",
            error: `Esta sindicância acabou de ser atualizada por outro usuário (${currentStatus.toUpperCase()}). Os dados foram sincronizados.`,
            sindicancia: formatSindicanciaResponse(
              id,
              existingData,
              matchedCliente,
              Date.now()
            ),
          },
        };
      }

      const agora = Timestamp.now();
      const agoraMs = agora.toDate().getTime();

      const currentSuspension = computeSuspensionBreakdown({
        historico: existingHistorico,
        diasSuspensosStored: existingData.diasSuspensos,
        tempoSuspensoMsStored: existingData.tempoSuspensoMs,
        suspensoEm: existingData.suspensoEm,
        currentStatus,
        referenceMs: agoraMs,
      });

      const statusAntesSuspensao =
        toSafeString(existingData.statusAntesSuspensao) ||
        currentSuspension.lastNonSuspensoStatus ||
        null;

      const allowedNormal = getAllowedTransitions({
        currentStatus,
        statusAntesSuspensao,
        allowAnyOrder: false,
      });

      const allowedEffective = canAlterarStatusLivre
        ? getAllowedTransitions({
            currentStatus,
            statusAntesSuspensao,
            allowAnyOrder: true,
          })
        : allowedNormal;

      const requestedKey = normalizeStatusKey(requestedStatus);
      if (requestedKey === normalizeStatusKey(currentStatus)) {
        return {
          ok: false,
          status: 400,
          payload: {
            code: "SAME_STATUS",
            error: "A sindicância já se encontra neste status.",
          },
        };
      }

      if (allowedEffective.isTerminal) {
        return {
          ok: false,
          status: ALL_VALID_STATUS_KEYS.has(requestedKey) ? 403 : 400,
          payload: {
            code: ALL_VALID_STATUS_KEYS.has(requestedKey)
              ? "FORBIDDEN"
              : "ALREADY_TERMINATED",
            error: allowedEffective.isCancelado
              ? "Esta sindicância foi cancelada. É necessária a permissão alterar_status_sind para reabri-la."
              : "Esta sindicância foi finalizada. É necessária a permissão alterar_status_sind para reabri-la.",
          },
        };
      }

      const matchedTransition = allowedEffective.allowedStatuses.find(
        (opt) => normalizeStatusKey(opt.status) === requestedKey
      );

      if (!matchedTransition) {
        const requiresFreePermission =
          !canAlterarStatusLivre && ALL_VALID_STATUS_KEYS.has(requestedKey);
        return {
          ok: false,
          status: requiresFreePermission ? 403 : 400,
          payload: {
            code: requiresFreePermission ? "FORBIDDEN" : "INVALID_TRANSITION",
            error: requiresFreePermission
              ? "Você precisa da permissão alterar_status_sind para alterar o status fora da ordem padrão."
              : "Transição de status inválida para a etapa atual da sindicância.",
          },
        };
      }

      const isOutOfOrder = !allowedNormal.allowedStatuses.some(
        (opt) => normalizeStatusKey(opt.status) === requestedKey
      );

      const targetStatus = matchedTransition.status;
      const userData = userSnap.exists ? userSnap.data() || {} : {};
      const alteredByName =
        toSafeString(userData.nome) ||
        toSafeString(userData.email) ||
        "Analista";

      let selectedAgente = null;
      if (isCampoStatus(targetStatus)) {
        if (!agenteId) {
          return {
            ok: false,
            status: 400,
            payload: {
              code: "AGENTE_REQUIRED",
              error:
                "Selecione um agente de campo para atualizar o status para CAMPO.",
            },
          };
        }

        const agenteSnap = await tx.get(
          adminDb.collection(AGENTES_COLLECTION).doc(agenteId)
        );

        if (!agenteSnap.exists) {
          return {
            ok: false,
            status: 404,
            payload: {
              code: "NOT_FOUND",
              error: "O agente selecionado não foi encontrado.",
            },
          };
        }

        const agenteData = agenteSnap.data() || {};
        if (agenteData.ativo === false) {
          return {
            ok: false,
            status: 400,
            payload: {
              code: "AGENTE_DISABLED",
              error: "O agente selecionado está desabilitado.",
            },
          };
        }

        const agenteNome = toSafeString(agenteData.nome);
        if (!agenteNome) {
          return {
            ok: false,
            status: 400,
            payload: {
              code: "INVALID_AGENTE",
              error: "O agente selecionado não possui nome cadastrado.",
            },
          };
        }

        selectedAgente = { id: agenteSnap.id, nome: agenteNome };
      }

      const matchedCliente = await getMatchedCliente(existingData, {
        allowFullFallback: isFinalizadoStatus(targetStatus),
      });

      const updatePayload = {
        status: targetStatus,
        atualizadoEm: agora,
      };

      // Ao reabrir ou migrar de um status terminal usando alterar_status_sind, limpa campos de encerramento anteriores
      if (isFinalizadoStatus(currentStatus) && !isFinalizadoStatus(targetStatus)) {
        updatePayload.entregueNoPrazo = null;
        updatePayload.dataFinalizacao = null;
        updatePayload.prazoDiasAplicado = null;
        updatePayload.dataLimite = null;
      }
      if (isCanceladoStatus(currentStatus) && !isCanceladoStatus(targetStatus)) {
        updatePayload.dataCancelamento = null;
      }

      let nextDiasSuspensos = currentSuspension.completedDays;
      let nextTempoSuspensoMs = currentSuspension.completedMs;

      if (isSuspensoStatus(targetStatus)) {
        updatePayload.status = STATUS_SUSPENSO;
        updatePayload.suspensoEm = agora;
        updatePayload.statusAntesSuspensao = isTerminalStatus(currentStatus)
          ? null
          : currentStatus;
      } else if (isSuspensoStatus(currentStatus)) {
        const startSuspMs = currentSuspension.activeStartMs;
        const daysPaused =
          startSuspMs !== null
            ? Math.max(0, toBrtDayNumber(agoraMs) - toBrtDayNumber(startSuspMs))
            : 0;
        const msPaused =
          startSuspMs !== null ? Math.max(0, agoraMs - startSuspMs) : 0;

        nextDiasSuspensos = currentSuspension.completedDays + daysPaused;
        nextTempoSuspensoMs = currentSuspension.completedMs + msPaused;

        updatePayload.diasSuspensos = nextDiasSuspensos;
        updatePayload.tempoSuspensoMs = nextTempoSuspensoMs;
        updatePayload.suspensoEm = null;
        updatePayload.statusAntesSuspensao = null;
      }

      let entregueNoPrazo = null;
      if (isCanceladoStatus(targetStatus)) {
        updatePayload.status = STATUS_CANCELADO;
        updatePayload.dataCancelamento = agora;
      } else if (isFinalizadoStatus(targetStatus)) {
        const prazoCliente = matchedCliente?.prazo ?? null;
        const prazoDias = Number.isInteger(prazoCliente)
          ? prazoCliente
          : DEFAULT_PRAZO_DIAS;

        const sortedHistMs = existingHistorico
          .map((h) => toMillis(h?.data))
          .filter((m) => m !== null);
        const earliestHistMs =
          sortedHistMs.length > 0 ? Math.min(...sortedHistMs) : null;

        const aberturaMs =
          toMillis(
            existingData.dataSindicancia ??
              existingData.criadoEm ??
              existingData.dataAbertura
          ) ??
          earliestHistMs ??
          agoraMs;

        const openedDay = toBrtDayNumber(aberturaMs);
        const adjustedDueDay = openedDay + prazoDias + nextDiasSuspensos;
        const deliveredDay = toBrtDayNumber(agoraMs);

        entregueNoPrazo = deliveredDay <= adjustedDueDay;

        updatePayload.entregueNoPrazo = entregueNoPrazo;
        updatePayload.dataFinalizacao = agora;
        updatePayload.prazoDiasAplicado = prazoDias;
        updatePayload.diasSuspensos = nextDiasSuspensos;
        updatePayload.dataLimite = Timestamp.fromDate(
          brtDayEndDate(adjustedDueDay)
        );
        if (ismId !== null) {
          updatePayload.ismId = ismId;
        }
        if (parecerLabel) {
          updatePayload.statusParecer = parecerLabel;
        }
        if (resolvedUsuIdAnalyst !== null) {
          updatePayload.usuIdAnalyst = resolvedUsuIdAnalyst;
        }
      }

      const historyEntry = {
        alteradoPor: alteredByName,
        data: agora,
        status: updatePayload.status,
        ...(isOutOfOrder ? { foraDaSequencia: true } : {}),
        ...(selectedAgente
          ? {
              agenteNome: selectedAgente.nome,
              agenteId: selectedAgente.id,
            }
          : {}),
        ...(entregueNoPrazo !== null ? { entregueNoPrazo } : {}),
        ...(isFinalizadoStatus(targetStatus) && ismId !== null
          ? {
              ismId,
              ...(parecerLabel ? { parecerLabel } : {}),
            }
          : {}),
        ...(observacao ? { observacao } : {}),
      };

      if (selectedAgente) {
        updatePayload.agenteId = selectedAgente.id;
        updatePayload.agenteNome = selectedAgente.nome;
      }

      updatePayload.historico = [...existingHistorico, historyEntry];

      tx.update(docRef, updatePayload);

      const updatedRaw = {
        ...existingData,
        ...updatePayload,
      };

      return {
        ok: true,
        existingData,
        updatePayload,
        selectedAgente,
        entregueNoPrazo,
        currentStatus,
        isOutOfOrder,
        sindicancia: formatSindicanciaResponse(
          id,
          updatedRaw,
          matchedCliente,
          agoraMs
        ),
      };
    });

    if (!txResult.ok) {
      return NextResponse.json(txResult.payload, { status: txResult.status });
    }

    await auditLog("sindicancia_status_atualizado", {
      ip,
      atualizadoPorUid: uid,
      sindicanciaId: id,
      numeroSindicancia: txResult.existingData.numeroSindicancia ?? null,
      statusAnterior: txResult.currentStatus,
      statusNovo: txResult.updatePayload.status,
      ...(txResult.isOutOfOrder ? { foraDaSequencia: true } : {}),
      ...(txResult.selectedAgente
        ? {
            agenteId: txResult.selectedAgente.id,
            agenteNome: txResult.selectedAgente.nome,
          }
        : {}),
      ...(txResult.entregueNoPrazo !== null
        ? { entregueNoPrazo: txResult.entregueNoPrazo }
        : {}),
      ...(isFinalizing && ismId !== null
        ? {
            ismId,
            ...(parecerLabel ? { statusParecer: parecerLabel } : {}),
            sci2Synced,
          }
        : {}),
    });

    return NextResponse.json({
      success: true,
      ...(isFinalizing ? { sci2Synced } : {}),
      sindicancia: txResult.sindicancia,
    });
  } catch (error) {
    console.error("[SINDICANCIA_TRATAR_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar o status da sindicância.",
      },
      { status: 500 }
    );
  }
}
