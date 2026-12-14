import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  closeOctadeskChat,
  isValidOctadeskChatId,
} from "@/lib/octadesk-server";

const ROTA_OCTADESK = "inteligencia-telecom-plantao-octadesk";

async function resolveAgentEmail(access) {
  const fromAccess =
    typeof access?.email === "string" ? access.email.trim() : "";
  if (fromAccess) return fromAccess;
  const session = await getSession().catch(() => null);
  return typeof session?.email === "string" ? session.email.trim() : "";
}

async function handleClose(request, context) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: ROTA_OCTADESK, request });
    if (!auth.ok) return auth.response;

    const resolvedParams = await context.params;
    const chatId =
      typeof resolvedParams?.id === "string" ? resolvedParams.id.trim() : "";
    if (!isValidOctadeskChatId(chatId)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador de conversa inválido." },
        { status: 400 }
      );
    }

    const agentEmail = await resolveAgentEmail(auth.access);
    const result = await closeOctadeskChat(chatId, { agentEmail });

    await auditLog("octadesk_conversa_encerrada", {
      ip,
      uid: auth.access.uid,
      chatId,
    });

    return NextResponse.json({
      success: true,
      chat: result.chat,
    });
  } catch (error) {
    const status =
      typeof error?.status === "number" &&
      error.status >= 400 &&
      error.status < 600
        ? error.status
        : 500;
    const isKnownError = Boolean(error?.code) && status !== 500;
    console.error("[OCTADESK_CHAT_CLOSE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: error?.code || "SERVER_ERROR",
        error: isKnownError
          ? error.message || "Erro ao encerrar conversa no Octadesk."
          : "Erro interno ao encerrar conversa no Octadesk.",
      },
      { status }
    );
  }
}

// PUT /api/inteligencia/telecom/plantao/octadesk/chats/[id]/close
export async function PUT(request, context) {
  return handleClose(request, context);
}

// POST /api/inteligencia/telecom/plantao/octadesk/chats/[id]/close
export async function POST(request, context) {
  return handleClose(request, context);
}
