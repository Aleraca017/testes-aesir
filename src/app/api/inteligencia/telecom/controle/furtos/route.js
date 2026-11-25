import { NextResponse } from "next/server";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const COLLECTION_NAME = "furto_save";

async function notificarPowerAutomateOcTelecom(registro) {
  const webhookUrl = process.env.URL_POWER_AUTOMATE_OC_TELECOM?.trim();
  if (!webhookUrl) {
    console.warn(
      "[TELECOM_FURTOS_WEBHOOK] URL_POWER_AUTOMATE_OC_TELECOM não configurada."
    );
    return { sent: false, reason: "missing_url" };
  }

  const tipoDeAmbiente = process.env.AMBIENT_DEFAULT?.trim() || "";

  const payload = {
    tipoDeAmbiente,
    evitado: Boolean(registro?.evitado),
    periodo: registro?.periodo || "",
    tipo: registro?.tipo || "",
    valor: typeof registro?.valor === "number" ? registro.valor : 0,
    dataOcorrencia: registro?.dataOcorrencia || "",
    siteEndereco: registro?.siteEndereco || "",
    "siteEndereço": registro?.siteEndereco || "",
  };

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.error(
        "[TELECOM_FURTOS_WEBHOOK] Falha HTTP ao acionar Power Automate:",
        response.status
      );
      return { sent: false, status: response.status };
    }

    return { sent: true, status: response.status };
  } catch (error) {
    console.error(
      "[TELECOM_FURTOS_WEBHOOK] Erro ao acionar Power Automate:",
      error?.name || error?.message
    );
    return { sent: false, reason: "request_error" };
  }
}

