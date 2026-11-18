import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/authorize";

const REVERSE_CACHE_TTL_MS = 10 * 60 * 1000;
const REVERSE_CACHE_MAX_ENTRIES = 500;
const reverseCache = new Map();

function parseCoordParam(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return NaN;
  }
  return Number(String(raw).trim().replace(",", "."));
}

// GET /api/localizacao/coordenadas?lat=...&lng=... -> Consulta cidade e UF via BUSCA_LTLN_API_URL (limit=1)
export async function GET(request) {
  try {
    const sessionAuth = await requireApiSession(request);
    if (!sessionAuth.ok) return sessionAuth.response;

    const baseUrl = process.env.BUSCA_LTLN_API_URL?.trim();
    if (!baseUrl) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de busca por coordenadas não está configurado no servidor.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = request.nextUrl;
    const lat = parseCoordParam(searchParams.get("lat"));
    const lng = parseCoordParam(searchParams.get("lng"));

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Latitude inválida." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Longitude inválida." },
        { status: 400 }
      );
    }

    const cacheKey = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    const now = Date.now();
    const cached = reverseCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return NextResponse.json(cached.payload);
    }
    if (cached) reverseCache.delete(cacheKey);

    const targetUrl = new URL(baseUrl);
    targetUrl.searchParams.set("lat", String(lat));
    targetUrl.searchParams.set("lng", String(lng));
    targetUrl.searchParams.set("limit", "1");

    const response = await fetch(targetUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    const data = await response.json().catch(() => null);

    if (response.status === 404) {
      return NextResponse.json({
        found: 0,
        resultado: null,
      });
    }

    if (!response.ok || !data) {
      return NextResponse.json(
        {
          code: "UPSTREAM_ERROR",
          error:
            data?.message ||
            data?.error ||
            "Falha ao consultar localidade pelas coordenadas.",
        },
        { status: 502 }
      );
    }

    const first =
      Array.isArray(data?.results) && data.results.length > 0
        ? data.results[0]
        : null;

    const payload = {
      found: Number(data?.found || 0),
      resultado: first
        ? {
            cep: typeof first.cep === "string" ? first.cep : "",
            address: typeof first.address === "string" ? first.address : "",
            district: typeof first.district === "string" ? first.district : "",
            cidade: typeof first.city === "string" ? first.city.trim() : "",
            uf:
              typeof first.state === "string"
                ? first.state.trim().toUpperCase()
                : "",
            estadoNome:
              typeof first.state_name === "string" ? first.state_name.trim() : "",
            pais: "Brasil",
            cityIbge: first.city_ibge ? String(first.city_ibge) : "",
            ddd: first.ddd ? String(first.ddd) : "",
            distanceKm:
              typeof first.distance_km === "number" ? first.distance_km : null,
            lat: first.lat ?? String(lat),
            lng: first.lng ?? String(lng),
          }
        : null,
    };

    if (reverseCache.size >= REVERSE_CACHE_MAX_ENTRIES) {
      for (const [k, v] of reverseCache) {
        if (v.expiresAt <= now) reverseCache.delete(k);
      }
      if (reverseCache.size >= REVERSE_CACHE_MAX_ENTRIES) {
        reverseCache.clear();
      }
    }
    reverseCache.set(cacheKey, {
      payload,
      expiresAt: now + REVERSE_CACHE_TTL_MS,
    });

    return NextResponse.json(payload);
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("[LOCALIZACAO_COORDENADAS_GET]", error?.code || error?.message);

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao consultar cidade pelas coordenadas."
          : "Não foi possível consultar a localidade no momento.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
