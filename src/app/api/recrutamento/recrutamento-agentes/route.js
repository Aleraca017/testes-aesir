import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, Timestamp, GeoPoint } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { fetchCepBrasilApi } from "@/lib/cep";
import {
  parseCoordinateNumber,
  parseLocalizacaoGeoPoint,
  serializeGeoPoint,
} from "@/lib/geopoint";
import { normalizeUf } from "@/constants/brasil-ufs";
import {
  CATEGORIAS_RECRUTAMENTO,
  CRITICIDADES_RECRUTAMENTO,
  TIPOS_RECRUTAMENTO,
  TODOS_STATUS_RECRUTAMENTO,
  STATUS_RECRUTAMENTO_MAP,
} from "@/constants/recrutamento";
import {
  onlyDigits,
  validateNomeCompleto,
  validateCpf,
  validateCnpj,
  validateTelefoneBr,
} from "@/lib/validators-br";

const COLLECTION_NAME = "recrutamento_agentes";
const AGENTES_CAMPO_COLLECTION = "agentes_campo";

const CATEGORIAS_VALIDAS = new Set(CATEGORIAS_RECRUTAMENTO.map((c) => c.id));
const CRITICIDADES_VALIDAS = new Set(CRITICIDADES_RECRUTAMENTO.map((c) => c.id));
const TIPOS_VALIDOS = new Set(TIPOS_RECRUTAMENTO.map((t) => t.id));
const STATUS_VALIDOS = new Set(TODOS_STATUS_RECRUTAMENTO.map((s) => s.id));

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function sanitizeCategorias(raw) {
  if (!Array.isArray(raw)) return [];
  const valid = raw
    .map((c) => (typeof c === "string" ? c.trim() : ""))
    .filter((c) => CATEGORIAS_VALIDAS.has(c));
  return Array.from(new Set(valid));
}

function serializeHistorico(rawHistorico) {
  if (!Array.isArray(rawHistorico)) return [];
  return rawHistorico
    .map((entry, idx) => ({
      id: typeof entry?.id === "string" && entry.id ? entry.id : `hist-${idx}`,
      tipo: typeof entry?.tipo === "string" ? entry.tipo : "tratativa",
      statusAnterior: entry?.statusAnterior || null,
      statusNovo: entry?.statusNovo || null,
      descricao: typeof entry?.descricao === "string" ? entry.descricao : "",
      autorUid: typeof entry?.autorUid === "string" ? entry.autorUid : "",
      autorNome:
        typeof entry?.autorNome === "string" && entry.autorNome
          ? entry.autorNome
          : "Operador",
      criadoEm: serializeTimestamp(entry?.criadoEm),
    }))
    .sort((a, b) => {
      const tA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const tB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return tB - tA;
    });
}

function formatDemandaResponse(id, data = {}) {
  const statusRaw = typeof data.status === "string" ? data.status : "verificacao";
  const status = STATUS_VALIDOS.has(statusRaw) ? statusRaw : "verificacao";

  return {
    id,
    nome: typeof data.nome === "string" ? data.nome : "",
    razaoSocial: typeof data.razaoSocial === "string" ? data.razaoSocial : "",
    cpf: typeof data.cpf === "number" ? data.cpf : null,
    cnpj: typeof data.cnpj === "number" ? data.cnpj : null,
    telefone: typeof data.telefone === "number" ? data.telefone : 0,
    categorias: sanitizeCategorias(data.categorias),
    cep: typeof data.cep === "string" ? data.cep : "",
    localizacao: serializeGeoPoint(data.localizacao),
    uf: typeof data.uf === "string" ? data.uf : "",
    cidade: typeof data.cidade === "string" ? data.cidade : "",
    criticidade: CRITICIDADES_VALIDAS.has(data.criticidade)
      ? data.criticidade
      : "media",
    tipo: TIPOS_VALIDOS.has(data.tipo) ? data.tipo : "ativo",
    status,
    observacoes: typeof data.observacoes === "string" ? data.observacoes : "",
    historico: serializeHistorico(data.historico),
    efetivadoAgenteId:
      typeof data.efetivadoAgenteId === "string" ? data.efetivadoAgenteId : null,
    efetivadoEm: serializeTimestamp(data.efetivadoEm),
    criadoEm: serializeTimestamp(data.criadoEm),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
  };
}

