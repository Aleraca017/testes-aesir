import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { adminDb, Timestamp } from "@/lib/firebase";
import { BRASIL_UFS } from "@/constants/brasil-ufs";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BATCH_IMPORT = 500;

function normalizeText(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();
}

const UF_BY_NORMALIZED_NAME = new Map(
  BRASIL_UFS.flatMap((uf) => [
    [normalizeText(uf.value), uf.value],
    [normalizeText(uf.nome), uf.value],
  ])
);

function decodeEstadoToUf(rawEstado) {
  if (typeof rawEstado !== "string") return "";
  const trimmed = rawEstado.trim();
  if (!trimmed) return "";
  const normalized = normalizeText(trimmed);
  return UF_BY_NORMALIZED_NAME.get(normalized) || trimmed;
}

function isValidIsoDateParam(value) {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function toSafeString(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function toSafeInt(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  const parsed = Number.parseInt(String(value ?? "").trim(), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function toIsoDateString(value) {
  if (!value) return null;
  const dt = new Date(value);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

function mapSci2Inquiry(item) {
  const numeroSindicancia = toSafeInt(item?.numeroSindicancia);
  const estadoOriginal = toSafeString(item?.estado);

  return {
    dataSindicancia: toIsoDateString(item?.dataSindicancia),
    criadorSindicancia: toSafeString(item?.criadorSindicancia),
    numeroSindicancia,
    descricaoSindicancia: toSafeString(item?.descricaoSindicancia),
    nomeCliente: toSafeString(item?.nomeCliente),
    cliId: toSafeInt(item?.cliId ?? item?.sci2CliId),
    nomeAnalista: toSafeString(item?.nomeAnalista),
    nomeTipoSindicancia: toSafeString(item?.nomeTipoSindicancia),
    nomeTipoVeiculo: toSafeString(item?.nomeTipoVeiculo),
    placa: toSafeString(item?.placa).toUpperCase(),
    cidade: toSafeString(item?.cidade),
    estado: decodeEstadoToUf(estadoOriginal),
    estadoOriginal,
    status: toSafeString(item?.nomeEstadoSindicancia),
    statusParecer: toSafeString(item?.nomeParecer),
    statusCampo: toSafeString(item?.nomeProgressoCampo),
    nomeModalidade: toSafeString(item?.nomeModalidade),
  };
}

async function findExistingNumeros(numeros) {
  const existing = new Set();
  if (!adminDb || numeros.length === 0) return existing;

  const unique = Array.from(new Set(numeros.filter((n) => Number.isInteger(n))));
  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    const snap = await adminDb
      .collection("sindicancias")
      .where("numeroSindicancia", "in", chunk)
      .select("numeroSindicancia")
      .get();

    for (const doc of snap.docs) {
      const num = doc.data()?.numeroSindicancia;
      if (Number.isInteger(num)) existing.add(num);
    }
  }

  return existing;
}

// GET /api/inteligencia/sindicancia/integracao?startDate=yyyy-MM-dd&endDate=yyyy-MM-dd
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: "inteligencia-sindicancia-integracao",
      request,
    });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate")?.trim() || "";
    const endDate = searchParams.get("endDate")?.trim() || "";

    if (!isValidIsoDateParam(startDate) || !isValidIsoDateParam(endDate)) {
      return NextResponse.json(
        {
          code: "INVALID_PARAMS",
          error: "Informe startDate e endDate válidos no formato yyyy-MM-dd.",
        },
        { status: 400 }
      );
    }

    if (startDate > endDate) {
      return NextResponse.json(
        {
          code: "INVALID_RANGE",
          error: "A data inicial não pode ser maior que a data final.",
        },
        { status: 400 }
      );
    }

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

    const url = new URL(`${baseUrl}/inquiry/list/json`);
    url.searchParams.set("startDate", startDate);
    url.searchParams.set("endDate", endDate);

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "x-api-key": apiKey,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return NextResponse.json(
        {
          code: "UPSTREAM_ERROR",
          error:
            data?.message ||
            data?.error ||
            "A API SCI2 retornou um erro ao consultar as sindicâncias.",
        },
        { status: 502 }
      );
    }

    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.results)
      ? data.results
      : Array.isArray(data?.items)
      ? data.items
      : [];

    const mapped = rawList.map(mapSci2Inquiry);
    const existingNumeros = await findExistingNumeros(
      mapped.map((item) => item.numeroSindicancia)
    );

    const sindicancias = mapped.map((item, index) => ({
      ...item,
      _key:
        item.numeroSindicancia !== null
          ? `num-${item.numeroSindicancia}-${index}`
          : `idx-${index}`,
      jaImportada:
        item.numeroSindicancia !== null &&
        existingNumeros.has(item.numeroSindicancia),
    }));

    return NextResponse.json({
      sindicancias,
      total: sindicancias.length,
      startDate,
      endDate,
    });
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error(
      "[SINDICANCIA_INTEGRACAO_SCI2_GET]",
      error?.code || error?.message
    );

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        error: isTimeout
          ? "Tempo limite excedido ao consultar a API SCI2."
          : "Não foi possível consultar as sindicâncias na API SCI2.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}

