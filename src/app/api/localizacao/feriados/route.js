import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/authorize";
import { normalizeUf } from "@/constants/brasil-ufs";

const FERIADOS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FERIADOS_CACHE_MAX_ENTRIES = 120;
const feriadosCache = new Map();

function buildFeriadosEndpoint(rawBaseUrl, ano, uf) {
  const cleaned = rawBaseUrl.trim().replace(/\/+$/, "");
  const targetUrl = new URL(`${cleaned}/${ano}`);

  // BrasilAPI expõe o endpoint em /api/feriados/v1/{ano}; normaliza caso a env venha sem /api
  if (
    targetUrl.hostname.toLowerCase() === "brasilapi.com.br" &&
    targetUrl.pathname.startsWith("/feriados/")
  ) {
    targetUrl.pathname = `/api${targetUrl.pathname}`;
  }

  if (uf) {
    targetUrl.searchParams.set("uf", uf);
  }

  return targetUrl.toString();
}

function normalizeFeriadoItem(item) {
  if (!item || typeof item !== "object") return null;

  const dateRaw = item.date ?? item.data ?? "";
  const date = typeof dateRaw === "string" ? dateRaw.trim().slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const nameRaw = item.name ?? item.nome ?? "";
  const name = typeof nameRaw === "string" ? nameRaw.trim() : "";
  if (!name) return null;

  const typeRaw = item.type ?? item.tipo ?? "national";
  const type = typeof typeRaw === "string" ? typeRaw.trim().toLowerCase() : "national";

  const stateRaw = item.state ?? item.uf ?? "";
  const state = typeof stateRaw === "string" ? stateRaw.trim().toUpperCase() : "";

  const weekdayRaw = item.weekday ?? "";
  const weekday = typeof weekdayRaw === "string" ? weekdayRaw.trim() : "";

  return {
    date,
    name,
    type,
    ...(state ? { state } : {}),
    ...(weekday ? { weekday } : {}),
  };
}

// GET /api/localizacao/feriados?ano=2026&uf=sp -> Lista feriados do ano via BUSCA_FERIADOS_URL/{ano}?uf={UF}
export async function GET(request) {
  try {
    const sessionAuth = await requireApiSession(request);
    if (!sessionAuth.ok) return sessionAuth.response;

    const baseUrl = process.env.BUSCA_FERIADOS_URL?.trim();
    if (!baseUrl) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de busca de feriados não está configurado no servidor.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = request.nextUrl;
    const anoParam = searchParams.get("ano");
    const ano = anoParam ? Number(String(anoParam).trim()) : new Date().getFullYear();

    if (!Number.isInteger(ano) || ano < 1900 || ano > 2199) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe um ano válido entre 1900 e 2199.",
        },
        { status: 400 }
      );
    }

    const ufParam = searchParams.get("uf");
    const uf = normalizeUf(ufParam !== null ? ufParam : "sp");
    if (!uf) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe uma UF brasileira válida (ex.: SP, RJ, MG).",
        },
        { status: 400 }
      );
    }

    const cacheKey = `${ano}:${uf}`;
    const now = Date.now();
    const cached = feriadosCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return NextResponse.json(cached.payload);
    }
    if (cached) feriadosCache.delete(cacheKey);

    const endpoint = buildFeriadosEndpoint(baseUrl, ano, uf);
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
            "Não foi possível consultar os feriados para o ano informado.",
        },
        { status: 502 }
      );
    }

    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.feriados)
      ? data.feriados
      : Array.isArray(data?.holidays)
      ? data.holidays
      : [];

    const dedupMap = new Map();
    for (const raw of rawList) {
      const normalized = normalizeFeriadoItem(raw);
      if (!normalized) continue;
      const key = `${normalized.date}::${normalized.name.toLowerCase()}`;
      if (!dedupMap.has(key)) {
        dedupMap.set(key, normalized);
      }
    }

    const feriados = Array.from(dedupMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const payload = {
      ano,
      uf,
      feriados,
      total: feriados.length,
    };

    if (feriadosCache.size >= FERIADOS_CACHE_MAX_ENTRIES) {
      for (const [k, v] of feriadosCache) {
        if (v.expiresAt <= now) feriadosCache.delete(k);
      }
      if (feriadosCache.size >= FERIADOS_CACHE_MAX_ENTRIES) {
        feriadosCache.clear();
      }
    }

    feriadosCache.set(cacheKey, {
      payload,
      expiresAt: now + FERIADOS_CACHE_TTL_MS,
    });

    return NextResponse.json(payload);
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("[LOCALIZACAO_FERIADOS_GET]", error?.code || error?.message);

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao consultar os feriados do ano."
          : "Erro ao consultar a lista de feriados.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
