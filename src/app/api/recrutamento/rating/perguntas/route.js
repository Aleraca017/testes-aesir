import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  RATING_MAX_CATEGORIA_LENGTH,
  RATING_MAX_PERGUNTA_LENGTH,
  RATING_MAX_ROTULO_LENGTH,
  normalizeUenKey,
} from "@/lib/agente-rating";
import {
  RATING_BANCO_COLLECTION,
  formatBancoPerguntaDoc,
  listBancoPerguntas,
} from "@/lib/agente-rating-server";

function validateBancoPerguntaBody(body) {
  const rotuloCurto =
    typeof body?.rotuloCurto === "string" ? body.rotuloCurto.trim() : "";
  const pergunta =
    typeof body?.pergunta === "string" ? body.pergunta.trim() : "";
  const categoria =
    typeof body?.categoria === "string" ? body.categoria.trim() : "";

  if (!pergunta) {
    return {
      ok: false,
      error: "Informe o texto da pergunta.",
    };
  }
  if (pergunta.length > RATING_MAX_PERGUNTA_LENGTH) {
    return {
      ok: false,
      error: `A pergunta deve ter no máximo ${RATING_MAX_PERGUNTA_LENGTH} caracteres.`,
    };
  }
  if (rotuloCurto.length > RATING_MAX_ROTULO_LENGTH) {
    return {
      ok: false,
      error: `O rótulo curto deve ter no máximo ${RATING_MAX_ROTULO_LENGTH} caracteres.`,
    };
  }
  if (categoria.length > RATING_MAX_CATEGORIA_LENGTH) {
    return {
      ok: false,
      error: `A categoria deve ter no máximo ${RATING_MAX_CATEGORIA_LENGTH} caracteres.`,
    };
  }

  return {
    ok: true,
    rotuloCurto,
    pergunta,
    categoria,
    perguntaNormalizada: normalizeUenKey(pergunta),
  };
}

// GET /api/recrutamento/rating/perguntas -> Lista o banco reutilizável de perguntas de Rating
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "recrutamento-rating", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const perguntas = await listBancoPerguntas();
    return NextResponse.json({ perguntas });
  } catch (error) {
    console.error("[RATING_PERGUNTAS_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao consultar banco de perguntas." },
      { status: 500 }
    );
  }
}

// POST /api/recrutamento/rating/perguntas -> Cadastra uma nova pergunta no banco
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "recrutamento-rating", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    const validated = validateBancoPerguntaBody(body);
    if (!validated.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: validated.error },
        { status: 400 }
      );
    }

    const [dupSnap, userSnap] = await Promise.all([
      adminDb
        .collection(RATING_BANCO_COLLECTION)
        .where("perguntaNormalizada", "==", validated.perguntaNormalizada)
        .limit(1)
        .get(),
      adminDb.collection("usuarios").doc(auth.access.uid).get(),
    ]);

    if (!dupSnap.empty) {
      return NextResponse.json(
        {
          code: "ALREADY_EXISTS",
          error: "Já existe uma pergunta idêntica cadastrada no banco.",
        },
        { status: 409 }
      );
    }

    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const criadoPorNome =
      (typeof userData.nome === "string" && userData.nome.trim()) ||
      auth.access.email ||
      "Usuário";
    const agora = Timestamp.now();

    const docData = {
      rotuloCurto: validated.rotuloCurto,
      pergunta: validated.pergunta,
      categoria: validated.categoria,
      perguntaNormalizada: validated.perguntaNormalizada,
      criadoEm: agora,
      atualizadoEm: agora,
      criadoPorUid: auth.access.uid,
      criadoPorNome,
    };

    const docRef = await adminDb
      .collection(RATING_BANCO_COLLECTION)
      .add(docData);

    await auditLog("rating_pergunta_criada", {
      ip,
      uid: auth.access.uid,
      perguntaId: docRef.id,
      categoria: validated.categoria,
    });

    return NextResponse.json(
      {
        success: true,
        pergunta: formatBancoPerguntaDoc(docRef.id, docData),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[RATING_PERGUNTAS_POST]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao cadastrar pergunta no banco." },
      { status: 500 }
    );
  }
}

// PATCH /api/recrutamento/rating/perguntas -> Edita uma pergunta existente no banco
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "recrutamento-rating", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador da pergunta obrigatório." },
        { status: 400 }
      );
    }

    const validated = validateBancoPerguntaBody(body);
    if (!validated.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: validated.error },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(RATING_BANCO_COLLECTION).doc(id);
    const [docSnap, dupSnap] = await Promise.all([
      docRef.get(),
      adminDb
        .collection(RATING_BANCO_COLLECTION)
        .where("perguntaNormalizada", "==", validated.perguntaNormalizada)
        .limit(2)
        .get(),
    ]);

    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Pergunta não encontrada no banco." },
        { status: 404 }
      );
    }

    const hasOtherDup = dupSnap.docs.some((d) => d.id !== id);
    if (hasOtherDup) {
      return NextResponse.json(
        {
          code: "ALREADY_EXISTS",
          error: "Já existe outra pergunta idêntica cadastrada no banco.",
        },
        { status: 409 }
      );
    }

    const agora = Timestamp.now();
    const updatePayload = {
      rotuloCurto: validated.rotuloCurto,
      pergunta: validated.pergunta,
      categoria: validated.categoria,
      perguntaNormalizada: validated.perguntaNormalizada,
      atualizadoEm: agora,
    };

    await docRef.update(updatePayload);

    await auditLog("rating_pergunta_atualizada", {
      ip,
      uid: auth.access.uid,
      perguntaId: id,
    });

    return NextResponse.json({
      success: true,
      pergunta: formatBancoPerguntaDoc(id, {
        ...(docSnap.data() || {}),
        ...updatePayload,
      }),
    });
  } catch (error) {
    console.error("[RATING_PERGUNTAS_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao atualizar pergunta no banco." },
      { status: 500 }
    );
  }
}

// DELETE /api/recrutamento/rating/perguntas?id=... -> Remove uma pergunta do banco
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "recrutamento-rating", request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    let id = (searchParams.get("id") || "").trim();
    if (!id) {
      const body = await request.json().catch(() => null);
      if (typeof body?.id === "string") {
        id = body.id.trim();
      }
    }

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador da pergunta obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(RATING_BANCO_COLLECTION).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Pergunta não encontrada no banco." },
        { status: 404 }
      );
    }

    await docRef.delete();

    await auditLog("rating_pergunta_removida", {
      ip,
      uid: auth.access.uid,
      perguntaId: id,
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("[RATING_PERGUNTAS_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao remover pergunta do banco." },
      { status: 500 }
    );
  }
}
