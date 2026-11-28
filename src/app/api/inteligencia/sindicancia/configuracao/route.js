import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { getRequiredRoutePermission } from "@/lib/access";
import { adminDb, FieldValue } from "@/lib/firebase";

const COLLECTION_NAME = "config_sindicancias";
const DOC_ID = "opcoes";

const ARRAY_FIELDS = [
  "tipoEvento",
  "andamentoCampo",
  "modalidade",
  "tipoVeiculo",
  "marcaVeiculo",
];

function sanitizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

function sanitizeModeloPorMarca(value, marcas) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  const marcaByLower = new Map(
    marcas.map((m) => [m.toLocaleLowerCase("pt-BR"), m])
  );
  const result = {};

  for (const [rawMarca, rawModelos] of Object.entries(value)) {
    const trimmedMarca = typeof rawMarca === "string" ? rawMarca.trim() : "";
    if (!trimmedMarca) continue;

    const canonicalMarca =
      marcaByLower.get(trimmedMarca.toLocaleLowerCase("pt-BR")) || trimmedMarca;

    if (!marcaByLower.has(canonicalMarca.toLocaleLowerCase("pt-BR"))) {
      continue;
    }

    const modelos = sanitizeStringArray(rawModelos);
    if (modelos.length > 0) {
      result[canonicalMarca] = modelos;
    }
  }

  return result;
}

function buildConfigPayload(data = {}) {
  const payload = {};
  for (const field of ARRAY_FIELDS) {
    payload[field] = sanitizeStringArray(data?.[field]);
  }
  payload.modeloVeiculo = sanitizeModeloPorMarca(
    data?.modeloVeiculo,
    payload.marcaVeiculo
  );
  return payload;
}

function getRoutePermission() {
  return (
    getRequiredRoutePermission("/inteligencia/sindicancia/configuracao") ||
    "inteligencia-sindicancia"
  );
}

// GET /api/inteligencia/sindicancia/configuracao -> Lê o documento único de opções
export async function GET(request) {
  try {
    const auth = await authorize({ rota: getRoutePermission(), request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const snap = await adminDb.collection(COLLECTION_NAME).doc(DOC_ID).get();
    const data = snap.exists ? snap.data() : {};
    const config = buildConfigPayload(data);

    const updatedAt =
      data?.updatedAt && typeof data.updatedAt.toDate === "function"
        ? data.updatedAt.toDate().toISOString()
        : null;

    return NextResponse.json({
      config,
      exists: snap.exists,
      updatedAt,
    });
  } catch (error) {
    console.error(
      "[SINDICANCIA_CONFIG_GET]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar as configurações de sindicância.",
      },
      { status: 500 }
    );
  }
}

// PUT /api/inteligencia/sindicancia/configuracao -> Atualiza os campos no documento único
export async function PUT(request) {
  try {
    const auth = await authorize({ rota: getRoutePermission(), request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { code: "INVALID_BODY", error: "Payload inválido." },
        { status: 400 }
      );
    }

    const source =
      body.config && typeof body.config === "object" ? body.config : body;

    const config = buildConfigPayload(source);

    await adminDb
      .collection(COLLECTION_NAME)
      .doc(DOC_ID)
      .set(
        {
          ...config,
          updatedAt: FieldValue.serverTimestamp(),
          updatedByUid: auth.access.uid,
        },
        { merge: true }
      );

    return NextResponse.json({
      ok: true,
      config,
    });
  } catch (error) {
    console.error(
      "[SINDICANCIA_CONFIG_PUT]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar as configurações de sindicância.",
      },
      { status: 500 }
    );
  }
}
