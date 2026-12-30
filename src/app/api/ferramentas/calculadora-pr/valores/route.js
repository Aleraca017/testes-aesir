import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { listValoresAcionamentos } from "@/lib/valores-server";

// GET /api/ferramentas/calculadora-pr/valores -> Lista tipos e parâmetros configurados na coleção 'valores'
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "ferramentas-calculadora-pr", request });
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

    const valores = await listValoresAcionamentos();

    return NextResponse.json({ valores });
  } catch (error) {
    console.error("[CALCULADORA_PR_VALORES_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar a tabela de valores configurados.",
      },
      { status: 500 }
    );
  }
}
