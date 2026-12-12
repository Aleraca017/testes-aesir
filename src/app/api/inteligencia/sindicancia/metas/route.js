import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { toIsoOrNull } from "@/lib/sindicancia-tratar";
import {
  CLIENTES_COLLECTION,
  SINDICANCIAS_COLLECTION,
  buildClientesIndex,
  formatSindicanciaResponse,
  resolveMatchedCliente,
  toSafeInt,
  toSafeString,
} from "@/lib/sindicancia-tratar-server";
import {
  calculateSindicanciaMetas,
  getCurrentBrtMonthKey,
  getMetaMonthWindow,
  getMsBrtMonthKey,
  parseMonthKey,
} from "@/lib/sindicancia-metas";

const ROTA_PERMISSAO = "inteligencia-sindicancia-metas";
const PERMISSAO_GERENCIAR_METAS = "gerenciar_metas_sind";
const FEEDBACKS_COLLECTION = "sindicancias_metas_feedbacks";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function serializeFeedbackDoc(doc) {
  const d = doc.data() || {};
  return {
    id: doc.id,
    mes: toSafeString(d.mes),
    tipo: d.tipo === "critica" ? "critica" : "elogio",
    valor: d.tipo === "critica" ? -10 : 10,
    dataOcorrencia: toSafeString(d.dataOcorrencia),
    clienteNome: toSafeString(d.clienteNome),
    analistaNome: toSafeString(d.analistaNome),
    numeroSindicancia:
      typeof d.numeroSindicancia === "number"
        ? d.numeroSindicancia
        : toSafeInt(d.numeroSindicancia),
    descricao: toSafeString(d.descricao),
    criadoPorNome: toSafeString(d.criadoPorNome) || "Usuário",
    criadoEm: toIsoOrNull(d.criadoEm),
  };
}

// GET /api/inteligencia/sindicancia/metas?mes=YYYY-MM
// Consulta somente o intervalo [M-3 .. M] no Firestore + feedbacks do mês M
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: ROTA_PERMISSAO,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const currentMonthKey = getCurrentBrtMonthKey();
    const rawMes = toSafeString(searchParams.get("mes"));
    const parsedMes = rawMes
      ? parseMonthKey(rawMes)
      : parseMonthKey(currentMonthKey);

    if (!parsedMes) {
      return NextResponse.json(
        {
          code: "INVALID_MONTH",
          error: "Informe um mês válido no formato AAAA-MM.",
        },
        { status: 400 }
      );
    }

    const selectedMes = parsedMes.key;
    const windowInfo = getMetaMonthWindow(selectedMes);

    const [sindicanciasSnap, feedbacksSnap] = await Promise.all([
      adminDb
        .collection(SINDICANCIAS_COLLECTION)
        .where(
          "dataSindicancia",
          ">=",
          Timestamp.fromDate(windowInfo.startDateUtc)
        )
        .where(
          "dataSindicancia",
          "<",
          Timestamp.fromDate(windowInfo.endDateExclusiveUtc)
        )
        .orderBy("dataSindicancia", "desc")
        .select(
          "numeroSindicancia",
          "dataSindicancia",
          "criadoEm",
          "dataAbertura",
          "nomeCliente",
          "clienteId",
          "clienteDocId",
          "nomeTipoSindicancia",
          "nomeTipoVeiculo",
          "nomeModalidade",
          "placa",
          "cidade",
          "estado",
          "nomeAnalista",
          "agenteId",
          "agenteNome",
          "status",
          "statusAntesSuspensao",
          "diasSuspensos",
          "tempoSuspensoMs",
          "suspensoEm",
          "dataFinalizacao",
          "dataCancelamento",
          "entregueNoPrazo",
          "atualizadoEm",
          "historico"
        )
        .get(),
      adminDb
        .collection(FEEDBACKS_COLLECTION)
        .where("mes", "==", selectedMes)
        .get(),
    ]);

    let clienteIndexes = null;
    const hasCurrentMonthDocs = sindicanciasSnap.docs.some(
      (doc) => getMsBrtMonthKey(doc.data()?.dataSindicancia) === selectedMes
    );

    if (hasCurrentMonthDocs) {
      const clientesSnap = await adminDb
        .collection(CLIENTES_COLLECTION)
        .select(
          "nome",
          "corSistema",
          "modulosContratados",
          "sci2_cliId",
          "sci2_cliNome"
        )
        .get();
      clienteIndexes = buildClientesIndex(clientesSnap);
    }

    const nowMs = Date.now();
    const windowSindicancias = sindicanciasSnap.docs.map((doc) => {
      const data = doc.data() || {};
      const docMonth = getMsBrtMonthKey(data.dataSindicancia);
      if (docMonth !== selectedMes) {
        return {
          id: doc.id,
          dataSindicancia: toIsoOrNull(data.dataSindicancia),
          status: toSafeString(data.status) || "pendente",
        };
      }
      const matchedCliente = resolveMatchedCliente(data, clienteIndexes);
      return formatSindicanciaResponse(doc.id, data, matchedCliente, nowMs);
    });

    const feedbacks = feedbacksSnap.docs
      .map(serializeFeedbackDoc)
      .sort((a, b) => {
        const tA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
        const tB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
        return tB - tA;
      });

    const calculated = calculateSindicanciaMetas({
      selectedMonthKey: selectedMes,
      windowSindicancias,
      feedbacks,
    });

    return NextResponse.json({
      ...calculated,
      feedbacks,
      mesAtual: currentMonthKey,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[SINDICANCIA_METAS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível calcular as metas de sindicâncias.",
      },
      { status: 500 }
    );
  }
}

