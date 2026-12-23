import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { adminDb } from "@/lib/firebase";
import { BRASIL_UF_SET, normalizeUf } from "@/constants/brasil-ufs";
import { toPositiveInt, toTrimmedString } from "@/lib/sindicancia-nova";

const ROTA_PERMISSAO = "inteligencia-sindicancia-nova";
const SCI2_TIMEOUT_MS = 20_000;
const MARCAS_TIMEOUT_MS = 15_000;

const DROPDOWN_CACHE_TTL_MS = 5 * 60 * 1000;
const CIDADES_CACHE_TTL_MS = 60 * 60 * 1000;
const MARCAS_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

const MARCA_CODE_RE = /^[A-Za-z0-9._-]{1,40}$/;

const staticDropdownCache = new Map();
const cidadesCache = new Map();
const modelosCache = new Map();
let marcasCache = null;

function extractRawArray(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.models)) return data.models;
  if (Array.isArray(data?.modelos)) return data.modelos;
  if (Array.isArray(data?.brands)) return data.brands;
  if (Array.isArray(data?.marcas)) return data.marcas;
  return [];
}

function getSci2Config() {
  const baseUrl = process.env.SCI2_BASE_URL_APISCI2?.trim()?.replace(/\/+$/, "");
  const apiKey = process.env.ALEXANDRE_KEY?.trim();
  return { baseUrl, apiKey };
}

function getMarcasBaseUrl() {
  return process.env.BUSCA_MARCAS_URL?.trim()?.replace(/\/+$/, "") || "";
}

