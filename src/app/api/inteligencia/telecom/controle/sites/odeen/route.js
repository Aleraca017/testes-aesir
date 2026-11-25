import { NextResponse } from "next/server";
import { adminDb, GeoPoint, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { parseCoordinateNumber, serializeGeoPoint } from "@/lib/geopoint";
import { normalizeUf } from "@/constants/brasil-ufs";

const COLLECTION_NAME = "sites_odeen";

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function parseTimestampOrNow(raw) {
  if (raw && typeof raw === "string") {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return Timestamp.fromDate(parsed);
    }
  }
  return Timestamp.now();
}

function parseIntOrDefault(raw, fallback = 1) {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.trunc(raw);
  }
  const parsed = Number.parseInt(String(raw ?? "").trim(), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sanitizeInfraestrutura(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    bateriaEstacionaria: Boolean(src.bateriaEstacionaria),
    fibraOtica: Boolean(src.fibraOtica),
    "4g": Boolean(src["4g"]),
    tagMunin: Boolean(src.tagMunin),
    suportePistaoMenor: Boolean(src.suportePistaoMenor),
  };
}

function serializeDispositivos(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result = {};

  for (const [nome, item] of Object.entries(raw)) {
    const key = String(nome || "").trim();
    if (!key || !item || typeof item !== "object") continue;

    result[key] = {
      criadoEm: serializeTimestamp(item.criadoEm),
      ativo: item.ativo !== false,
      tipo: typeof item.tipo === "string" ? item.tipo : "",
      quantidade: parseIntOrDefault(item.quantidade, 1),
    };
  }

  return result;
}

function buildDispositivosForWrite(raw, existingDispositivos = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result = {};

  for (const [nome, item] of Object.entries(raw)) {
    const key = String(nome || "").trim();
    if (!key || !item || typeof item !== "object") continue;

    const existing = existingDispositivos?.[key];
    const quantidade = Math.max(0, parseIntOrDefault(item.quantidade, 1));

    result[key] = {
      criadoEm: existing?.criadoEm
        ? existing.criadoEm
        : parseTimestampOrNow(item.criadoEm),
      ativo: item.ativo !== false,
      tipo: typeof item.tipo === "string" ? item.tipo.trim() : "",
      quantidade,
    };
  }

  return result;
}

const EQUIPAMENTOS_PROTEGIDOS_OPCOES = [
  "OLT",
  "SITE",
  "BIOSITE",
  "BATERIA",
  "AGREGADOR",
];

const TIPOS_PROTECAO_OPCOES = [
  "CP ZERO VISION",
  "MONINT",
  "MONINT II",
  "OLTP FLASH",
  "OLTP FULL",
  "TOWER PROTECTION",
];

function hasModuloProtection(modulosContratados) {
  if (!modulosContratados) return false;
  if (Array.isArray(modulosContratados)) {
    return modulosContratados.some(
      (item) =>
        typeof item === "string" && item.trim().toLowerCase() === "protection"
    );
  }
  if (typeof modulosContratados === "object") {
    for (const [key, value] of Object.entries(modulosContratados)) {
      if (key.trim().toLowerCase() !== "protection") continue;
      if (value === true) return true;
      if (value && typeof value === "object" && value.ativo === true) {
        return true;
      }
    }
  }
  return false;
}

function parseEquipamentosLista(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean)
      )
    );
  }
  if (typeof raw === "object") {
    if (Array.isArray(raw.equipamentos)) {
      return parseEquipamentosLista(raw.equipamentos);
    }
    if (typeof raw.equipamento === "string" && raw.equipamento.trim()) {
      return Array.from(
        new Set(
          raw.equipamento
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
    }
    const fromValues = [];
    for (const val of Object.values(raw)) {
      if (typeof val === "string" && val.trim()) {
        fromValues.push(val.trim());
      }
    }
    return Array.from(new Set(fromValues));
  }
  if (typeof raw === "string" && raw.trim()) {
    return Array.from(
      new Set(
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
  }
  return [];
}

function sanitizeEquipamentosProtegidos(raw) {
  const lista = parseEquipamentosLista(raw);
  return {
    equipamento: lista.join(", "),
    equipamentos: lista,
  };
}

function sanitizeSci2(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { kit: "", uid: "" };
  }
  return {
    kit: typeof raw.kit === "string" ? raw.kit.trim() : "",
    uid: typeof raw.uid === "string" ? raw.uid.trim() : "",
  };
}

function parseEnderecoLatLong(endereco) {
  const rawLatLong = endereco?.latlong;
  const rawLat =
    rawLatLong && typeof rawLatLong === "object"
      ? rawLatLong.latitude ?? rawLatLong._latitude
      : endereco?.latitude;
  const rawLng =
    rawLatLong && typeof rawLatLong === "object"
      ? rawLatLong.longitude ?? rawLatLong._longitude
      : endereco?.longitude;

  const latBlank =
    rawLat === undefined || rawLat === null || String(rawLat).trim() === "";
  const lngBlank =
    rawLng === undefined || rawLng === null || String(rawLng).trim() === "";

  if (latBlank && lngBlank) {
    return { ok: true, value: null };
  }

  if (latBlank || lngBlank) {
    return {
      ok: false,
      error: "Informe tanto a latitude quanto a longitude do endereço.",
    };
  }

  const latitude = parseCoordinateNumber(rawLat);
  const longitude = parseCoordinateNumber(rawLng);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return {
      ok: false,
      error: "Latitude inválida. Utilize um valor entre -90 e 90.",
    };
  }

  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {
      ok: false,
      error: "Longitude inválida. Utilize um valor entre -180 e 180.",
    };
  }

  return { ok: true, value: new GeoPoint(latitude, longitude) };
}