// POST /api/inteligencia/sindicancia/metas -> Registra elogio (+R$ 10) ou crítica (-R$ 10) no mês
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
      rota: ROTA_PERMISSAO,
      acao: PERMISSAO_GERENCIAR_METAS,
      strict: true,
      request,
    });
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

    const parsedMes = parseMonthKey(toSafeString(body.mes));
    if (!parsedMes) {
      return NextResponse.json(
        { code: "INVALID_MONTH", error: "Informe um mês válido (AAAA-MM)." },
        { status: 400 }
      );
    }

    const tipo = toSafeString(body.tipo).toLowerCase();
    if (tipo !== "elogio" && tipo !== "critica") {
      return NextResponse.json(
        {
          code: "INVALID_TYPE",
          error: "Tipo deve ser 'elogio' ou 'critica'.",
        },
        { status: 400 }
      );
    }

    const descricao = toSafeString(body.descricao).slice(0, 600);
    if (descricao.length < 3) {
      return NextResponse.json(
        {
          code: "INVALID_DESCRIPTION",
          error:
            "Informe uma descrição com pelo menos 3 caracteres para o registro.",
        },
        { status: 400 }
      );
    }

    const rawDataOcorrencia = toSafeString(body.dataOcorrencia);
    if (rawDataOcorrencia && !DATE_RE.test(rawDataOcorrencia)) {
      return NextResponse.json(
        {
          code: "INVALID_DATE",
          error: "Data da ocorrência inválida (use AAAA-MM-DD).",
        },
        { status: 400 }
      );
    }

    const clienteNome = toSafeString(body.clienteNome).slice(0, 120);
    const analistaNome = toSafeString(body.analistaNome).slice(0, 120);
    const numeroSindicancia =
      body.numeroSindicancia === null ||
      body.numeroSindicancia === undefined ||
      body.numeroSindicancia === ""
        ? null
        : toSafeInt(body.numeroSindicancia);

    const uid = auth.access.uid;
    const userSnap = await adminDb.collection("usuarios").doc(uid).get();
    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const criadoPorNome =
      toSafeString(userData.nome) ||
      toSafeString(userData.email) ||
      "Usuário";

    const agora = Timestamp.now();
    const docPayload = {
      mes: parsedMes.key,
      tipo,
      valor: tipo === "critica" ? -10 : 10,
      dataOcorrencia: rawDataOcorrencia || "",
      clienteNome,
      analistaNome,
      numeroSindicancia,
      descricao,
      criadoPorUid: uid,
      criadoPorNome,
      criadoEm: agora,
    };

    const docRef = await adminDb
      .collection(FEEDBACKS_COLLECTION)
      .add(docPayload);

    await auditLog("sindicancia_meta_feedback_criado", {
      ip,
      criadoPorUid: uid,
      feedbackId: docRef.id,
      mes: parsedMes.key,
      tipo,
      numeroSindicancia,
    });

    return NextResponse.json(
      {
        success: true,
        feedback: {
          id: docRef.id,
          ...docPayload,
          criadoEm: agora.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[SINDICANCIA_METAS_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível registrar o lançamento na meta.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/inteligencia/sindicancia/metas?id=...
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
      rota: ROTA_PERMISSAO,
      acao: PERMISSAO_GERENCIAR_METAS,
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = toSafeString(searchParams.get("id"));
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do registro é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(FEEDBACKS_COLLECTION).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Registro não encontrado." },
        { status: 404 }
      );
    }

    const existing = snap.data() || {};
    await docRef.delete();

    await auditLog("sindicancia_meta_feedback_removido", {
      ip,
      removidoPorUid: auth.access.uid,
      feedbackId: id,
      mes: existing.mes || null,
      tipo: existing.tipo || null,
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("[SINDICANCIA_METAS_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível remover o registro.",
      },
      { status: 500 }
    );
  }
}
