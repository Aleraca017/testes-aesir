import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { requireApiSession } from "@/lib/authorize";
import { invalidateAccessCache } from "@/lib/access";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";
import { isSameOrigin } from "@/lib/security";

function normalizeNotificacoes(raw) {
  const src =
    raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    octadesk: Boolean(src.octadesk),
    tickets: Boolean(src.tickets),
  };
}

// GET /api/conta/notificacoes -> Preferências de notificação do usuário logado
export async function GET(request) {
  try {
    const auth = await requireApiSession(request);
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço indisponível no momento." },
        { status: 503 }
      );
    }

    const userSnap = await getUsuarioDocSnapshot(auth.session.uid, {
      role: auth.session.role,
    });
    const userData = userSnap?.exists ? userSnap.data() || {} : {};

    return NextResponse.json({
      notificacoes: normalizeNotificacoes(userData.notificacoes),
    });
  } catch (error) {
    console.error("[CONTA_NOTIFICACOES_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar as preferências de notificação.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/conta/notificacoes -> Liga/desliga notificações individuais (ex.: { tickets: true/false })
export async function PATCH(request) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await requireApiSession(request);
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço indisponível no momento." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    if (typeof body?.tickets !== "boolean") {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe um valor booleano válido para 'tickets'.",
        },
        { status: 400 }
      );
    }

    const uid = auth.session.uid;
    const userSnap = await getUsuarioDocSnapshot(uid, {
      role: auth.session.role,
    });

    if (!userSnap || !userSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Perfil do usuário não encontrado." },
        { status: 404 }
      );
    }

    const existingData = userSnap.data() || {};
    const nextNotificacoes = {
      ...(existingData.notificacoes &&
      typeof existingData.notificacoes === "object" &&
      !Array.isArray(existingData.notificacoes)
        ? existingData.notificacoes
        : {}),
      tickets: body.tickets,
    };

    await userSnap.ref.update({
      notificacoes: nextNotificacoes,
      atualizadoEm: Timestamp.now(),
    });

    invalidateAccessCache(uid);

    return NextResponse.json({
      success: true,
      notificacoes: normalizeNotificacoes(nextNotificacoes),
    });
  } catch (error) {
    console.error("[CONTA_NOTIFICACOES_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar as preferências de notificação.",
      },
      { status: 500 }
    );
  }
}