function parseValorEquipamentosCentavos(raw) {
  if (raw === undefined || raw === null || raw === "") return 0;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : 0;
  }
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function formatSiteResponse(id, data = {}) {
  const enderecoRaw =
    data.endereco && typeof data.endereco === "object" ? data.endereco : {};

  return {
    id,
    ativo: data.ativo !== false,
    nome: typeof data.nome === "string" ? data.nome : "",
    armario: typeof data.armario === "string" ? data.armario : "",
    msan: typeof data.msan === "string" ? data.msan : "",
    clienteId: typeof data.clienteId === "string" ? data.clienteId : "",
    clienteNome: typeof data.clienteNome === "string" ? data.clienteNome : "",
    criticidade: parseIntOrDefault(data.criticidade, 1),
    detentora: typeof data.detentora === "string" ? data.detentora : "",
    monitoramento:
      typeof data.monitoramento === "string" ? data.monitoramento : "",
    tipoProtecao:
      typeof data.tipoProtecao === "string" ? data.tipoProtecao : "",
    infraestrutura: sanitizeInfraestrutura(data.infraestrutura),
    dispositivos: serializeDispositivos(data.dispositivos),
    endereco: {
      extenso:
        typeof enderecoRaw.extenso === "string" ? enderecoRaw.extenso : "",
      uf: typeof enderecoRaw.uf === "string" ? enderecoRaw.uf : "",
      latlong: serializeGeoPoint(enderecoRaw.latlong),
    },
    equipamentosProtegidos: sanitizeEquipamentosProtegidos(
      data.equipamentosProtegidos
    ),
    valorEquipamentos: parseValorEquipamentosCentavos(data.valorEquipamentos),
    sci2: sanitizeSci2(data.sci2),
    criadoEm: serializeTimestamp(data.criadoEm),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
  };
}

function validateAndBuildSiteFields(body, existingData = null) {
  const nome = typeof body?.nome === "string" ? body.nome.trim() : "";
  if (!nome) {
    return {
      ok: false,
      title: "Nome obrigatório",
      error: "Informe o nome do site para continuar.",
    };
  }

  const latLongParsed = parseEnderecoLatLong(body?.endereco);
  if (!latLongParsed.ok) {
    return {
      ok: false,
      title: "Coordenadas inválidas",
      error: latLongParsed.error,
    };
  }

  const ufRaw = typeof body?.endereco?.uf === "string" ? body.endereco.uf : "";
  const uf = ufRaw.trim() ? normalizeUf(ufRaw) : "";
  if (ufRaw.trim() && !uf) {
    return {
      ok: false,
      title: "UF inválida",
      error: "Selecione uma UF válida.",
    };
  }

  const criticidade = Math.max(
    1,
    Math.min(10, parseIntOrDefault(body?.criticidade, 1))
  );

  const tipoProtecaoRaw =
    typeof body?.tipoProtecao === "string" ? body.tipoProtecao.trim() : "";
  if (tipoProtecaoRaw && !TIPOS_PROTECAO_OPCOES.includes(tipoProtecaoRaw)) {
    return {
      ok: false,
      title: "Tipo de proteção inválido",
      error: "Selecione um tipo de proteção válido.",
    };
  }

  const equipamentosSanitizados = sanitizeEquipamentosProtegidos(
    body?.equipamentosProtegidos
  );
  const equipamentoInvalido = equipamentosSanitizados.equipamentos.find(
    (eq) => !EQUIPAMENTOS_PROTEGIDOS_OPCOES.includes(eq)
  );
  if (equipamentoInvalido) {
    return {
      ok: false,
      title: "Equipamento protegido inválido",
      error: `Equipamento "${equipamentoInvalido}" não é uma opção válida.`,
    };
  }

  return {
    ok: true,
    fields: {
      ativo: body?.ativo !== false,
      nome,
      armario: typeof body?.armario === "string" ? body.armario.trim() : "",
      msan: typeof body?.msan === "string" ? body.msan.trim() : "",
      clienteId:
        typeof body?.clienteId === "string" ? body.clienteId.trim() : "",
      clienteNome:
        typeof body?.clienteNome === "string" ? body.clienteNome.trim() : "",
      criticidade,
      detentora:
        typeof body?.detentora === "string" ? body.detentora.trim() : "",
      monitoramento:
        typeof body?.monitoramento === "string"
          ? body.monitoramento.trim()
          : "",
      tipoProtecao: tipoProtecaoRaw,
      infraestrutura: sanitizeInfraestrutura(body?.infraestrutura),
      dispositivos: buildDispositivosForWrite(
        body?.dispositivos,
        existingData?.dispositivos || {}
      ),
      endereco: {
        extenso:
          typeof body?.endereco?.extenso === "string"
            ? body.endereco.extenso.trim()
            : "",
        uf,
        latlong: latLongParsed.value,
      },
      equipamentosProtegidos: equipamentosSanitizados,
      valorEquipamentos: parseValorEquipamentosCentavos(body?.valorEquipamentos),
      sci2: sanitizeSci2(body?.sci2),
    },
  };
}

