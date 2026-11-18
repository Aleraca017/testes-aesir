import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/authorize";
import { normalizeUf } from "@/constants/brasil-ufs";

const CIDADES_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const cidadesCache = new Map();

function normalizeCidadeItem(item) {
  if (typeof item === "string") {
    const nome = item.trim();
    return nome ? { value: nome, label: nome, codigoIbge: "" } : null;
  }

  if (!item || typeof item !== "object") return null;

  const nomeRaw = item.nome ?? item.name ?? item.city ?? item.municipio ?? "";
  const nome = typeof nomeRaw === "string" ? nomeRaw.trim() : "";
  if (!nome) return null;

  const codigoRaw = item.id ?? item.codigo_ibge ?? item.codigoIbge ?? "";
  const codigoIbge =
    codigoRaw !== undefined && codigoRaw !== null ? String(codigoRaw).trim() : "";

  return {
    value: nome,
    label: nome,
    codigoIbge,
  };
}

// GET /api/localizacao/cidades?uf=sp -> Lista municípios da UF via BUSCA_CIDADES_URL/{uf}/municipios
export async function GET(request) {
  try {
    const sessionAuth = await requireApiSession(request);
    if (!sessionAuth.ok) return sessionAuth.response;

    const baseUrl = process.env.BUSCA_CIDADES_URL?.trim()?.replace(/\/+$/, "");
    if (!baseUrl) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de busca de cidades não está configurado no servidor.",
        },
        { status: 503 }
      );
    }

    const uf = normalizeUf(request.nextUrl.searchParams.get("uf") || "");
    if (!uf) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe uma UF brasileira válida (ex.: SP, SC, RJ).",
        },
        { status: 400 }
      );
    }

    const now = Date.now();
    const cached = cidadesCache.get(uf);
    if (cached && cached.expiresAt > now) {
      return NextResponse.json(cached.payload);
    }
    if (cached) cidadesCache.delete(uf);

    const endpoint = `${baseUrl}/${uf.toLowerCase()}/municipios`;
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return NextResponse.json(
        {
          code: "UPSTREAM_ERROR",
          error:
            data?.message ||
            data?.error ||
            "Não foi possível consultar os municípios desta UF.",
        },
        { status: 502 }
      );
    }

    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.cidades)
      ? data.cidades
      : Array.isArray(data?.municipios)
      ? data.municipios
      : Array.isArray(data?.results)
      ? data.results
      : [];

    const dedupMap = new Map();
    for (const raw of rawList) {
      const normalized = normalizeCidadeItem(raw);
      if (!normalized) continue;
      const key = normalized.value.toLowerCase();
      if (!dedupMap.has(key)) {
        dedupMap.set(key, normalized);
      }
    }

    const cidades = Array.from(dedupMap.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );

    const payload = {
      uf,
      cidades,
      total: cidades.length,
    };

    cidadesCache.set(uf, {
      payload,
      expiresAt: now + CIDADES_CACHE_TTL_MS,
    });

    return NextResponse.json(payload);
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("[LOCALIZACAO_CIDADES_GET]", error?.code || error?.message);

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao consultar os municípios da UF."
          : "Erro ao consultar a lista de municípios.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