// POST /api/inteligencia/sindicancia/integracao -> Salva sindicâncias confirmadas no Firestore
export async function POST(request) {
  try {
    const auth = await authorize({
      rota: "inteligencia-sindicancia-integracao",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Banco de dados indisponível no servidor.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    const items = Array.isArray(body?.sindicancias) ? body.sindicancias : null;

    if (!items || items.length === 0) {
      return NextResponse.json(
        {
          code: "INVALID_BODY",
          error: "Nenhuma sindicância foi enviada para importação.",
        },
        { status: 400 }
      );
    }

    if (items.length > MAX_BATCH_IMPORT) {
      return NextResponse.json(
        {
          code: "BATCH_LIMIT_EXCEEDED",
          error: `Limite máximo de ${MAX_BATCH_IMPORT} sindicâncias por importação.`,
        },
        { status: 400 }
      );
    }

    const uploadTimestamp = Timestamp.now();
    const normalizedItems = [];
    for (const raw of items) {
      const numeroSindicancia = toSafeInt(raw?.numeroSindicancia);
      if (numeroSindicancia === null) {
        return NextResponse.json(
          {
            code: "INVALID_ITEM",
            error: "Todas as sindicâncias precisam ter um numeroSindicancia inteiro válido.",
          },
          { status: 400 }
        );
      }

      const dataIso = toIsoDateString(raw?.dataSindicancia);
      if (!dataIso) {
        return NextResponse.json(
          {
            code: "INVALID_ITEM",
            error: `Sindicância #${numeroSindicancia} possui dataSindicancia inválida.`,
          },
          { status: 400 }
        );
      }

      normalizedItems.push({
        dataSindicancia: Timestamp.fromDate(new Date(dataIso)),
        criadorSindicancia: toSafeString(raw?.criadorSindicancia),
        numeroSindicancia,
        descricaoSindicancia: toSafeString(raw?.descricaoSindicancia),
        nomeCliente: toSafeString(raw?.nomeCliente),
        clienteId: toSafeInt(raw?.cliId ?? raw?.clienteId ?? raw?.sci2CliId),
        nomeAnalista: toSafeString(raw?.nomeAnalista),
        nomeTipoSindicancia: toSafeString(raw?.nomeTipoSindicancia),
        nomeTipoVeiculo: toSafeString(raw?.nomeTipoVeiculo),
        placa: toSafeString(raw?.placa).toUpperCase(),
        cidade: toSafeString(raw?.cidade),
        estado: decodeEstadoToUf(toSafeString(raw?.estado)),
        status: "pendente",
        atualizadoEm: uploadTimestamp,
        statusParecer: toSafeString(raw?.statusParecer ?? raw?.nomeParecer),
        statusCampo: toSafeString(raw?.statusCampo ?? raw?.nomeProgressoCampo),
        nomeModalidade: toSafeString(raw?.nomeModalidade),
        historico: [
          {
            alteradoPor: "SCi2",
            data: uploadTimestamp,
            status: "Pendente",
          },
        ],
      });
    }

    const existingNumeros = await findExistingNumeros(
      normalizedItems.map((item) => item.numeroSindicancia)
    );

    const seenInPayload = new Set();
    const toInsert = [];
    let duplicadas = 0;

    for (const item of normalizedItems) {
      if (
        existingNumeros.has(item.numeroSindicancia) ||
        seenInPayload.has(item.numeroSindicancia)
      ) {
        duplicadas += 1;
        continue;
      }
      seenInPayload.add(item.numeroSindicancia);
      toInsert.push(item);
    }

    if (toInsert.length > 0) {
      const batch = adminDb.batch();
      const collectionRef = adminDb.collection("sindicancias");
      for (const payload of toInsert) {
        const docRef = collectionRef.doc();
        batch.set(docRef, payload);
      }
      await batch.commit();
    }

    return NextResponse.json({
      importadas: toInsert.length,
      duplicadas,
      numerosImportados: toInsert.map((item) => item.numeroSindicancia),
    });
  } catch (error) {
    console.error(
      "[SINDICANCIA_INTEGRACAO_SCI2_POST]",
      error?.code || error?.message
    );

    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar as sindicâncias no banco de dados.",
      },
      { status: 500 }
    );
  }
}
