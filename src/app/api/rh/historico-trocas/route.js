import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getRequiredRoutePermission } from "@/lib/access";
import { enriquecerTrocasWfm } from "@/lib/trocas-wfm-server";

// GET /api/rh/historico-trocas -> Lista apenas trocas WFM aprovadas com dados do aprovador
export async function GET(request) {
  try {
    const rota = getRequiredRoutePermission("/rh/historico-trocas");
    const auth = await authorize({ rota, request });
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

    const snap = await adminDb
      .collection("trocas_wfm")
      .where("status", "==", "aprovado")
      .get();

    const trocas = await enriquecerTrocasWfm(snap.docs);

    trocas.sort((a, b) => {
      const refA = a.aprovadoEm || a.criadoEm;
      const refB = b.aprovadoEm || b.criadoEm;
      const tA = refA ? new Date(refA).getTime() : 0;
      const tB = refB ? new Date(refB).getTime() : 0;
      return tB - tA;
    });

    return NextResponse.json({ trocas });
  } catch (error) {
    console.error("[RH_HISTORICO_TROCAS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar o histórico de trocas aprovadas.",
      },
      { status: 500 }
    );
  }
}
