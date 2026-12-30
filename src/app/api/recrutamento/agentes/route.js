import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { parseLocalizacaoGeoPoint, serializeGeoPoint } from "@/lib/geopoint";
import { extractAgenteRatingSummary } from "@/lib/agente-rating";
import { loadAllRatingConfigs } from "@/lib/agente-rating-server";

const COLLECTION_NAME = "agentes_campo";

function parseTelefoneInt(rawValue) {
  if (typeof rawValue === "number") {
    if (!Number.isSafeInteger(rawValue) || rawValue <= 0) {
      return { ok: false, error: "Informe um número de telefone válido." };
    }
    const digits = String(rawValue);
    if (digits.length < 8 || digits.length > 15) {
      return {
        ok: false,
        error: "O telefone deve conter entre 8 e 15 dígitos numéricos.",
      };
    }
    return { ok: true, value: rawValue };
  }

  const digits = String(rawValue ?? "").replace(/\D/g, "");
  if (!digits) {
    return { ok: false, error: "Informe o telefone do agente." };
  }
  if (digits.length < 8 || digits.length > 15) {
    return {
      ok: false,
      error: "O telefone deve conter entre 8 e 15 dígitos numéricos.",
    };
  }

  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { ok: false, error: "Telefone inválido." };
  }

  return { ok: true, value: parsed };
}

function parseSci2Id(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return null;
  }
  if (typeof rawValue === "number") {
    return Number.isFinite(rawValue) ? rawValue : null;
  }
  if (typeof rawValue === "string") {
    const trimmed = rawValue.trim();
    return trimmed ? trimmed : null;
  }
  return null;
}

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function formatAgenteResponse(id, data = {}, ratingConfigs = {}) {
  const telefoneRaw =
    typeof data.telefone === "number"
      ? data.telefone
      : Number.parseInt(String(data.telefone ?? "").replace(/\D/g, ""), 10);

  const rating = extractAgenteRatingSummary(data, ratingConfigs);

  return {
    id,
    nome: typeof data.nome === "string" ? data.nome : "",
    nomeGrupo: typeof data.nomeGrupo === "string" ? data.nomeGrupo : "",
    telefone: Number.isSafeInteger(telefoneRaw) ? telefoneRaw : 0,
    chavePix: typeof data.chavePix === "string" ? data.chavePix : "",
    localizacao: serializeGeoPoint(data.localizacao),
    cidade: typeof data.cidade === "string" ? data.cidade : "",
    uf: typeof data.uf === "string" ? data.uf : "",
    pais: typeof data.pais === "string" ? data.pais : "",
    observacoes: typeof data.observacoes === "string" ? data.observacoes : "",
    sci2Id: parseSci2Id(data.sci2Id),
    ativo: data.ativo !== false,
    ratingTotal: rating.total,
    ratingQuantidade: rating.quantidade,
    rating,
    criadoEm: serializeTimestamp(data.criadoEm),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
  };
}

function validateAndBuildAgenteFields(body) {
  const nome = typeof body?.nome === "string" ? body.nome.trim() : "";
  if (!nome) {
    return {
      ok: false,
      title: "Nome obrigatório",
      error: "Informe o nome do agente para continuar.",
    };
  }

  const telefoneParsed = parseTelefoneInt(body?.telefone);
  if (!telefoneParsed.ok) {
    return {
      ok: false,
      title: "Telefone inválido",
      error: telefoneParsed.error,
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

  const nomeGrupo =
    typeof body?.nomeGrupo === "string" ? body.nomeGrupo.trim() : "";
  const chavePix =
    typeof body?.chavePix === "string" ? body.chavePix.trim() : "";
  const cidade = typeof body?.cidade === "string" ? body.cidade.trim() : "";
  const uf =
    typeof body?.uf === "string" ? body.uf.trim().toUpperCase() : "";
  const paisRaw = typeof body?.pais === "string" ? body.pais.trim() : "";
  const pais = paisRaw || "Brasil";
  const observacoes =
    typeof body?.observacoes === "string" ? body.observacoes.trim() : "";

  const fields = {
    nome,
    nomeGrupo,
    telefone: telefoneParsed.value,
    chavePix,
    localizacao: geoParsed.value,
    cidade,
    uf,
    pais,
    observacoes,
  };

  if (body?.sci2Id !== undefined) {
    const parsedSci2Id = parseSci2Id(body.sci2Id);
    if (parsedSci2Id !== null) {
      fields.sci2Id = parsedSci2Id;
    }
  }

  return {
    ok: true,
    fields,
  };
}

// GET /api/recrutamento/agentes -> Lista todos os agentes cadastrados em 'agentes_campo'
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "recrutamento-agentes", request });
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

    const [snap, ratingConfigs] = await Promise.all([
      adminDb.collection(COLLECTION_NAME).get(),
      loadAllRatingConfigs(),
    ]);
    const agentes = [];

    snap.forEach((doc) => {
      agentes.push(formatAgenteResponse(doc.id, doc.data(), ratingConfigs));
    });

    agentes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      agentes,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[RECRUTAMENTO_AGENTES_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar agentes de campo.",
      },
      { status: 500 }
    );
  }
}

