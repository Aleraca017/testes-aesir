import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/authorize";
import { getAuthenticatedAccountSummary } from "@/lib/conta-server";

// GET /api/conta -> Retorna os dados consolidados do usuário autenticado
export async function GET(request) {
  try {
    const auth = await requireApiSession(request);
    if (!auth.ok) return auth.response;

    const account = await getAuthenticatedAccountSummary(auth.session);
    if (!account) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Conta não encontrada." },
        { status: 404 }
      );
    }

    const response = NextResponse.json({ account });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[CONTA_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível carregar os dados da conta." },
      { status: 500 }
    );
  }
}
