import { NextResponse } from "next/server";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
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

// GET /api/inteligencia/telecom/tecnicos/historico
// - padrão (sem filtros): retorna os últimos 30 acessos ordenados por dataEntrada desc
// - com filtros: exige dataInicio e dataFim, monta query no Firestore e traz até 'limit' (30 por bloco)
// - ?scope=sites / ?scope=tecnicos: carrega auxiliares sob demanda
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");

    if (scope === "sites") {
      if (!adminDb) {
        return NextResponse.json(
          { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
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
          msan: typeof data.msan === "string" ? data.msan : "",
          endereco:
            typeof endereco.extenso === "string" ? endereco.extenso : "",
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
        });
      });
      tecnicos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ tecnicos });
    }

    const siteId = (searchParams.get("siteId") || "").trim();
    const tecnicoId = (searchParams.get("tecnicoId") || "").trim();
    const credencial = (searchParams.get("credencial") || "")
      .trim()
      .toLowerCase();
    const aprovadoParam = (searchParams.get("aprovado") || "").trim();
    const dataInicio = (searchParams.get("dataInicio") || "").trim();
    const dataFim = (searchParams.get("dataFim") || "").trim();
    const limitRaw = Number.parseInt(searchParams.get("limit") || "30", 10);
    const resultLimit = Math.max(
      30,
      Math.min(150, Number.isFinite(limitRaw) ? limitRaw : 30)
    );

    const hasAnyFilter = Boolean(
      siteId ||
        tecnicoId ||
        credencial ||
        aprovadoParam === "true" ||
        aprovadoParam === "false" ||
        dataInicio ||
        dataFim
    );

    if (!hasAnyFilter) {
      const snap = await centraisDb
        .collection(ACESSOS_COLLECTION)
        .orderBy("dataEntrada", "desc")
        .limit(30)
        .get();

      const acessos = [];
      snap.forEach((doc) => {
        acessos.push(formatAcessoResponse(doc.id, doc.data()));
      });

      return NextResponse.json({
        acessos,
        hasMore: false,
        minhasPermissoes: auth.access?.acoes || {},
      });
    }

    // Quando montamos query com filtros, o período (de-para) é obrigatório
    if (!dataInicio || !dataFim) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error:
            "Selecione o período (data inicial e final) para realizar a busca filtrada.",
        },
        { status: 400 }
      );
    }

    const inicioDate = new Date(`${dataInicio}T00:00:00.000-03:00`);
    const fimDate = new Date(`${dataFim}T23:59:59.999-03:00`);

    if (
      Number.isNaN(inicioDate.getTime()) ||
      Number.isNaN(fimDate.getTime()) ||
      inicioDate.getTime() > fimDate.getTime()
    ) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Período inválido. Verifique as datas informadas.",
        },
        { status: 400 }
      );
    }

    const inicioTs = Timestamp.fromDate(inicioDate);
    const fimTs = Timestamp.fromDate(fimDate);

    let docs = [];
    const needsSecondaryFilter = Boolean(
      siteId ||
        tecnicoId ||
        credencial ||
        aprovadoParam === "true" ||
        aprovadoParam === "false"
    );

    // Tenta query direta no Firestore; se faltar índice composto para combinação específica,
    // faz fallback para query por dataEntrada + filtro em memória mantendo economia de leituras.
    try {
      let query = centraisDb
        .collection(ACESSOS_COLLECTION)
        .where("dataEntrada", ">=", inicioTs)
        .where("dataEntrada", "<=", fimTs);

      if (siteId) query = query.where("siteId", "==", siteId);
      if (tecnicoId) query = query.where("tecnicoId", "==", tecnicoId);
      if (aprovadoParam === "true") query = query.where("aprovado", "==", true);
      if (aprovadoParam === "false")
        query = query.where("aprovado", "==", false);

      query = query.orderBy("dataEntrada", "desc").limit(
        credencial ? resultLimit * 3 : resultLimit + 1
      );

      const snap = await query.get();
      docs = snap.docs;
    } catch (err) {
      if (err?.code === 9 || String(err?.message || "").includes("index")) {
        const fallbackSnap = await centraisDb
          .collection(ACESSOS_COLLECTION)
          .where("dataEntrada", ">=", inicioTs)
          .where("dataEntrada", "<=", fimTs)
          .orderBy("dataEntrada", "desc")
          .limit(needsSecondaryFilter ? resultLimit * 4 : resultLimit + 1)
          .get();
        docs = fallbackSnap.docs;
      } else {
        throw err;
      }
    }

    const filtrados = [];
    for (const doc of docs) {
      const item = formatAcessoResponse(doc.id, doc.data());
      if (siteId && item.siteId !== siteId) continue;
      if (tecnicoId && item.tecnicoId !== tecnicoId) continue;
      if (aprovadoParam === "true" && !item.aprovado) continue;
      if (aprovadoParam === "false" && item.aprovado) continue;
      if (credencial) {
        const matchCred =
          item.codigoCredencial.toLowerCase().includes(credencial) ||
          item.tipoCredencial.toLowerCase().includes(credencial);
        if (!matchCred) continue;
      }
      filtrados.push(item);
    }

    const hasMore = filtrados.length > resultLimit;
    const acessos = filtrados.slice(0, resultLimit);

    return NextResponse.json({
      acessos,
      hasMore,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[TELECOM_HISTORICO_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar histórico de acessos.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/telecom/tecnicos/historico
// Exige permissão estrita 'editar_acessos_tecnicos'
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
      acao: "editar_acessos_tecnicos",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!centraisDb || !adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço de banco de dados indisponível." },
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

    const docRef = centraisDb.collection(ACESSOS_COLLECTION).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro de acesso não encontrado." },
        { status: 404 }
      );
    }

    const tipoCredencial =
      typeof body?.tipoCredencial === "string"
        ? body.tipoCredencial.trim()
        : "";
    if (!TIPOS_CREDENCIAL.includes(tipoCredencial)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Tipo de credencial inválido." },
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
        { code: "INVALID_INPUT", error: "Informe o código da credencial." },
        { status: 400 }
      );
    }

    const tipoServico =
      typeof body?.tipoServico === "string" ? body.tipoServico.trim() : "";
    if (!TIPOS_SERVICO.includes(tipoServico)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Tipo de serviço inválido." },
        { status: 400 }
      );
    }

    const dataEntradaTs = parseTimestampInput(body?.dataEntrada);
    if (!dataEntradaTs) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Data de entrada inválida." },
        { status: 400 }
      );
    }

    let dataSaidaTs = null;
    if (body?.dataSaida) {
      dataSaidaTs = parseTimestampInput(body.dataSaida);
      if (!dataSaidaTs) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Data de saída inválida." },
          { status: 400 }
        );
      }
      if (dataSaidaTs.toMillis() <= dataEntradaTs.toMillis()) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "A data de saída deve ser posterior à data de entrada.",
          },
          { status: 400 }
        );
      }
    }

    const existing = docSnap.data() || {};
    const updateData = {
      aprovado: Boolean(body?.aprovado),
      erro: Boolean(body?.erro),
      tipoCredencial,
      codigoCredencial,
      tipoServico,
      empresa: typeof body?.empresa === "string" ? body.empresa.trim() : "",
      dataEntrada: dataEntradaTs,
      dataSaida: dataSaidaTs,
      atualizadoEm: Timestamp.now(),
      atualizadoPorUid: auth.access.uid,
    };

    await docRef.update(updateData);

    await auditLog("acesso_tecnico_editado", {
      ip,
      uid: auth.access.uid,
      acessoId: id,
    });

    return NextResponse.json({
      success: true,
      acesso: formatAcessoResponse(id, { ...existing, ...updateData }),
    });
  } catch (error) {
    console.error("[TELECOM_HISTORICO_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível atualizar o acesso." },
      { status: 500 }
    );
  }
}

// DELETE /api/inteligencia/telecom/tecnicos/historico?id=...
// Exige permissão estrita 'excluir_acesso_tecnicos'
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
      acao: "excluir_acesso_tecnicos",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do acesso é obrigatório." },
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

    await docRef.delete();

    await auditLog("acesso_tecnico_excluido", {
      ip,
      uid: auth.access.uid,
      acessoId: id,
    });

    return NextResponse.json({
      success: true,
      id,
      message: "Acesso excluído com sucesso.",
    });
  } catch (error) {
    console.error("[TELECOM_HISTORICO_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível excluir o acesso." },
      { status: 500 }
    );
  }
}