const TIPOS_VALIDOS = [
  "Furto",
  "Furto de Fio/Cabos",
  "Vandalismo",
  "Recuperação de equipamentos",
];

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function parseDataOcorrencia(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Aceita YYYY-MM-DD ou ISO completo
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T12:00:00.000Z`
    : trimmed;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) return null;
  return Timestamp.fromDate(parsed);
}

function resolvePeriodo(horario) {
  if (!horario || typeof horario !== "string") return "";
  const match = horario.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return "";
  const hora = Number.parseInt(match[1], 10);
  const minuto = Number.parseInt(match[2], 10);
  if (
    !Number.isFinite(hora) ||
    !Number.isFinite(minuto) ||
    hora < 0 ||
    hora > 23 ||
    minuto < 0 ||
    minuto > 59
  ) {
    return "";
  }
  if (hora >= 6 && hora < 12) return "Manhã";
  if (hora >= 12 && hora < 18) return "Tarde";
  if (hora >= 18 && hora <= 23) return "Noite";
  return "Madrugada";
}

function parseValorInt(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.trunc(raw));
  }
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function countEquipamentosProtegidosSite(equipamentosProtegidos) {
  if (!equipamentosProtegidos || typeof equipamentosProtegidos !== "object") {
    return 0;
  }
  if (Array.isArray(equipamentosProtegidos.equipamentos)) {
    return equipamentosProtegidos.equipamentos.filter(Boolean).length;
  }
  if (
    typeof equipamentosProtegidos.equipamento === "string" &&
    equipamentosProtegidos.equipamento.trim()
  ) {
    return equipamentosProtegidos.equipamento
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean).length;
  }
  return 0;
}

function formatFurtoResponse(id, data = {}) {
  return {
    id,
    siteId: typeof data.siteId === "string" ? data.siteId : "",
    siteNome: typeof data.siteNome === "string" ? data.siteNome : "",
    siteEndereco:
      typeof data.siteEndereco === "string" ? data.siteEndereco : "",
    dataOcorrencia: serializeTimestamp(data.dataOcorrencia),
    dataRegistro: serializeTimestamp(data.dataRegistro),
    evitado: Boolean(data.evitado),
    horario: typeof data.horario === "string" ? data.horario : "",
    periodo: typeof data.periodo === "string" ? data.periodo : "",
    quantidade:
      data.quantidade !== undefined && data.quantidade !== null
        ? String(data.quantidade)
        : "0",
    registradoPor:
      typeof data.registradoPor === "string" ? data.registradoPor : "",
    valor: parseValorInt(data.valor),
    tipo: typeof data.tipo === "string" ? data.tipo : "",
    UF: typeof data.UF === "string" ? data.UF : "",
  };
}

// GET /api/inteligencia/telecom/controle/furtos
// ?scope=sites carrega a lista de sites_odeen sob demanda ao abrir o formulário
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");

    if (scope === "sites") {
      if (!adminDb) {
        return NextResponse.json(
          {
            code: "SERVER_ERROR",
            error: "Serviço de banco de dados indisponível.",
          },
          { status: 503 }
        );
      }

      const sitesSnap = await adminDb.collection("sites_odeen").get();
      const sites = [];
      sitesSnap.forEach((doc) => {
        const data = doc.data() || {};
        const endereco =
          data.endereco && typeof data.endereco === "object"
            ? data.endereco
            : {};
        sites.push({
          id: doc.id,
          nome: typeof data.nome === "string" ? data.nome : "",
          enderecoExtenso:
            typeof endereco.extenso === "string" ? endereco.extenso : "",
          uf: typeof endereco.uf === "string" ? endereco.uf : "",
          valorEquipamentos: parseValorInt(data.valorEquipamentos),
          qtdEquipamentosProtegidos: countEquipamentosProtegidosSite(
            data.equipamentosProtegidos
          ),
        });
      });

      sites.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ sites });
    }

    if (!centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados ('centrais') indisponível.",
        },
        { status: 503 }
      );
    }

    const snap = await centraisDb
      .collection(COLLECTION_NAME)
      .orderBy("dataOcorrencia", "desc")
      .limit(20)
      .get();
    const registros = [];

    snap.forEach((doc) => {
      registros.push(formatFurtoResponse(doc.id, doc.data()));
    });

    return NextResponse.json({
      registros,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[TELECOM_FURTOS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar registros de furtos e saving.",
      },
      { status: 500 }
    );
  }
}

async function buildFurtoFields(body) {
  const siteId = typeof body?.siteId === "string" ? body.siteId.trim() : "";
  if (!siteId) {
    return {
      ok: false,
      error: "Selecione o site da ocorrência.",
    };
  }

  const siteSnap = await adminDb.collection("sites_odeen").doc(siteId).get();
  if (!siteSnap.exists) {
    return {
      ok: false,
      error: "Site selecionado não foi encontrado.",
    };
  }

  const siteData = siteSnap.data() || {};
  const siteEnderecoObj =
    siteData.endereco && typeof siteData.endereco === "object"
      ? siteData.endereco
      : {};

  const dataOcorrenciaTs = parseDataOcorrencia(body?.dataOcorrencia);
  if (!dataOcorrenciaTs) {
    return {
      ok: false,
      error: "Informe uma data de ocorrência válida.",
    };
  }

  const horario = typeof body?.horario === "string" ? body.horario.trim() : "";
  const periodo = resolvePeriodo(horario);
  if (!periodo) {
    return {
      ok: false,
      error: "Informe um horário válido no formato HH:MM.",
    };
  }

  const tipo = typeof body?.tipo === "string" ? body.tipo.trim() : "";
  if (!TIPOS_VALIDOS.includes(tipo)) {
    return {
      ok: false,
      error: "Selecione um tipo de ocorrência válido.",
    };
  }

  const evitado = Boolean(body?.evitado);
  const qtdSite = countEquipamentosProtegidosSite(
    siteData.equipamentosProtegidos
  );

  let quantidadeNum = 0;
  if (evitado) {
    quantidadeNum = qtdSite;
  } else {
    const parsedQtd = Number.parseInt(String(body?.quantidade ?? "").trim(), 10);
    if (!Number.isFinite(parsedQtd) || parsedQtd <= 0) {
      return {
        ok: false,
        error: "Informe a quantidade de equipamentos furtados (maior que 0).",
      };
    }
    quantidadeNum = parsedQtd;
  }

  const valorEquipamentoUnitario = parseValorInt(siteData.valorEquipamentos);
  const valorTotal = Math.max(0, Math.trunc(quantidadeNum * valorEquipamentoUnitario));

  return {
    ok: true,
    fields: {
      siteId,
      siteNome: typeof siteData.nome === "string" ? siteData.nome : "",
      siteEndereco:
        typeof siteEnderecoObj.extenso === "string"
          ? siteEnderecoObj.extenso
          : "",
      dataOcorrencia: dataOcorrenciaTs,
      evitado,
      horario,
      periodo,
      quantidade: String(quantidadeNum),
      valor: valorTotal,
      tipo,
      UF:
        typeof siteEnderecoObj.uf === "string"
          ? siteEnderecoObj.uf.toUpperCase()
          : "",
    },
  };
}

// POST /api/inteligencia/telecom/controle/furtos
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
      acao: "registrar_oc_telecom",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    if (!adminDb || !centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const built = await buildFurtoFields(body);
    if (!built.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: built.error },
        { status: 400 }
      );
    }

    const registradoPor =
      session?.name || session?.email || auth.access?.uid || "Usuário";

    const docData = {
      ...built.fields,
      dataRegistro: Timestamp.now(),
      registradoPor,
    };

    const docRef = await centraisDb.collection(COLLECTION_NAME).add(docData);
    const registroFormatado = formatFurtoResponse(docRef.id, docData);

    await auditLog("furto_save_criado", {
      ip,
      uid: auth.access.uid,
      registroId: docRef.id,
      siteId: docData.siteId,
      evitado: docData.evitado,
      tipo: docData.tipo,
      valor: docData.valor,
    });

    await notificarPowerAutomateOcTelecom(registroFormatado);

    return NextResponse.json(
      {
        success: true,
        registro: registroFormatado,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[TELECOM_FURTOS_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível registrar a ocorrência.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/telecom/controle/furtos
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
      acao: "editar_oc_telecom",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb || !centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do registro é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = centraisDb.collection(COLLECTION_NAME).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro não encontrado." },
        { status: 404 }
      );
    }

    const built = await buildFurtoFields(body);
    if (!built.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: built.error },
        { status: 400 }
      );
    }

    await docRef.update(built.fields);

    await auditLog("furto_save_atualizado", {
      ip,
      uid: auth.access.uid,
      registroId: id,
      siteId: built.fields.siteId,
      evitado: built.fields.evitado,
      tipo: built.fields.tipo,
      valor: built.fields.valor,
    });

    const existing = docSnap.data() || {};
    return NextResponse.json({
      success: true,
      registro: formatFurtoResponse(id, {
        ...existing,
        ...built.fields,
      }),
    });
  } catch (error) {
    console.error("[TELECOM_FURTOS_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar o registro.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/inteligencia/telecom/controle/furtos?id=...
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
      acao: "editar_oc_telecom",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados ('centrais') indisponível.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do registro é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = centraisDb.collection(COLLECTION_NAME).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro não encontrado." },
        { status: 404 }
      );
    }

    await docRef.delete();

    await auditLog("furto_save_excluido", {
      ip,
      uid: auth.access.uid,
      registroId: id,
    });

    return NextResponse.json({
      success: true,
      id,
      message: "Registro excluído com sucesso.",
    });
  } catch (error) {
    console.error("[TELECOM_FURTOS_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível excluir o registro.",
      },
      { status: 500 }
    );
  }
}
