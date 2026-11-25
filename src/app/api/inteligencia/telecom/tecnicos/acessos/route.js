import { NextResponse } from "next/server";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const ACESSOS_COLLECTION = "acessos_tecnicos";
const TECNICOS_COLLECTION = "tecnicos";

const TIPOS_CREDENCIAL = ["CA", "TTK", "TSK", "NTP", "Lista Vertis"];

const TIPOS_SERVICO = [
  "Manutenção Corretiva",
  "Manutenção Preventiva",
  "Implantação",
  "Vistoria",
  "Instalação",
  "Medição",
  "Limpeza",
  "Migração",
  "Remanejamento",
  "Readequação",
  "Swap",
];

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function parseTimestampInput(raw) {
  if (!raw || typeof raw !== "string") return null;
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) return null;
  return Timestamp.fromDate(parsed);
}

function sanitizeDocumento(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function sanitizeTelefone(raw) {
  if (typeof raw !== "string") return "";
  return raw.replace(/\D/g, "");
}

function formatAcessoResponse(id, data = {}) {
  return {
    id,
    aprovado: Boolean(data.aprovado),
    erro: Boolean(data.erro),
    tipoCredencial:
      typeof data.tipoCredencial === "string" ? data.tipoCredencial : "",
    codigoCredencial:
      typeof data.codigoCredencial === "string" ? data.codigoCredencial : "",
    dataEntrada: serializeTimestamp(data.dataEntrada),
    dataSaida: serializeTimestamp(data.dataSaida),
    siteId: typeof data.siteId === "string" ? data.siteId : "",
    siteNome: typeof data.siteNome === "string" ? data.siteNome : "",
    siteMsan: typeof data.siteMsan === "string" ? data.siteMsan : "",
    siteEndereco:
      typeof data.siteEndereco === "string" ? data.siteEndereco : "",
    tecnicoId: typeof data.tecnicoId === "string" ? data.tecnicoId : "",
    tecnicoNome: typeof data.tecnicoNome === "string" ? data.tecnicoNome : "",
    tecnicoDocumento:
      typeof data.tecnicoDocumento === "string" ? data.tecnicoDocumento : "",
    empresa: typeof data.empresa === "string" ? data.empresa : "",
    tipoServico: typeof data.tipoServico === "string" ? data.tipoServico : "",
    registradoPor:
      typeof data.registradoPor === "string" ? data.registradoPor : "",
    criadoEm: serializeTimestamp(data.criadoEm),
  };
}

// GET /api/inteligencia/telecom/tecnicos/acessos
// - padrão: retorna acessos ativos (com dataEntrada e sem dataSaida)
// - ?scope=sites: carrega sites_odeen sob demanda
// - ?scope=tecnicos: carrega tecnicos (db 'centrais') sob demanda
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
        if (data.ativo === false) return;
        const endereco =
          data.endereco && typeof data.endereco === "object"
            ? data.endereco
            : {};
        sites.push({
          id: doc.id,
          nome: typeof data.nome === "string" ? data.nome : "",
          msan: typeof data.msan === "string" ? data.msan : "",
          endereco:
            typeof endereco.extenso === "string" ? endereco.extenso : "",
          uf: typeof endereco.uf === "string" ? endereco.uf : "",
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

    if (scope === "tecnicos") {
      const tecSnap = await centraisDb.collection(TECNICOS_COLLECTION).get();
      const tecnicos = [];
      tecSnap.forEach((doc) => {
        const data = doc.data() || {};
        tecnicos.push({
          id: doc.id,
          nome: typeof data.nome === "string" ? data.nome : "",
          documento: typeof data.documento === "string" ? data.documento : "",
          telefone: typeof data.telefone === "string" ? data.telefone : "",
        });
      });

      tecnicos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ tecnicos });
    }

    const snap = await centraisDb
      .collection(ACESSOS_COLLECTION)
      .where("dataSaida", "==", null)
      .get();

    const acessos = [];
    snap.forEach((doc) => {
      const data = doc.data() || {};
      if (!data.dataEntrada) return;
      acessos.push(formatAcessoResponse(doc.id, data));
    });

    acessos.sort((a, b) => {
      const timeA = a.dataEntrada ? new Date(a.dataEntrada).getTime() : 0;
      const timeB = b.dataEntrada ? new Date(b.dataEntrada).getTime() : 0;
      return timeB - timeA;
    });

    return NextResponse.json({ acessos });
  } catch (error) {
    console.error("[TELECOM_ACESSOS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar acessos de técnicos.",
      },
      { status: 500 }
    );
  }
}