function validateAndBuildDemanda(body, { defaultStatus = "verificacao" } = {}) {
  const nomeCheck = validateNomeCompleto(body?.nome);
  if (!nomeCheck.ok) {
    return {
      ok: false,
      title: "Nome inválido",
      error: nomeCheck.error,
    };
  }

  const razaoSocial =
    typeof body?.razaoSocial === "string" ? body.razaoSocial.trim() : "";

  const cpfCheck = validateCpf(body?.cpf, { required: false });
  if (!cpfCheck.ok) {
    return {
      ok: false,
      title: "CPF inválido",
      error: cpfCheck.error,
    };
  }

  const cnpjCheck = validateCnpj(body?.cnpj, { required: false });
  if (!cnpjCheck.ok) {
    return {
      ok: false,
      title: "CNPJ inválido",
      error: cnpjCheck.error,
    };
  }

  if (cpfCheck.value === null && cnpjCheck.value === null) {
    return {
      ok: false,
      title: "Documento obrigatório",
      error: "Informe obrigatoriamente um CPF ou um CNPJ válido.",
    };
  }

  const telefoneCheck = validateTelefoneBr(body?.telefone);
  if (!telefoneCheck.ok) {
    return {
      ok: false,
      title: "Telefone inválido",
      error: telefoneCheck.error,
    };
  }

  const categorias = sanitizeCategorias(body?.categorias);
  if (categorias.length === 0) {
    return {
      ok: false,
      title: "Categoria obrigatória",
      error:
        "Selecione pelo menos uma categoria (Guincho, Pronta Resposta ou Sindicância).",
    };
  }

  const cepDigits = onlyDigits(body?.cep);
  if (cepDigits && cepDigits.length !== 8) {
    return {
      ok: false,
      title: "CEP inválido",
      error: "O CEP informado deve conter 8 dígitos numéricos.",
    };
  }

  const geoParsed = parseLocalizacaoGeoPoint(body);
  if (!geoParsed.ok) {
    return {
      ok: false,
      title: "Localização inválida",
      error: geoParsed.error,
    };
  }

  const uf = normalizeUf(body?.uf);
  if (!uf) {
    return {
      ok: false,
      title: "UF obrigatória",
      error: "Selecione uma UF brasileira válida.",
    };
  }

  const cidade = typeof body?.cidade === "string" ? body.cidade.trim() : "";
  if (!cidade) {
    return {
      ok: false,
      title: "Cidade obrigatória",
      error: "Selecione a cidade correspondente à UF informada.",
    };
  }

  const criticidade =
    typeof body?.criticidade === "string" ? body.criticidade.trim() : "";
  if (!CRITICIDADES_VALIDAS.has(criticidade)) {
    return {
      ok: false,
      title: "Criticidade obrigatória",
      error: "Selecione uma criticidade válida (Baixa, Média ou Alta).",
    };
  }

  const tipo = typeof body?.tipo === "string" ? body.tipo.trim() : "";
  if (!TIPOS_VALIDOS.has(tipo)) {
    return {
      ok: false,
      title: "Tipo obrigatório",
      error: "Selecione o tipo de recrutamento (Ativo ou Passivo).",
    };
  }

  const rawStatus =
    typeof body?.status === "string" ? body.status.trim() : defaultStatus;
  if (!STATUS_VALIDOS.has(rawStatus)) {
    return {
      ok: false,
      title: "Status inválido",
      error: "Selecione um status válido do fluxo de recrutamento.",
    };
  }

  const observacoes =
    typeof body?.observacoes === "string" ? body.observacoes.trim() : "";

  return {
    ok: true,
    fields: {
      nome: nomeCheck.value,
      razaoSocial,
      cpf: cpfCheck.value,
      cnpj: cnpjCheck.value,
      telefone: telefoneCheck.value,
      categorias,
      cep: cepDigits,
      localizacao: geoParsed.value,
      uf,
      cidade,
      criticidade,
      tipo,
      status: rawStatus,
      observacoes,
    },
  };
}