// POST /api/recrutamento/agentes -> Cadastra um novo agente de campo (permissão cadastrar_agentes_campo)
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
      rota: "recrutamento-agentes",
      acao: "cadastrar_agentes_campo",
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
    const validated = validateAndBuildAgenteFields(body);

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

    const agora = Timestamp.now();
    const docData = {
      ...validated.fields,
      ativo: true,
      criadoEm: agora,
      atualizadoEm: agora,
    };

    const docRef = await adminDb.collection(COLLECTION_NAME).add(docData);

    await auditLog("agente_campo_criado", {
      ip,
      criadoPorUid: auth.access.uid,
      agenteId: docRef.id,
      nome: docData.nome,
      nomeGrupo: docData.nomeGrupo,
      cidade: docData.cidade,
      uf: docData.uf,
      pais: docData.pais,
      possuiLocalizacao: Boolean(docData.localizacao),
      sci2Id: docData.sci2Id ?? null,
    });

    return NextResponse.json(
      {
        success: true,
        agente: formatAgenteResponse(docRef.id, docData),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[RECRUTAMENTO_AGENTES_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao cadastrar agente",
        error: "Não foi possível concluir o cadastro do agente.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/recrutamento/agentes -> Edita dados ou desabilita/reabilita um agente (permissão editar_agentes_campo)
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
      rota: "recrutamento-agentes",
      acao: "editar_agentes_campo",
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

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do agente é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(COLLECTION_NAME).doc(id);
    const snap = await docRef.get();

    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Agente não encontrado no sistema." },
        { status: 404 }
      );
    }

    const existingData = snap.data() || {};
    const hasAtivoToggle = typeof body?.ativo === "boolean";
    const isEditingFields =
      body?.nome !== undefined ||
      body?.nomeGrupo !== undefined ||
      body?.telefone !== undefined ||
      body?.chavePix !== undefined ||
      body?.localizacao !== undefined ||
      body?.latitude !== undefined ||
      body?.longitude !== undefined ||
      body?.cidade !== undefined ||
      body?.uf !== undefined ||
      body?.pais !== undefined ||
      body?.observacoes !== undefined ||
      body?.sci2Id !== undefined;

    if (!hasAtivoToggle && !isEditingFields) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Nenhuma alteração informada." },
        { status: 400 }
      );
    }

    const updatePayload = {
      atualizadoEm: Timestamp.now(),
    };

    if (isEditingFields) {
      const validated = validateAndBuildAgenteFields(body);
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
      Object.assign(updatePayload, validated.fields);
    }

    if (hasAtivoToggle) {
      updatePayload.ativo = body.ativo;
    }

    await docRef.update(updatePayload);

    const updatedData = {
      ...existingData,
      ...updatePayload,
    };

    const eventName =
      hasAtivoToggle && !isEditingFields
        ? body.ativo
          ? "agente_campo_reabilitado"
          : "agente_campo_desabilitado"
        : "agente_campo_atualizado";

    await auditLog(eventName, {
      ip,
      atualizadoPorUid: auth.access.uid,
      agenteId: id,
      nome: updatedData.nome || "",
      ativo: updatedData.ativo !== false,
    });

    const ratingConfigs = await loadAllRatingConfigs();

    return NextResponse.json({
      success: true,
      agente: formatAgenteResponse(id, updatedData, ratingConfigs),
    });
  } catch (error) {
    console.error("[RECRUTAMENTO_AGENTES_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar agente",
        error: "Não foi possível salvar as alterações do agente.",
      },
      { status: 500 }
    );
  }
}
