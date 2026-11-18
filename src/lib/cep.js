import "server-only";
import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/authorize";

const BRASILAPI_CEP_V2_URL = "https://brasilapi.com.br/api/cep/v2";

function normalizeCoordValue(val) {
  if (val === undefined || val === null || val === "") return "";
  return String(val).trim();
}

/**
 * Consulta um CEP na BrasilAPI v2 (com coordenadas e códigos IBGE) no servidor.
 */
export async function fetchCepBrasilApi(rawCep) {
  const cep = String(rawCep ?? "").replace(/\D/g, "");
  if (cep.length !== 8) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      title: "CEP inválido",
      error: "Informe um CEP válido com 8 dígitos numéricos.",
    };
  }

  const response = await fetch(`${BRASILAPI_CEP_V2_URL}/${cep}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

  const data = await response.json().catch(() => null);

  if (response.status === 404) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      title: "CEP não encontrado",
      error: "Não foi possível localizar informações para o CEP informado.",
    };
  }

  if (!response.ok || !data) {
    return {
      ok: false,
      status: 502,
      code: "UPSTREAM_ERROR",
      title: "Falha na consulta de CEP",
      error:
        data?.message ||
        "O serviço externo de consulta de CEP não respondeu adequadamente.",
    };
  }

  return {
    ok: true,
    data: {
      cep: data.cep || cep,
      state: data.state || "",
      city: data.city || "",
      neighborhood: data.neighborhood || "",
      street: data.street || "",
      timezoneName: data.timezoneName || "",
      location: {
        type: data.location?.type || "Point",
        coordinates: {
          longitude: normalizeCoordValue(data.location?.coordinates?.longitude),
          latitude: normalizeCoordValue(data.location?.coordinates?.latitude),
        },
      },
      ibge: {
        city: data.ibge?.city ? String(data.ibge.city) : "",
        state: data.ibge?.state ? String(data.ibge.state) : "",
      },
    },
  };
}

/**
 * Handler HTTP para consulta de CEP exigindo sessão autenticada e Bearer token.
 */
export async function handleCepLookup(request, rawCep) {
  try {
    const sessionAuth = await requireApiSession(request);
    if (!sessionAuth.ok) return sessionAuth.response;

    const result = await fetchCepBrasilApi(rawCep);
    if (!result.ok) {
      return NextResponse.json(
        {
          code: result.code,
          title: result.title,
          error: result.error,
        },
        { status: result.status }
      );
    }

    return NextResponse.json(result.data);
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("[CEP_LOOKUP_GET]", error?.code || error?.message);

    return NextResponse.json(
      {
        code: isTimeout ? "GATEWAY_TIMEOUT" : "SERVER_ERROR",
        title: "Erro ao consultar CEP",
        error: isTimeout
          ? "Tempo limite excedido ao consultar o CEP no serviço externo."
          : "Não foi possível consultar o CEP no momento.",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
