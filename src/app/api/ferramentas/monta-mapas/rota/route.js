import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { isSameOrigin } from "@/lib/security";
import { computeDrivingRoute, extractWaypoints } from "@/lib/geo-service";

// POST /api/ferramentas/monta-mapas/rota -> Calcula rota para o Monta Mapas (OSRM + fallback linha reta)
export async function POST(request) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "ferramentas-monta-mapas", request });
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => ({}));
    const waypoints = extractWaypoints(body);
    const straightOnly = body?.mode === "straight_line";

    const result = await computeDrivingRoute(waypoints, {
      maxWaypoints: 25,
      straightOnly,
      userAgent: "AESIR-MontaMapas/1.0",
    });

    if (!result.ok) {
      return NextResponse.json(
        { code: result.code, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(result.data);
  } catch (error) {
    console.error("[MONTA_MAPAS_ROTA_POST]", error?.message || error);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível calcular a rota entre os pontos.",
      },
      { status: 500 }
    );
  }
}