async function resolveOperadorNome(uid, session) {
  try {
    const userSnap = await adminDb.collection("usuarios").doc(uid).get();
    if (userSnap.exists) {
      const data = userSnap.data() || {};
      if (typeof data.nome === "string" && data.nome.trim()) {
        return data.nome.trim();
      }
    }
  } catch {
    // Fallback para dados da sessão
  }
  return session?.name || session?.email || "Operador";
}

function buildHistoricoEntry({
  tipo,
  descricao,
  autorUid,
  autorNome,
  statusAnterior = null,
  statusNovo = null,
  criadoEm,
}) {
  return {
    id: randomUUID(),
    tipo,
    statusAnterior,
    statusNovo,
    descricao,
    autorUid,
    autorNome,
    criadoEm,
  };
}

function describeChangedFields(prev, next) {
  const labels = [];
  if ((prev.nome || "") !== next.nome) labels.push("Nome");
  if ((prev.razaoSocial || "") !== next.razaoSocial) labels.push("Razão Social");
  if ((prev.cpf ?? null) !== next.cpf) labels.push("CPF");
  if ((prev.cnpj ?? null) !== next.cnpj) labels.push("CNPJ");
  if ((prev.telefone || 0) !== next.telefone) labels.push("Telefone");
  const prevCats = Array.isArray(prev.categorias) ? [...prev.categorias].sort().join(",") : "";
  const nextCats = [...next.categorias].sort().join(",");
  if (prevCats !== nextCats) labels.push("Categorias");
  if ((prev.cep || "") !== next.cep) labels.push("CEP");
  if ((prev.uf || "") !== next.uf || (prev.cidade || "") !== next.cidade) {
    labels.push("Localidade (UF/Cidade)");
  }
  if ((prev.criticidade || "") !== next.criticidade) labels.push("Criticidade");
  if ((prev.tipo || "") !== next.tipo) labels.push("Tipo");
  if ((prev.observacoes || "") !== next.observacoes) labels.push("Observações");
  return labels;
}

// GET /api/recrutamento/recrutamento-agentes -> Lista demandas de recrutamento
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: "recrutamento-recrutamento-agentes",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const snap = await adminDb.collection(COLLECTION_NAME).get();
    const demandas = [];

    snap.forEach((doc) => {
      demandas.push(formatDemandaResponse(doc.id, doc.data()));
    });

    demandas.sort((a, b) => {
      const tA = new Date(a.atualizadoEm || a.criadoEm || 0).getTime();
      const tB = new Date(b.atualizadoEm || b.criadoEm || 0).getTime();
      return tB - tA;
    });

    return NextResponse.json({
      demandas,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[RECRUTAMENTO_DEMANDAS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar demandas de recrutamento.",
      },
      { status: 500 }
    );
  }
}

