import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { requireApiSession } from "@/lib/authorize";
import { getSobreSistemaData } from "@/lib/sobre-server";

// GET /api/sobre -> Retorna versão atual e changelogs aplicáveis aos grupos do usuário logado
export async function GET(request) {
  try {
    const sessionAuth = await requireApiSession(request);
    if (!sessionAuth.ok) return sessionAuth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const sobre = await getSobreSistemaData(sessionAuth.session);
    if (!sobre) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Não foi possível carregar as informações do sistema.",
        },
        { status: 500 }
      );
    }

    const response = NextResponse.json({
      success: true,
      ...sobre,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[SOBRE_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar informações sobre o sistema.",
      },
      { status: 500 }
    );
  }
}