// POST /api/inteligencia/telecom/tecnicos/acessos
// - action === "criar_tecnico": cadastra técnico em 'centrais/tecnicos' verificando duplicidade de documento
// - padrão: registra novo acesso em 'centrais/acessos_tecnicos'
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!centraisDb || !adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));

    // Cadastro de novo técnico
    if (body?.action === "criar_tecnico") {
      const nome = typeof body?.nome === "string" ? body.nome.trim() : "";
      const documento = sanitizeDocumento(body?.documento);
      const telefone = sanitizeTelefone(body?.telefone);

      if (!nome) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Informe o nome do técnico." },
          { status: 400 }
        );
      }
      if (!documento || documento.length < 5) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Informe um documento (CPF ou RG) válido.",
          },
          { status: 400 }
        );
      }
      if (!telefone || telefone.length < 8) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Informe um telefone válido com DDD.",
          },
          { status: 400 }
        );
      }

      const dupSnap = await centraisDb
        .collection(TECNICOS_COLLECTION)
        .where("documento", "==", documento)
        .limit(1)
        .get();

      if (!dupSnap.empty) {
        return NextResponse.json(
          {
            code: "DUPLICATE_DOCUMENT",
            error: "Já existe um técnico cadastrado com este documento.",
          },
          { status: 409 }
        );
      }

      const tecData = {
        nome,
        documento,
        telefone,
        criadoEm: Timestamp.now(),
        criadoPorUid: auth.access.uid,
      };

      const tecRef = await centraisDb
        .collection(TECNICOS_COLLECTION)
        .add(tecData);

      await auditLog("tecnico_telecom_criado", {
        ip,
        uid: auth.access.uid,
        tecnicoId: tecRef.id,
        nome,
      });

      return NextResponse.json(
        {
          success: true,
          tecnico: {
            id: tecRef.id,
            nome,
            documento,
            telefone,
          },
        },
        { status: 201 }
      );
    }

    // Registro de acesso do técnico ao site
    const tipoCredencial =
      typeof body?.tipoCredencial === "string"
        ? body.tipoCredencial.trim()
        : "";
    if (!TIPOS_CREDENCIAL.includes(tipoCredencial)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione um tipo de credencial válido." },
        { status: 400 }
      );
    }

    const codigoCredencial =
      tipoCredencial === "Lista Vertis"
        ? ""
        : typeof body?.codigoCredencial === "string"
        ? body.codigoCredencial.trim()
        : "";

    if (tipoCredencial !== "Lista Vertis" && !codigoCredencial) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe o código da credencial.",
        },
        { status: 400 }
      );
    }

    const tipoServico =
      typeof body?.tipoServico === "string" ? body.tipoServico.trim() : "";
    if (!TIPOS_SERVICO.includes(tipoServico)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione um tipo de serviço válido." },
        { status: 400 }
      );
    }

    const dataEntradaTs = parseTimestampInput(body?.dataEntrada);
    if (!dataEntradaTs) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Informe uma data/hora de entrada válida." },
        { status: 400 }
      );
    }

    const fmtDia = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
    });
    const entradaDia = fmtDia.format(dataEntradaTs.toDate());
    const hojeDia = fmtDia.format(new Date());
    if (entradaDia !== hojeDia) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "A data de entrada deve ser exatamente a data de hoje.",
        },
        { status: 400 }
      );
    }

    const siteId = typeof body?.siteId === "string" ? body.siteId.trim() : "";
    const tecnicoId =
      typeof body?.tecnicoId === "string" ? body.tecnicoId.trim() : "";

    if (!siteId || !tecnicoId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione o site e o técnico." },
        { status: 400 }
      );
    }

    const [siteSnap, tecSnap] = await Promise.all([
      adminDb.collection("sites_odeen").doc(siteId).get(),
      centraisDb.collection(TECNICOS_COLLECTION).doc(tecnicoId).get(),
    ]);

    if (!siteSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Site selecionado não encontrado." },
        { status: 404 }
      );
    }
    if (!tecSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Técnico selecionado não encontrado." },
        { status: 404 }
      );
    }

    const siteData = siteSnap.data() || {};
    const siteEnderecoObj =
      siteData.endereco && typeof siteData.endereco === "object"
        ? siteData.endereco
        : {};
    const tecData = tecSnap.data() || {};

    const session = await getSession();
    const registradoPor =
      session?.name || session?.email || auth.access?.uid || "Usuário";

    const docData = {
      aprovado: Boolean(body?.aprovado),
      erro: Boolean(body?.erro),
      tipoCredencial,
      codigoCredencial,
      dataEntrada: dataEntradaTs,
      dataSaida: null,
      siteId,
      siteNome: typeof siteData.nome === "string" ? siteData.nome : "",
      siteMsan: typeof siteData.msan === "string" ? siteData.msan : "",
      siteEndereco:
        typeof siteEnderecoObj.extenso === "string"
          ? siteEnderecoObj.extenso
          : "",
      tecnicoId,
      tecnicoNome: typeof tecData.nome === "string" ? tecData.nome : "",
      tecnicoDocumento:
        typeof tecData.documento === "string" ? tecData.documento : "",
      empresa: typeof body?.empresa === "string" ? body.empresa.trim() : "",
      tipoServico,
      registradoPor,
      criadoEm: Timestamp.now(),
    };

    const docRef = await centraisDb
      .collection(ACESSOS_COLLECTION)
      .add(docData);

    await auditLog("acesso_tecnico_registrado", {
      ip,
      uid: auth.access.uid,
      acessoId: docRef.id,
      siteId,
      tecnicoId,
      tipoCredencial,
      tipoServico,
    });

    return NextResponse.json(
      {
        success: true,
        acesso: formatAcessoResponse(docRef.id, docData),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[TELECOM_ACESSOS_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível processar a solicitação.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/telecom/tecnicos/acessos
// Registra a dataSaida (Timestamp) do técnico no site
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ request });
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

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do acesso é obrigatório." },
        { status: 400 }
      );
    }

    const dataSaidaTs = parseTimestampInput(body?.dataSaida);
    if (!dataSaidaTs) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe uma data e hora de saída válida.",
        },
        { status: 400 }
      );
    }

    const docRef = centraisDb.collection(ACESSOS_COLLECTION).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro de acesso não encontrado." },
        { status: 404 }
      );
    }

    const existingData = docSnap.data() || {};
    const entradaMs = existingData.dataEntrada?.toDate
      ? existingData.dataEntrada.toDate().getTime()
      : 0;
    if (entradaMs && dataSaidaTs.toMillis() <= entradaMs) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "A data e hora de saída devem ser posteriores à entrada.",
        },
        { status: 400 }
      );
    }

    await docRef.update({
      dataSaida: dataSaidaTs,
      saidaRegistradaPorUid: auth.access.uid,
    });

    await auditLog("acesso_tecnico_saida_registrada", {
      ip,
      uid: auth.access.uid,
      acessoId: id,
    });

    return NextResponse.json({
      success: true,
      id,
      dataSaida: serializeTimestamp(dataSaidaTs),
    });
  } catch (error) {
    console.error("[TELECOM_ACESSOS_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível registrar a saída do técnico.",
      },
      { status: 500 }
    );
  }
}
