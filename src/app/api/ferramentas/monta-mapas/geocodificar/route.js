import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { geocodeQuery } from "@/lib/geo-service";

// GET /api/ferramentas/monta-mapas/geocodificar?q=... -> Busca CEP, coordenadas ou endereço para o Monta Mapas
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "ferramentas-monta-mapas", request });
    if (!auth.ok) return auth.response;

    const q = request.nextUrl.searchParams.get("q") || "";
    const result = await geocodeQuery(q, { userAgent: "AESIR-MontaMapas/1.0" });

    if (!result.ok) {
      return NextResponse.json(
        { code: result.code, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(result.data);
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("[MONTA_MAPAS_GEOCODIFICAR_GET]", error?.message || error);
    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao buscar o endereço."
          : "Não foi possível buscar a localização.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