async function fetchSci2Dropdown(path) {
  const { baseUrl, apiKey } = getSci2Config();
  if (!baseUrl || !apiKey) {
    const err = new Error("Integração com a API SCI2 não está configurada no servidor.");
    err.status = 503;
    err.code = "SERVER_ERROR";
    throw err;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: "GET",
    headers: {
      "x-api-key": apiKey,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(SCI2_TIMEOUT_MS),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(
      data?.message ||
        data?.error ||
        `A API SCI2 retornou erro (${response.status}) ao consultar ${path}.`
    );
    err.status = 502;
    err.code = "UPSTREAM_ERROR";
    throw err;
  }

  return extractRawArray(data);
}

async function loadClientesVinculadosSci2() {
  if (!adminDb) {
    const err = new Error("Banco de dados indisponível.");
    err.status = 503;
    err.code = "SERVER_ERROR";
    throw err;
  }

  const snap = await adminDb
    .collection("clientes")
    .where("sci2_cliId", ">", 0)
    .select("nome", "corSistema", "sci2_cliId", "sci2_cliNome")
    .get();

  const seen = new Set();
  const list = [];

  snap.forEach((doc) => {
    const data = doc.data() || {};
    const cliId = toPositiveInt(data.sci2_cliId);
    const nome = toTrimmedString(data.nome || data.sci2_cliNome || "");
    if (cliId === null || !nome || seen.has(cliId)) return;
    seen.add(cliId);
    list.push({
      value: cliId,
      label: nome,
      corSistema:
        typeof data.corSistema === "string" && data.corSistema.trim()
          ? data.corSistema.trim()
          : "#3b82f6",
    });
  });

  return list.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

function normalizeValueLabelList(rawList) {
  const seen = new Set();
  const list = [];

  for (const item of rawList) {
    const value = toPositiveInt(item?.value ?? item?.id);
    const label = toTrimmedString(
      item?.label ?? item?.valeu ?? item?.nome ?? item?.name ?? ""
    );
    if (value === null || !label || seen.has(value)) continue;
    seen.add(value);
    list.push({ value, label });
  }

  return list.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

function normalizeEstadosList(rawList) {
  const seen = new Set();
  const list = [];

  for (const item of rawList) {
    const value = toPositiveInt(item?.value ?? item?.id);
    const ufRaw = toTrimmedString(
      item?.uf ?? item?.ufeSg ?? item?.sigla ?? ""
    ).toUpperCase();
    const uf = BRASIL_UF_SET.has(ufRaw) ? ufRaw : ufRaw;
    const label = toTrimmedString(
      item?.label ?? item?.valeu ?? item?.nome ?? item?.name ?? uf
    );

    if (value === null || !label || !uf || seen.has(value)) continue;
    seen.add(value);
    list.push({ value, label, uf });
  }

  return list.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

function normalizeCodeNameList(rawList) {
  const seen = new Set();
  const list = [];

  for (const item of rawList) {
    const codeRaw = item?.code ?? item?.codigo ?? item?.id ?? "";
    const code =
      typeof codeRaw === "number" && Number.isFinite(codeRaw)
        ? String(codeRaw)
        : toTrimmedString(String(codeRaw ?? ""));
    const name = toTrimmedString(item?.name ?? item?.nome ?? item?.label ?? "");

    if (!code || !name) continue;
    const key = `${code}::${name.toLocaleLowerCase("pt-BR")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ code, name });
  }

  return list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

async function loadCachedStaticDropdown(cacheKey, path, normalizer, forceRefresh) {
  const now = Date.now();
  if (!forceRefresh) {
    const cached = staticDropdownCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }
    if (cached) staticDropdownCache.delete(cacheKey);
  }

  const rawList = await fetchSci2Dropdown(path);
  const normalized = normalizer(rawList);
  staticDropdownCache.set(cacheKey, {
    data: normalized,
    expiresAt: now + DROPDOWN_CACHE_TTL_MS,
  });
  return normalized;
}

// GET /api/inteligencia/sindicancia/nova/apoio
// - ?scope=base (padrão): clientes (/cliente/dropdown sempre atualizado), tiposEvento, tiposVeiculo, modalidades, estados
// - ?scope=cidades&uf=SP: cidades do SCI2 (/ceplocalidade/dropdown/:ufeSg)
// - ?scope=marcas: marcas via BUSCA_MARCAS_URL
// - ?scope=modelos&marcaCode=21: modelos via BUSCA_MARCAS_URL/:code/models
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: ROTA_PERMISSAO,
      request,
    });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const scope = (searchParams.get("scope") || "base").trim().toLowerCase();
    const forceRefresh = searchParams.get("refresh") === "1";

    if (scope === "cidades") {
      const uf = normalizeUf(searchParams.get("uf") || "");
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
      if (!forceRefresh) {
        const cached = cidadesCache.get(uf);
        if (cached && cached.expiresAt > now) {
          return NextResponse.json(cached.payload);
        }
        if (cached) cidadesCache.delete(uf);
      }

      const rawList = await fetchSci2Dropdown(
        `/ceplocalidade/dropdown/${encodeURIComponent(uf)}`
      );
      const cidades = normalizeValueLabelList(rawList);
      const payload = { uf, cidades, total: cidades.length };

      cidadesCache.set(uf, {
        payload,
        expiresAt: now + CIDADES_CACHE_TTL_MS,
      });

      return NextResponse.json(payload);
    }

    if (scope === "marcas") {
      const baseUrl = getMarcasBaseUrl();
      if (!baseUrl) {
        return NextResponse.json(
          {
            code: "SERVER_ERROR",
            error: "Serviço de busca de marcas não está configurado no servidor.",
          },
          { status: 503 }
        );
      }

      const now = Date.now();
      if (!forceRefresh && marcasCache && marcasCache.expiresAt > now) {
        return NextResponse.json(marcasCache.payload);
      }

      const response = await fetch(baseUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(MARCAS_TIMEOUT_MS),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return NextResponse.json(
          {
            code: "UPSTREAM_ERROR",
            error:
              data?.message ||
              data?.error ||
              "Não foi possível consultar as marcas de veículos.",
          },
          { status: 502 }
        );
      }

      const marcas = normalizeCodeNameList(extractRawArray(data));
      const payload = { marcas, total: marcas.length };

      marcasCache = {
        payload,
        expiresAt: now + MARCAS_CACHE_TTL_MS,
      };

      return NextResponse.json(payload);
    }

    if (scope === "modelos") {
      const baseUrl = getMarcasBaseUrl();
      if (!baseUrl) {
        return NextResponse.json(
          {
            code: "SERVER_ERROR",
            error: "Serviço de busca de modelos não está configurado no servidor.",
          },
          { status: 503 }
        );
      }

      const marcaCode = toTrimmedString(searchParams.get("marcaCode") || "");
      if (!marcaCode || !MARCA_CODE_RE.test(marcaCode)) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Informe um código de marca válido para consultar os modelos.",
          },
          { status: 400 }
        );
      }

      const now = Date.now();
      if (!forceRefresh) {
        const cached = modelosCache.get(marcaCode);
        if (cached && cached.expiresAt > now) {
          return NextResponse.json(cached.payload);
        }
        if (cached) modelosCache.delete(marcaCode);
      }

      const response = await fetch(
        `${baseUrl}/${encodeURIComponent(marcaCode)}/models`,
        {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(MARCAS_TIMEOUT_MS),
        }
      );

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return NextResponse.json(
          {
            code: "UPSTREAM_ERROR",
            error:
              data?.message ||
              data?.error ||
              "Não foi possível consultar os modelos para esta marca.",
          },
          { status: 502 }
        );
      }

      const modelos = normalizeCodeNameList(extractRawArray(data));
      const payload = { marcaCode, modelos, total: modelos.length };

      modelosCache.set(marcaCode, {
        payload,
        expiresAt: now + MARCAS_CACHE_TTL_MS,
      });

      return NextResponse.json(payload);
    }

    if (scope !== "base") {
      return NextResponse.json(
        {
          code: "INVALID_SCOPE",
          error: "Escopo de consulta inválido.",
        },
        { status: 400 }
      );
    }

    const { baseUrl, apiKey } = getSci2Config();
    if (!baseUrl || !apiKey) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Integração com a API SCI2 não está configurada no servidor.",
        },
        { status: 503 }
      );
    }

    const [
      clientesRes,
      tiposEventoRes,
      tiposVeiculoRes,
      modalidadesRes,
      estadosRes,
    ] = await Promise.allSettled([
      // Busca clientes cadastrados no banco que possuem sci2_cliId válido
      loadClientesVinculadosSci2(),
      loadCachedStaticDropdown(
        "tiposEvento",
        "/inquirytype/dropdown",
        normalizeValueLabelList,
        forceRefresh
      ),
      loadCachedStaticDropdown(
        "tiposVeiculo",
        "/veiculotipo/dropdown",
        normalizeValueLabelList,
        forceRefresh
      ),
      loadCachedStaticDropdown(
        "modalidades",
        "/inquirymodality/dropdown",
        normalizeValueLabelList,
        forceRefresh
      ),
      loadCachedStaticDropdown(
        "estados",
        "/estado/dropdown",
        normalizeEstadosList,
        forceRefresh
      ),
    ]);

    const erros = {};
    const unwrap = (res, key) => {
      if (res.status === "fulfilled") return res.value;
      erros[key] = res.reason?.message || "Falha ao consultar a API SCI2.";
      return [];
    };

    const clientes = unwrap(clientesRes, "clientes");
    const tiposEvento = unwrap(tiposEventoRes, "tiposEvento");
    const tiposVeiculo = unwrap(tiposVeiculoRes, "tiposVeiculo");
    const modalidades = unwrap(modalidadesRes, "modalidades");
    const estados = unwrap(estadosRes, "estados");

    if (Object.keys(erros).length === 5) {
      return NextResponse.json(
        {
          code: "UPSTREAM_ERROR",
          error:
            "Não foi possível carregar os dados de apoio da API SCI2 no momento.",
          erros,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      clientes,
      tiposEvento,
      tiposVeiculo,
      modalidades,
      estados,
      erros,
    });
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    const status = isTimeout ? 504 : error?.status || 500;

    console.error("[SINDICANCIA_NOVA_APOIO_GET]", error?.code || error?.message);

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : error?.code || "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao consultar os dados de apoio."
          : error?.message || "Erro interno ao consultar os dados de apoio.",
      },
      { status }
    );
  }
}
