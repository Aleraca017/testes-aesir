import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { fetchOctadeskChats } from "@/lib/octadesk-server";

const ROTA_OCTADESK = "inteligencia-telecom-plantao-octadesk";

async function resolveAgentEmail(access) {
  const fromAccess =
    typeof access?.email === "string" ? access.email.trim() : "";
  if (fromAccess) return fromAccess;
  const session = await getSession().catch(() => null);
  return typeof session?.email === "string" ? session.email.trim() : "";
}

// GET /api/inteligencia/telecom/plantao/octadesk/chats
export async function GET(request) {
  try {
    const auth = await authorize({ rota: ROTA_OCTADESK, request });
    if (!auth.ok) return auth.response;

    const agentEmail = await resolveAgentEmail(auth.access);
    const { searchParams } = new URL(request.url);
    const force = searchParams.get("force") === "1";
    const clientFingerprint = (searchParams.get("fingerprint") || "").trim();

    const { chats, fingerprint } = await fetchOctadeskChats({
      force,
      agentEmail,
    });
    const serverTime = new Date().toISOString();
    const notificationsEnabled = Boolean(auth.access?.notificacoes?.octadesk);

    if (clientFingerprint && clientFingerprint === fingerprint) {
      return NextResponse.json({
        unchanged: true,
        fingerprint,
        serverTime,
        notificationsEnabled,
      });
    }

    return NextResponse.json({
      unchanged: false,
      chats,
      fingerprint,
      serverTime,
      notificationsEnabled,
    });
  } catch (error) {
    const status =
      typeof error?.status === "number" && error.status >= 400 && error.status < 600
        ? error.status
        : 500;
    console.error("[OCTADESK_CHATS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: error?.code || "SERVER_ERROR",
        error: error?.message || "Erro ao consultar conversas do Octadesk.",
      },
      { status }
    );
  }
}
