import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

function parseNonNegativeNumber(val) {
  const num = Number(val);
  if (isNaN(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

// GET /api/gerencia/valores -> Lista todos os tipos de acionamento na coleção 'valores'
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-valores", request });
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

    const snap = await adminDb.collection("valores").get();
    const valores = [];

    snap.forEach((doc) => {
      const data = doc.data();
      valores.push({
        id: doc.id,
        tipo: data.tipo || "",
        valorFixo: typeof data.valorFixo === "number" ? data.valorFixo : 0,
        franquiaHoras:
          typeof data.franquiaHoras === "number" ? data.franquiaHoras : 0,
        franquiaKm: typeof data.franquiaKm === "number" ? data.franquiaKm : 0,
        valorHoraAdicional:
          typeof data.valorHoraAdicional === "number"
            ? data.valorHoraAdicional
            : 0,
        valorKmAdicional:
          typeof data.valorKmAdicional === "number" ? data.valorKmAdicional : 0,
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
        atualizadoEm: data.atualizadoEm?.toDate
          ? data.atualizadoEm.toDate().toISOString()
          : null,
      });
    });

    valores.sort((a, b) => a.tipo.localeCompare(b.tipo, "pt-BR"));

    return NextResponse.json({
      valores,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[GERENCIA_VALORES_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao listar tipos de acionamento e valores.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/valores -> Cadastra um novo tipo de acionamento na coleção 'valores'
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
      rota: "gerencia-valores",
      acao: "gerenciar_valores",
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

    const body = await request.json();
    const {
      tipo,
      valorFixo,
      franquiaHoras,
      franquiaKm,
      valorHoraAdicional,
      valorKmAdicional,
    } = body ?? {};

    if (typeof tipo !== "string" || !tipo.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Tipo obrigatório",
          error: "Informe o tipo de acionamento para continuar.",
        },
        { status: 400 }
      );
    }

    const normalizedTipo = tipo.trim();
    const normalizedValorFixo = parseNonNegativeNumber(valorFixo);
    const normalizedFranquiaHoras = parseNonNegativeNumber(franquiaHoras);
    const normalizedFranquiaKm = parseNonNegativeNumber(franquiaKm);
    const normalizedValorHoraAdicional =
      parseNonNegativeNumber(valorHoraAdicional);
    const normalizedValorKmAdicional = parseNonNegativeNumber(valorKmAdicional);

    const criadoEm = Timestamp.now();
    const docData = {
      tipo: normalizedTipo,
      valorFixo: normalizedValorFixo,
      franquiaHoras: normalizedFranquiaHoras,
      franquiaKm: normalizedFranquiaKm,
      valorHoraAdicional: normalizedValorHoraAdicional,
      valorKmAdicional: normalizedValorKmAdicional,
      criadoEm,
    };

    const docRef = await adminDb.collection("valores").add(docData);

    await auditLog("valor_acionamento_criado", {
      ip,
      criadoPorUid: auth.access.uid,
      valorId: docRef.id,
      tipo: normalizedTipo,
      valorFixo: normalizedValorFixo,
      franquiaHoras: normalizedFranquiaHoras,
      franquiaKm: normalizedFranquiaKm,
      valorHoraAdicional: normalizedValorHoraAdicional,
      valorKmAdicional: normalizedValorKmAdicional,
    });

    return NextResponse.json(
      {
        success: true,
        valor: {
          id: docRef.id,
          ...docData,
          criadoEm: criadoEm.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[GERENCIA_VALORES_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao cadastrar",
        error: "Não foi possível concluir o cadastro do acionamento.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/valores -> Atualiza um tipo de acionamento existente na coleção 'valores'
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
      rota: "gerencia-valores",
      acao: "gerenciar_valores",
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

    const body = await request.json();
    const {
      id,
      tipo,
      valorFixo,
      franquiaHoras,
      franquiaKm,
      valorHoraAdicional,
      valorKmAdicional,
    } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador obrigatório." },
        { status: 400 }
      );
    }

    if (typeof tipo !== "string" || !tipo.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Tipo obrigatório",
          error: "O tipo de acionamento é obrigatório.",
        },
        { status: 400 }
      );
    }

    const normalizedTipo = tipo.trim();
    const normalizedValorFixo = parseNonNegativeNumber(valorFixo);
    const normalizedFranquiaHoras = parseNonNegativeNumber(franquiaHoras);
    const normalizedFranquiaKm = parseNonNegativeNumber(franquiaKm);
    const normalizedValorHoraAdicional =
      parseNonNegativeNumber(valorHoraAdicional);
    const normalizedValorKmAdicional = parseNonNegativeNumber(valorKmAdicional);
    const atualizadoEm = Timestamp.now();

    const updatePayload = {
      tipo: normalizedTipo,
      valorFixo: normalizedValorFixo,
      franquiaHoras: normalizedFranquiaHoras,
      franquiaKm: normalizedFranquiaKm,
      valorHoraAdicional: normalizedValorHoraAdicional,
      valorKmAdicional: normalizedValorKmAdicional,
      atualizadoEm,
    };

    await adminDb.collection("valores").doc(id).update(updatePayload);

    await auditLog("valor_acionamento_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      valorId: id,
      tipo: normalizedTipo,
      valorFixo: normalizedValorFixo,
      franquiaHoras: normalizedFranquiaHoras,
      franquiaKm: normalizedFranquiaKm,
      valorHoraAdicional: normalizedValorHoraAdicional,
      valorKmAdicional: normalizedValorKmAdicional,
    });

    return NextResponse.json({
      success: true,
      valor: {
        id,
        ...updatePayload,
        atualizadoEm: atualizadoEm.toDate().toISOString(),
      },
    });
  } catch (error) {
    console.error("[GERENCIA_VALORES_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar",
        error: "Não foi possível salvar as alterações do acionamento.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/valores -> Remove um tipo de acionamento da coleção 'valores'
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
      rota: "gerencia-valores",
      acao: "gerenciar_valores",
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

    const body = await request.json();
    const { id } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador obrigatório." },
        { status: 400 }
      );
    }

    await adminDb.collection("valores").doc(id).delete();

    await auditLog("valor_acionamento_removido", {
      ip,
      removidoPorUid: auth.access.uid,
      valorId: id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GERENCIA_VALORES_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao excluir",
        error: "Não foi possível remover o tipo de acionamento selecionado.",
      },
      { status: 500 }
    );
  }
}