// POST /api/recrutamento/recrutamento-agentes -> Cria pré-cadastro de agente em 'recrutamento_agentes'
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
      rota: "recrutamento-recrutamento-agentes",
      acao: "cadastrar_recrutamento_agentes",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const validated = validateAndBuildDemanda(body, {
      defaultStatus: "verificacao",
    });

    if (!validated.ok) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: validated.title,
          error: validated.error,
        },
        { status: 400 }
      );
    }

    const session = await getSession();
    const autorNome = await resolveOperadorNome(auth.access.uid, session);
    const agora = Timestamp.now();
    const statusLabel =
      STATUS_RECRUTAMENTO_MAP[validated.fields.status]?.label ||
      validated.fields.status;

    const historicoInicial = [
      buildHistoricoEntry({
        tipo: "criacao",
        statusAnterior: null,
        statusNovo: validated.fields.status,
        descricao: `Pré-cadastro criado na etapa ${statusLabel}.`,
        autorUid: auth.access.uid,
        autorNome,
        criadoEm: agora,
      }),
    ];

    const docData = {
      ...validated.fields,
      historico: historicoInicial,
      efetivadoAgenteId: null,
      efetivadoEm: null,
      criadoPorUid: auth.access.uid,
      criadoPorNome: autorNome,
      criadoEm: agora,
      atualizadoEm: agora,
    };

    const docRef = await adminDb.collection(COLLECTION_NAME).add(docData);

    await auditLog("recrutamento_agente_criado", {
      ip,
      criadoPorUid: auth.access.uid,
      demandaId: docRef.id,
      nome: docData.nome,
      uf: docData.uf,
      cidade: docData.cidade,
      status: docData.status,
      criticidade: docData.criticidade,
      tipo: docData.tipo,
    });

    return NextResponse.json(
      {
        success: true,
        demanda: formatDemandaResponse(docRef.id, docData),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[RECRUTAMENTO_DEMANDAS_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao criar pré-cadastro",
        error: "Não foi possível salvar a demanda de recrutamento.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/recrutamento/recrutamento-agentes -> Edita cadastro, altera status (stepper), adiciona tratativa ou efetiva em agentes_campo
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
      rota: "recrutamento-recrutamento-agentes",
      acao: "editar_recrutamento_agentes",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const action = typeof body?.action === "string" ? body.action.trim() : "editar";

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do registro é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(COLLECTION_NAME).doc(id);
    const snap = await docRef.get();

    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Pré-cadastro não encontrado no sistema." },
        { status: 404 }
      );
    }

    const existingData = snap.data() || {};
    const existingHistorico = Array.isArray(existingData.historico)
      ? existingData.historico
      : [];
    const session = await getSession();
    const autorNome = await resolveOperadorNome(auth.access.uid, session);
    const agora = Timestamp.now();

    // 1. Adicionar anotação manual ao histórico de tratativa
    if (action === "adicionar_tratativa") {
      const descricao =
        typeof body?.descricao === "string" ? body.descricao.trim() : "";
      if (!descricao) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Tratativa obrigatória",
            error: "Escreva o texto da tratativa antes de registrar.",
          },
          { status: 400 }
        );
      }

      const novaEntrada = buildHistoricoEntry({
        tipo: "tratativa",
        statusAnterior: existingData.status || null,
        statusNovo: existingData.status || null,
        descricao,
        autorUid: auth.access.uid,
        autorNome,
        criadoEm: agora,
      });

      const nextHistorico = [...existingHistorico, novaEntrada];
      await docRef.update({
        historico: nextHistorico,
        atualizadoEm: agora,
      });

      await auditLog("recrutamento_agente_tratativa", {
        ip,
        atualizadoPorUid: auth.access.uid,
        demandaId: id,
      });

      return NextResponse.json({
        success: true,
        demanda: formatDemandaResponse(id, {
          ...existingData,
          historico: nextHistorico,
          atualizadoEm: agora,
        }),
      });
    }

    // 2. Alterar etapa do stepper
    if (action === "alterar_status") {
      const novoStatus =
        typeof body?.status === "string" ? body.status.trim() : "";
      if (!STATUS_VALIDOS.has(novoStatus)) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Etapa de recrutamento inválida." },
          { status: 400 }
        );
      }

      const statusAnterior = existingData.status || "verificacao";
      if (statusAnterior === novoStatus) {
        return NextResponse.json({
          success: true,
          demanda: formatDemandaResponse(id, existingData),
        });
      }

      const nota =
        typeof body?.observacaoTratativa === "string"
          ? body.observacaoTratativa.trim()
          : "";

      const labelAnt =
        STATUS_RECRUTAMENTO_MAP[statusAnterior]?.label || statusAnterior;
      const labelNovo =
        STATUS_RECRUTAMENTO_MAP[novoStatus]?.label || novoStatus;

      const descricao = nota
        ? `Status alterado de ${labelAnt} para ${labelNovo}. Obs.: ${nota}`
        : `Status alterado de ${labelAnt} para ${labelNovo}.`;

      const novaEntrada = buildHistoricoEntry({
        tipo: "status",
        statusAnterior,
        statusNovo: novoStatus,
        descricao,
        autorUid: auth.access.uid,
        autorNome,
        criadoEm: agora,
      });

      const nextHistorico = [...existingHistorico, novaEntrada];
      await docRef.update({
        status: novoStatus,
        historico: nextHistorico,
        atualizadoEm: agora,
      });

      await auditLog("recrutamento_agente_status_alterado", {
        ip,
        atualizadoPorUid: auth.access.uid,
        demandaId: id,
        statusAnterior,
        statusNovo: novoStatus,
      });

      return NextResponse.json({
        success: true,
        demanda: formatDemandaResponse(id, {
          ...existingData,
          status: novoStatus,
          historico: nextHistorico,
          atualizadoEm: agora,
        }),
      });
    }

    // 3. Efetivar agente prospectado na coleção oficial 'agentes_campo'
    if (action === "efetivar") {
      if (
        !hasPermission(auth.access, "cadastrar_agentes_campo", { strict: true })
      ) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "Você precisa da permissão 'cadastrar_agentes_campo' para efetivar este pré-cadastro em Agentes de Campo.",
          },
          { status: 403 }
        );
      }

      if (existingData.status !== "prospectado") {
        return NextResponse.json(
          {
            code: "INVALID_STATE",
            error:
              "Apenas demandas com status 'Prospectado' podem ser efetivadas em Agentes de Campo.",
          },
          { status: 400 }
        );
      }

      if (existingData.efetivadoAgenteId) {
        return NextResponse.json(
          {
            code: "ALREADY_EXISTS",
            error:
              "Este pré-cadastro já foi efetivado anteriormente em Agentes de Campo.",
          },
          { status: 409 }
        );
      }

      const categoriasLabels = sanitizeCategorias(existingData.categorias).map(
        (cid) =>
          CATEGORIAS_RECRUTAMENTO.find((c) => c.id === cid)?.label || cid
      );

      const obsParts = [];
      if (existingData.observacoes) obsParts.push(existingData.observacoes);
      if (categoriasLabels.length > 0) {
        obsParts.push(`Categorias: ${categoriasLabels.join(", ")}`);
      }
      if (existingData.razaoSocial) {
        obsParts.push(`Razão Social: ${existingData.razaoSocial}`);
      }

      const savedGeo = serializeGeoPoint(existingData.localizacao);
      let geoPoint = savedGeo
        ? new GeoPoint(savedGeo.latitude, savedGeo.longitude)
        : null;

      if (!geoPoint && typeof existingData.cep === "string" && existingData.cep.length === 8) {
        const cepRes = await fetchCepBrasilApi(existingData.cep).catch(() => null);
        if (cepRes?.ok && cepRes.data?.location?.coordinates) {
          const lat = parseCoordinateNumber(cepRes.data.location.coordinates.latitude);
          const lng = parseCoordinateNumber(cepRes.data.location.coordinates.longitude);
          if (
            Number.isFinite(lat) &&
            Number.isFinite(lng) &&
            lat >= -90 &&
            lat <= 90 &&
            lng >= -180 &&
            lng <= 180
          ) {
            geoPoint = new GeoPoint(lat, lng);
          }
        }
      }

      const serializedGeo = serializeGeoPoint(geoPoint);

      const novoAgenteCampo = {
        nome: existingData.nome || "",
        nomeGrupo:
          typeof body?.nomeGrupo === "string" ? body.nomeGrupo.trim() : "",
        telefone:
          typeof existingData.telefone === "number" ? existingData.telefone : 0,
        chavePix:
          typeof body?.chavePix === "string" ? body.chavePix.trim() : "",
        localizacao: geoPoint,
        cidade: existingData.cidade || "",
        uf: existingData.uf || "",
        pais: "Brasil",
        observacoes: obsParts.join(" | "),
        ativo: true,
        criadoEm: agora,
        atualizadoEm: agora,
      };

      const agenteRef = await adminDb
        .collection(AGENTES_CAMPO_COLLECTION)
        .add(novoAgenteCampo);

      const novaEntrada = buildHistoricoEntry({
        tipo: "efetivacao",
        statusAnterior: existingData.status,
        statusNovo: existingData.status,
        descricao: serializedGeo
          ? `Efetivado em Agentes de Campo (ID: ${agenteRef.id}) com GeoPoint (${serializedGeo.latitude}, ${serializedGeo.longitude}).`
          : `Efetivado em Agentes de Campo (ID: ${agenteRef.id}) sem coordenadas.`,
        autorUid: auth.access.uid,
        autorNome,
        criadoEm: agora,
      });

      const nextHistorico = [...existingHistorico, novaEntrada];
      await docRef.update({
        efetivadoAgenteId: agenteRef.id,
        efetivadoEm: agora,
        historico: nextHistorico,
        atualizadoEm: agora,
      });

      await auditLog("recrutamento_agente_efetivado", {
        ip,
        efetivadoPorUid: auth.access.uid,
        demandaId: id,
        agenteCampoId: agenteRef.id,
        possuiLocalizacao: Boolean(serializedGeo),
      });

      return NextResponse.json({
        success: true,
        agenteCampoId: agenteRef.id,
        localizacao: serializedGeo,
        demanda: formatDemandaResponse(id, {
          ...existingData,
          efetivadoAgenteId: agenteRef.id,
          efetivadoEm: agora,
          historico: nextHistorico,
          atualizadoEm: agora,
        }),
      });
    }

    // 4. Edição completa dos dados cadastrais
    const validated = validateAndBuildDemanda(body, {
      defaultStatus: existingData.status || "verificacao",
    });

    if (!validated.ok) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: validated.title,
          error: validated.error,
        },
        { status: 400 }
      );
    }

    const nextHistorico = [...existingHistorico];
    const changedFields = describeChangedFields(existingData, validated.fields);
    const statusAnterior = existingData.status || "verificacao";
    const statusNovo = validated.fields.status;

    if (statusAnterior !== statusNovo) {
      const labelAnt =
        STATUS_RECRUTAMENTO_MAP[statusAnterior]?.label || statusAnterior;
      const labelNovo =
        STATUS_RECRUTAMENTO_MAP[statusNovo]?.label || statusNovo;
      nextHistorico.push(
        buildHistoricoEntry({
          tipo: "status",
          statusAnterior,
          statusNovo,
          descricao: `Status alterado de ${labelAnt} para ${labelNovo}.`,
          autorUid: auth.access.uid,
          autorNome,
          criadoEm: agora,
        })
      );
    }

    if (changedFields.length > 0) {
      nextHistorico.push(
        buildHistoricoEntry({
          tipo: "edicao",
          statusAnterior: statusNovo,
          statusNovo,
          descricao: `Dados atualizados: ${changedFields.join(", ")}.`,
          autorUid: auth.access.uid,
          autorNome,
          criadoEm: agora,
        })
      );
    }

    const updatePayload = {
      ...validated.fields,
      historico: nextHistorico,
      atualizadoEm: agora,
    };

    await docRef.update(updatePayload);

    await auditLog("recrutamento_agente_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      demandaId: id,
      alteracoes: changedFields,
      status: statusNovo,
    });

    return NextResponse.json({
      success: true,
      demanda: formatDemandaResponse(id, {
        ...existingData,
        ...updatePayload,
      }),
    });
  } catch (error) {
    console.error("[RECRUTAMENTO_DEMANDAS_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar demanda",
        error: "Não foi possível salvar as alterações da demanda de recrutamento.",
      },
      { status: 500 }
    );
  }
}