// GET /api/inteligencia/telecom/controle/sites/odeen
// Qualquer usuário autenticado pode visualizar os sites (sem permissão específica).
// ?scope=clientes carrega os clientes sob demanda para o formulário.
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");

    if (scope === "clientes") {
      const clientesSnap = await adminDb.collection("clientes").get();
      const clientes = [];
      clientesSnap.forEach((doc) => {
        const data = doc.data() || {};
        if (
          typeof data.nome === "string" &&
          data.nome.trim() &&
          hasModuloProtection(data.modulosContratados)
        ) {
          clientes.push({
            id: doc.id,
            nome: data.nome.trim(),
          });
        }
      });
      clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return NextResponse.json({ clientes });
    }

    const snap = await adminDb.collection(COLLECTION_NAME).get();
    const sites = [];

    snap.forEach((doc) => {
      sites.push(formatSiteResponse(doc.id, doc.data()));
    });

    sites.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      sites,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[TELECOM_SITES_ODEEN_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar sites Odeen.",
      },
      { status: 500 }
    );
  }
}

// POST /api/inteligencia/telecom/controle/sites/odeen
// Exige permissão estrita 'pode_gerenciar_sites' (inclusive para administradores).
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      acao: "pode_gerenciar_sites",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const validated = validateAndBuildSiteFields(body);

    if (!validated.ok) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: validated.title,
          error: validated.error,
        },
        { status: 400 }
      );
    }

    const agora = Timestamp.now();
    const docData = {
      ...validated.fields,
      criadoEm: agora,
      atualizadoEm: agora,
    };

    const docRef = await adminDb.collection(COLLECTION_NAME).add(docData);

    await auditLog("site_odeen_criado", {
      ip,
      criadoPorUid: auth.access.uid,
      siteId: docRef.id,
      nome: docData.nome,
      msan: docData.msan,
      armario: docData.armario,
      clienteId: docData.clienteId,
      uf: docData.endereco.uf,
    });

    return NextResponse.json(
      {
        success: true,
        site: formatSiteResponse(docRef.id, docData),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[TELECOM_SITES_ODEEN_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível cadastrar o site.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/telecom/controle/sites/odeen
// Exige permissão estrita 'pode_gerenciar_sites' (inclusive para administradores).
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      acao: "pode_gerenciar_sites",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do site é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(COLLECTION_NAME).doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Site não encontrado." },
        { status: 404 }
      );
    }

    const existingData = docSnap.data() || {};
    const validated = validateAndBuildSiteFields(body, existingData);

    if (!validated.ok) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: validated.title,
          error: validated.error,
        },
        { status: 400 }
      );
    }

    const agora = Timestamp.now();
    const updateData = {
      ...validated.fields,
      atualizadoEm: agora,
    };

    await docRef.update(updateData);

    await auditLog("site_odeen_atualizado", {
      ip,
      editadoPorUid: auth.access.uid,
      siteId: id,
      nome: updateData.nome,
      msan: updateData.msan,
      armario: updateData.armario,
      ativo: updateData.ativo,
    });

    return NextResponse.json({
      success: true,
      site: formatSiteResponse(id, {
        ...existingData,
        ...updateData,
      }),
    });
  } catch (error) {
    console.error("[TELECOM_SITES_ODEEN_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar o site.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/inteligencia/telecom/controle/sites/odeen?id=...
// Exige permissão estrita 'pode_gerenciar_sites' (inclusive para administradores).
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      acao: "pode_gerenciar_sites",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do site é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(COLLECTION_NAME).doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Site não encontrado." },
        { status: 404 }
      );
    }

    const existingData = docSnap.data() || {};
    await docRef.delete();

    await auditLog("site_odeen_excluido", {
      ip,
      excluidoPorUid: auth.access.uid,
      siteId: id,
      nome: existingData.nome || "",
    });

    return NextResponse.json({
      success: true,
      id,
      message: "Site excluído com sucesso.",
    });
  } catch (error) {
    console.error("[TELECOM_SITES_ODEEN_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível excluir o site.",
      },
      { status: 500 }
    );
  }
}
