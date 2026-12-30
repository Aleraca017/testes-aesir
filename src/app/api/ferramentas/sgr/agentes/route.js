import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { serializeGeoPoint } from "@/lib/geopoint";
import { extractAgenteRatingSummary } from "@/lib/agente-rating";
import { loadAllRatingConfigs } from "@/lib/agente-rating-server";

const COLLECTION_NAME = "agentes_campo";

function parseFiniteCoord(val) {
  if (val === null || val === undefined || val === "") return null;
  const num =
    typeof val === "number"
      ? val
      : Number(String(val).trim().replace(",", "."));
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

function parseSci2Id(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return null;
  }
  if (typeof rawValue === "number") {
    return Number.isFinite(rawValue) ? rawValue : null;
  }
  if (typeof rawValue === "string") {
    const trimmed = rawValue.trim();
    return trimmed ? trimmed : null;
  }
  return null;
}

async function handleGetAesirAgentes() {
  if (!adminDb) {
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Serviço de banco de dados indisponível no momento.",
      },
      { status: 503 }
    );
  }

  const [snap, ratingConfigs] = await Promise.all([
    adminDb.collection(COLLECTION_NAME).get(),
    loadAllRatingConfigs(),
  ]);
  const agentes = [];
  const ufsSet = new Set();
  const gruposSet = new Set();
  let comCoordenadas = 0;
  let ativos = 0;

  snap.forEach((doc) => {
    const data = doc.data() || {};
    const geo = serializeGeoPoint(data.localizacao);
    const lat = geo ? parseFiniteCoord(geo.latitude) : null;
    const lng = geo ? parseFiniteCoord(geo.longitude) : null;
    const coordsValid = hasUsableCoordinates(lat, lng);

    if (coordsValid) comCoordenadas += 1;
    const ativo = data.ativo !== false;
    if (ativo) ativos += 1;

    const uf = typeof data.uf === "string" ? data.uf.trim().toUpperCase() : "";
    const nomeGrupo =
      typeof data.nomeGrupo === "string" ? data.nomeGrupo.trim() : "";

    if (coordsValid && uf) ufsSet.add(uf);
    if (coordsValid && nomeGrupo) gruposSet.add(nomeGrupo);

    const telefoneRaw =
      typeof data.telefone === "number"
        ? data.telefone
        : Number.parseInt(String(data.telefone ?? "").replace(/\D/g, ""), 10);

    const rating = extractAgenteRatingSummary(data, ratingConfigs);

    agentes.push({
      id: doc.id,
      fonte: "agentes_aesir",
      nome: typeof data.nome === "string" ? data.nome.trim() : "",
      nomeGrupo,
      telefone: Number.isSafeInteger(telefoneRaw) ? telefoneRaw : 0,
      chavePix: typeof data.chavePix === "string" ? data.chavePix.trim() : "",
      cidade: typeof data.cidade === "string" ? data.cidade.trim() : "",
      uf,
      pais: typeof data.pais === "string" ? data.pais.trim() : "",
      observacoes:
        typeof data.observacoes === "string" ? data.observacoes.trim() : "",
      sci2Id: parseSci2Id(data.sci2Id),
      ativo,
      ratingTotal: rating.total,
      ratingQuantidade: rating.quantidade,
      rating,
      latitude: coordsValid ? lat : null,
      longitude: coordsValid ? lng : null,
    });
  });

  agentes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const sortAlpha = (set) =>
    Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));

  return NextResponse.json({
    fonte: "aesir",
    total: agentes.length,
    ativos,
    desabilitados: agentes.length - ativos,
    comCoordenadas,
    semCoordenadas: agentes.length - comCoordenadas,
    agentes: agentes.filter(
      (ag) => ag.latitude !== null && ag.longitude !== null
    ),
    filtrosDisponiveis: {
      ufs: sortAlpha(ufsSet),
      grupos: sortAlpha(gruposSet),
    },
  });
}

async function handleGetSci2Agentes() {
  const baseUrl = process.env.SCI2_BASE_URL_APISCI2?.trim()?.replace(
    /\/+$/,
    ""
  );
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
      { status: 502 }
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

  let comCoordenadas = 0;
  const agentes = [];

  rawList.forEach((item, idx) => {
    const lat = parseFiniteCoord(item?.parLat);
    const lng = parseFiniteCoord(item?.parLng);
    const coordsValid = hasUsableCoordinates(lat, lng);

    if (!coordsValid) return;
    comCoordenadas += 1;

    agentes.push({
      id:
        item?.value !== undefined && item?.value !== null
          ? `sci2-${String(item.value)}`
          : `sci2-${idx}`,
      fonte: "agentes_sci2",
      value: item?.value ?? null,
      nome: typeof item?.label === "string" ? item.label.trim() : "",
      usuAgente: Number(item?.usuAgente) === 1,
      ativo: Number(item?.usuAtivo) === 1,
      usuGuincho: Number(item?.usuGuincho) === 1,
      latitude: lat,
      longitude: lng,
    });
  });

  agentes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return NextResponse.json({
    fonte: "sci2",
    total: rawList.length,
    comCoordenadas,
    semCoordenadas: rawList.length - comCoordenadas,
    agentes,
  });
}

// GET /api/ferramentas/sgr/agentes?fonte=aesir|sci2
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "ferramentas-sgr", request });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const fonte = (searchParams.get("fonte") || "aesir").toLowerCase();

    if (fonte === "sci2") {
      return await handleGetSci2Agentes();
    }

    return await handleGetAesirAgentes();
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("[SGR_AGENTES_GET]", error?.code || error?.message);

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao consultar os agentes."
          : "Erro ao consultar agentes para o mapa SGR.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
