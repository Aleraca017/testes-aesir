import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const COLLECTION_NAME = "tecnicos_internos";

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function sanitizeDocumento(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function sanitizeTelefone(raw) {
  if (typeof raw !== "string") return "";
  return raw.replace(/\D/g, "");
}

function formatTecnicoResponse(id, data = {}) {
  return {
    id,
    nome: typeof data.nome === "string" ? data.nome : "",
    documento: typeof data.documento === "string" ? data.documento : "",
    telefone: typeof data.telefone === "string" ? data.telefone : "",
    ativo: data.ativo !== false,
    criadoEm: serializeTimestamp(data.criadoEm),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
  };
}

function validateTecnicoBody(body) {
  const nome = typeof body?.nome === "string" ? body.nome.trim() : "";
  const documento = sanitizeDocumento(body?.documento);
  const telefone = sanitizeTelefone(body?.telefone);
  const ativo = body?.ativo !== false;

  if (!nome) {
    return { ok: false, error: "Informe o nome completo do técnico." };
  }
  if (!documento || documento.length < 5) {
    return {
      ok: false,
      error: "Informe um documento válido (CPF ou RG).",
    };
  }
  if (!telefone || telefone.length < 8 || telefone.length > 15) {
    return {
      ok: false,
      error: "Informe um telefone válido com DDD.",
    };
  }

  return {
    ok: true,
    fields: {
      nome,
      documento,
      telefone,
      ativo,
    },
  };
}

// GET /api/inteligencia/telecom/manutencao/tecnicos
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço de banco de dados indisponível." },
        { status: 503 }
      );
    }

    const snap = await adminDb.collection(COLLECTION_NAME).get();
    const tecnicos = [];
    snap.forEach((doc) => {
      tecnicos.push(formatTecnicoResponse(doc.id, doc.data()));
    });

    tecnicos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    return NextResponse.json({ tecnicos });
  } catch (error) {
    console.error("[MANUTENCAO_TECNICOS_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao listar técnicos internos." },
      { status: 500 }
    );
  }
}

// POST /api/inteligencia/telecom/manutencao/tecnicos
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

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço de banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const validated = validateTecnicoBody(body);
    if (!validated.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: validated.error },
        { status: 400 }
      );
    }

    const dupSnap = await adminDb
      .collection(COLLECTION_NAME)
      .where("documento", "==", validated.fields.documento)
      .limit(1)
      .get();

    if (!dupSnap.empty) {
      return NextResponse.json(
        {
          code: "DUPLICATE_DOCUMENT",
          error: "Já existe um técnico cadastrado com este documento.",
        },
        { status: 409 }
      );
    }

    const agora = Timestamp.now();
    const docData = {
      ...validated.fields,
      criadoEm: agora,
      atualizadoEm: agora,
      criadoPorUid: auth.access.uid,
    };

    const docRef = await adminDb.collection(COLLECTION_NAME).add(docData);

    await auditLog("tecnico_interno_criado", {
      ip,
      uid: auth.access.uid,
      tecnicoId: docRef.id,
      nome: docData.nome,
      ativo: docData.ativo,
    });

    return NextResponse.json(
      {
        success: true,
        tecnico: formatTecnicoResponse(docRef.id, docData),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[MANUTENCAO_TECNICOS_POST]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível cadastrar o técnico." },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/telecom/manutencao/tecnicos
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

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço de banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do técnico é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(COLLECTION_NAME).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Técnico não encontrado." },
        { status: 404 }
      );
    }

    const validated = validateTecnicoBody(body);
    if (!validated.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: validated.error },
        { status: 400 }
      );
    }

    // Verifica duplicidade de documento em outro registro
    const dupSnap = await adminDb
      .collection(COLLECTION_NAME)
      .where("documento", "==", validated.fields.documento)
      .get();

    const hasOtherWithSameDoc = dupSnap.docs.some((d) => d.id !== id);
    if (hasOtherWithSameDoc) {
      return NextResponse.json(
        {
          code: "DUPLICATE_DOCUMENT",
          error: "Outro técnico já está cadastrado com este documento.",
        },
        { status: 409 }
      );
    }

    const updateData = {
      ...validated.fields,
      atualizadoEm: Timestamp.now(),
      atualizadoPorUid: auth.access.uid,
    };

    await docRef.update(updateData);

    await auditLog("tecnico_interno_atualizado", {
      ip,
      uid: auth.access.uid,
      tecnicoId: id,
      nome: updateData.nome,
      ativo: updateData.ativo,
    });

    const existing = docSnap.data() || {};
    return NextResponse.json({
      success: true,
      tecnico: formatTecnicoResponse(id, { ...existing, ...updateData }),
    });
  } catch (error) {
    console.error("[MANUTENCAO_TECNICOS_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível atualizar o técnico." },
      { status: 500 }
    );
  }
}

// DELETE /api/inteligencia/telecom/manutencao/tecnicos?id=...
export async function DELETE(request) {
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

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço de banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do técnico é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(COLLECTION_NAME).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Técnico não encontrado." },
        { status: 404 }
      );
    }

    const existing = docSnap.data() || {};
    await docRef.delete();

    await auditLog("tecnico_interno_excluido", {
      ip,
      uid: auth.access.uid,
      tecnicoId: id,
      nome: existing.nome || "",
    });

    return NextResponse.json({
      success: true,
      id,
      message: "Técnico excluído com sucesso.",
    });
  } catch (error) {
    console.error("[MANUTENCAO_TECNICOS_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível excluir o técnico." },
      { status: 500 }
    );
  }
}
