import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";

function parseFiniteCoord(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = typeof val === "number" ? val : Number(String(val).trim().replace(",", "."));
  return Number.isFinite(num) ? num : null;
}

function hasUsableCoordinates(lat, lng) {
  return (
    lat !== null &&
    lng !== null &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

// GET /api/recrutamento/agentes/sci2 -> Lista agentes da fonte externa SCI2 (/pagamento-avulso/agentes/list)
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "recrutamento-agentes", request });
    if (!auth.ok) return auth.response;

    const baseUrl = process.env.SCI2_BASE_URL_APISCI2?.trim()?.replace(/\/+$/, "");
    const apiKey = process.env.ALEXANDRE_KEY?.trim();

    if (!baseUrl || !apiKey) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Integração com a API SCI2 não está configurada no servidor.",
        },
        { status: 503 }
      );
    }

    const endpoint = `${baseUrl}/pagamento-avulso/agentes/list`;
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        "x-api-key": apiKey,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return NextResponse.json(
        {
          code: "UPSTREAM_ERROR",
          error:
            data?.message ||
            data?.error ||
            "A API SCI2 retornou um erro ao listar os agentes.",
        },
        { status: response.status >= 400 && response.status < 500 ? 502 : 502 }
      );
    }

    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.agentes)
      ? data.agentes
      : Array.isArray(data?.results)
      ? data.results
      : [];

    const agentes = rawList.map((item, idx) => {
      const parLat = parseFiniteCoord(item?.parLat);
      const parLng = parseFiniteCoord(item?.parLng);
      const coordsValid = hasUsableCoordinates(parLat, parLng);

      return {
        id:
          item?.value !== undefined && item?.value !== null
            ? String(item.value)
            : `sci2-${idx}`,
        value: item?.value ?? null,
        label: typeof item?.label === "string" ? item.label.trim() : "",
        usuAgente: Number(item?.usuAgente) === 1,
        usuAtivo: Number(item?.usuAtivo) === 1,
        usuGuincho: Number(item?.usuGuincho) === 1,
        parLat: coordsValid ? parLat : null,
        parLng: coordsValid ? parLng : null,
      };
    });

    agentes.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

    return NextResponse.json({
      agentes,
      total: agentes.length,
    });
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("[RECRUTAMENTO_AGENTES_SCI2_GET]", error?.code || error?.message);

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao consultar a base de agentes do SCI2."
          : "Não foi possível consultar os agentes na base SCI2.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
