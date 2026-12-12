import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { getRequiredRoutePermission } from "@/lib/access";
import { adminDb, FieldValue } from "@/lib/firebase";

const COLLECTION_NAME = "config_sindicancias";
const DOC_ID = "opcoes";
const MAX_PRAZO_DIAS = 36500;

const ARRAY_FIELDS = [
  "tipoEvento",
  "modalidade",
  "tipoVeiculo",
  "marcaVeiculo",
];

function sanitizeStringArray(value, { uppercase = false } = {}) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const formatted = uppercase ? trimmed.toLocaleUpperCase("pt-BR") : trimmed;
    const key = formatted.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(formatted);
  }

  return result;
}

function sanitizeModeloPorMarca(value, marcas, { uppercase = false } = {}) {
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

    const modelos = sanitizeStringArray(rawModelos, { uppercase });
    if (modelos.length > 0) {
      result[canonicalMarca] = modelos;
    }
  }

  return result;
}

function buildConfigPayload(data = {}, { uppercase = false } = {}) {
  const payload = {};
  for (const field of ARRAY_FIELDS) {
    payload[field] = sanitizeStringArray(data?.[field], { uppercase });
  }
  payload.modeloVeiculo = sanitizeModeloPorMarca(
    data?.modeloVeiculo,
    payload.marcaVeiculo,
    { uppercase }
  );
  return payload;
}

function sanitizePrazoRead(value) {
  if (value === null || value === undefined || value === "") return null;
  const num =
    typeof value === "number" && Number.isFinite(value)
      ? Math.trunc(value)
      : Number.parseInt(String(value).trim(), 10);
  if (!Number.isInteger(num) || num < 0 || num > MAX_PRAZO_DIAS) return null;
  return num;
}

function parsePrazoInput(value) {
  if (value === null || value === undefined || value === "") {
    return { valid: true, value: null };
  }

  let parsed = NaN;
  if (typeof value === "number") {
    if (Number.isInteger(value)) parsed = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      parsed = Number.parseInt(trimmed, 10);
    }
  }

  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_PRAZO_DIAS) {
    return { valid: false, value: null };
  }

  return { valid: true, value: parsed };
}

function getRoutePermission() {
  return (
    getRequiredRoutePermission("/inteligencia/sindicancia/configuracao") ||
    "inteligencia-sindicancia"
  );
}

// GET /api/inteligencia/sindicancia/configuracao -> Lê o documento único de opções
// Com ?scope=clientes, retorna sob demanda apenas os clientes com sindicância contratada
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

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");

    if (scope === "clientes") {
      const clientesSnap = await adminDb
        .collection("clientes")
        .where("modulosContratados.sindicancias.ativo", "==", true)
        .select(
          "nome",
          "corSistema",
          "modulosContratados",
          "sci2_cliId",
          "sci2_cliNome"
        )
        .get();

      const clientes = [];
      clientesSnap.forEach((doc) => {
        const data = doc.data() || {};
        clientes.push({
          id: doc.id,
          nome: typeof data.nome === "string" ? data.nome : "",
          corSistema:
            typeof data.corSistema === "string" && data.corSistema.trim()
              ? data.corSistema.trim()
              : "#3b82f6",
          sci2_cliId: Number.isInteger(data.sci2_cliId) ? data.sci2_cliId : null,
          sci2_cliNome:
            typeof data.sci2_cliNome === "string" ? data.sci2_cliNome : "",
          prazo: sanitizePrazoRead(data?.modulosContratados?.sindicancias?.prazo),
        });
      });

      clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return NextResponse.json({ clientes });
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

// PUT /api/inteligencia/sindicancia/configuracao -> Atualiza opções e/ou prazos por cliente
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
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { code: "INVALID_BODY", error: "Payload inválido." },
        { status: 400 }
      );
    }

    const hasExplicitConfig =
      body.config && typeof body.config === "object" && !Array.isArray(body.config);
    const hasLegacyConfig =
      !hasExplicitConfig &&
      (ARRAY_FIELDS.some((field) => field in body) || "modeloVeiculo" in body);
    const hasConfigPayload = hasExplicitConfig || hasLegacyConfig;

    const hasClientesPrazos =
      body.clientesPrazos !== undefined && body.clientesPrazos !== null;

    if (
      hasClientesPrazos &&
      (typeof body.clientesPrazos !== "object" ||
        Array.isArray(body.clientesPrazos))
    ) {
      return NextResponse.json(
        {
          code: "INVALID_BODY",
          error: "Formato inválido para prazos de clientes.",
        },
        { status: 400 }
      );
    }

    if (!hasConfigPayload && !hasClientesPrazos) {
      return NextResponse.json(
        { code: "INVALID_BODY", error: "Nenhuma alteração enviada." },
        { status: 400 }
      );
    }

    const prazosEntries = [];
    if (hasClientesPrazos) {
      for (const [rawId, rawPrazo] of Object.entries(body.clientesPrazos)) {
        const clienteId = typeof rawId === "string" ? rawId.trim() : "";
        if (!clienteId) continue;

        const parsed = parsePrazoInput(rawPrazo);
        if (!parsed.valid) {
          return NextResponse.json(
            {
              code: "INVALID_PRAZO",
              error: `Prazo inválido informado para o cliente. Utilize um número inteiro de 0 a ${MAX_PRAZO_DIAS} dias.`,
            },
            { status: 400 }
          );
        }

        prazosEntries.push({ clienteId, prazo: parsed.value });
      }
    }

    let savedConfig = null;
    if (hasConfigPayload) {
      const source = hasExplicitConfig ? body.config : body;
      savedConfig = buildConfigPayload(source, { uppercase: true });

      await adminDb
        .collection(COLLECTION_NAME)
        .doc(DOC_ID)
        .set(
          {
            ...savedConfig,
            andamento: FieldValue.delete(),
            andamentoCampo: FieldValue.delete(),
            updatedAt: FieldValue.serverTimestamp(),
            updatedByUid: auth.access.uid,
          },
          { merge: true }
        );
    }

    let updatedPrazos = null;
    if (prazosEntries.length > 0) {
      const refs = prazosEntries.map((item) =>
        adminDb.collection("clientes").doc(item.clienteId)
      );
      const snapshots = await adminDb.getAll(...refs);
      const prazoById = new Map(
        prazosEntries.map((item) => [item.clienteId, item.prazo])
      );

      const updates = [];
      updatedPrazos = {};

      for (const snap of snapshots) {
        if (!snap.exists) continue;
        const data = snap.data() || {};
        if (data?.modulosContratados?.sindicancias?.ativo !== true) continue;

        const prazo = prazoById.get(snap.id);
        updates.push({ ref: snap.ref, prazo });
        updatedPrazos[snap.id] = prazo;
      }

      for (let i = 0; i < updates.length; i += 450) {
        const chunk = updates.slice(i, i + 450);
        const batch = adminDb.batch();
        for (const item of chunk) {
          batch.update(item.ref, {
            "modulosContratados.sindicancias.prazo":
              item.prazo === null ? FieldValue.delete() : item.prazo,
            atualizadoEm: FieldValue.serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }

    return NextResponse.json({
      ok: true,
      ...(savedConfig ? { config: savedConfig } : {}),
      ...(updatedPrazos ? { updatedPrazos } : {}),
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
