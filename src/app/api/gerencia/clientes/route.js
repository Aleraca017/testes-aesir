import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const MODULOS_DISPONIVEIS = [
  "monitoramentoWebRedesSociais",
  "monitoramentoWebSentimento",
  "webMonitoramento",
  "protection",
  "tickets",
];

function sanitizeTimes(times) {
  if (!Array.isArray(times)) return [];
  return times
    .map((t) => (typeof t === "string" ? t.trim() : ""))
    .filter((t) => t.length > 0);
}

function sanitizeModulos(modulos) {
  const result = {};
  for (const mod of MODULOS_DISPONIVEIS) {
    result[mod] = {
      ativo: Boolean(modulos?.[mod]?.ativo),
    };
  }
  return result;
}

function sanitizeTiposPermitidos(tiposPermitidos) {
  const result = {};
  if (!tiposPermitidos || typeof tiposPermitidos !== "object") return result;

  for (const [solicId, config] of Object.entries(tiposPermitidos)) {
    if (!config || typeof config !== "object") continue;

    const sla = parseInt(config.sla, 10);
    const valor = parseInt(config.valor, 10);

    result[solicId] = {
      sla: isNaN(sla) || sla < 0 ? 0 : sla,
      valor: isNaN(valor) || valor < 0 ? 0 : valor,
      uenId: typeof config.uenId === "string" ? config.uenId.trim() : "",
      times: Array.isArray(config.times)
        ? config.times.filter((t) => typeof t === "string" && t.trim()).map((t) => t.trim())
        : [],
    };
  }
  return result;
}

// GET /api/gerencia/clientes -> Lista clientes e dados auxiliares (uens, diretorias, solicitacoes)
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-clientes", request });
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

    const [clientesSnap, uensSnap, diretoriasSnap, solicitacoesSnap] =
      await Promise.all([
        adminDb.collection("clientes").get(),
        adminDb.collection("uens").get(),
        adminDb.collection("diretorias").get(),
        adminDb.collection("config_solicitacoes").get(),
      ]);

    // Mapeamento auxiliar de diretorias
    const diretorias = [];
    const diretoriasMap = new Map();
    diretoriasSnap.forEach((doc) => {
      const data = doc.data();
      const obj = { id: doc.id, nome: data.nome || "" };
      diretorias.push(obj);
      diretoriasMap.set(doc.id, data.nome || "");
    });

    // Mapeamento auxiliar de UENs
    const uens = [];
    const uensMap = new Map();
    uensSnap.forEach((doc) => {
      const data = doc.data();
      const obj = {
        id: doc.id,
        nome: data.nome || "",
        diretoriaID: data.diretoriaID || "",
        diretoriaNome: diretoriasMap.get(data.diretoriaID) || "",
      };
      uens.push(obj);
      uensMap.set(doc.id, obj);
    });

    // Mapeamento auxiliar de configurações de solicitações
    const solicitacoes = [];
    solicitacoesSnap.forEach((doc) => {
      const data = doc.data();
      solicitacoes.push({
        id: doc.id,
        nome: data.nome || "",
        slaPadrao: typeof data.slaPadrao === "number" ? data.slaPadrao : 0,
        valorPadrao: typeof data.valorPadrao === "number" ? data.valorPadrao : 0,
      });
    });

    // Clientes
    const clientes = [];
    clientesSnap.forEach((doc) => {
      const data = doc.data();
      const uenInfo = uensMap.get(data.uenResponsavelId);
      const diretoriaNome =
        diretoriasMap.get(data.diretoriaResponsavelId) ||
        uenInfo?.diretoriaNome ||
        "";

      clientes.push({
        id: doc.id,
        nome: data.nome || "",
        corSistema: data.corSistema || "#3b82f6",
        uenResponsavelId: data.uenResponsavelId || "",
        uenResponsavelNome: uenInfo?.nome || "",
        diretoriaResponsavelId: data.diretoriaResponsavelId || uenInfo?.diretoriaID || "",
        diretoriaResponsavelNome: diretoriaNome,
        times: Array.isArray(data.times) ? data.times : [],
        modulosContratados: sanitizeModulos(data.modulosContratados),
        tiposPermitidos: data.tiposPermitidos || {},
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
      });
    });

    clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    uens.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    solicitacoes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      clientes,
      auxiliares: {
        uens,
        diretorias,
        solicitacoes,
      },
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[GERENCIA_CLIENTES_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao listar clientes e dados de apoio.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/clientes -> Cadastra novo cliente no banco interno, coleção 'clientes'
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
      rota: "gerencia-clientes",
      acao: "gerenciar_clientes",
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
      nome,
      corSistema,
      uenResponsavelId,
      times,
      modulosContratados,
      tiposPermitidos,
    } = body ?? {};

    if (typeof nome !== "string" || !nome.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Nome obrigatório",
          error: "Informe o nome do cliente para continuar.",
        },
        { status: 400 }
      );
    }

    if (typeof uenResponsavelId !== "string" || !uenResponsavelId.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "UEN obrigatória",
          error: "Selecione a UEN responsável pelo cliente.",
        },
        { status: 400 }
      );
    }

    // Busca a UEN no banco para vincular a diretoria responsável automaticamente
    const uenDoc = await adminDb.collection("uens").doc(uenResponsavelId.trim()).get();
    if (!uenDoc.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          title: "UEN não encontrada",
          error: "A UEN responsável selecionada não existe.",
        },
        { status: 404 }
      );
    }

    const diretoriaResponsavelId = uenDoc.data()?.diretoriaID || "";
    const normalizedNome = nome.trim();
    const normalizedCor =
      typeof corSistema === "string" && corSistema.trim()
        ? corSistema.trim()
        : "#3b82f6";

    const sanitizedTimes = sanitizeTimes(times);
    const sanitizedModulos = sanitizeModulos(modulosContratados);
    const sanitizedTipos = sanitizeTiposPermitidos(tiposPermitidos);
    const criadoEm = Timestamp.now();

    const docData = {
      nome: normalizedNome,
      corSistema: normalizedCor,
      uenResponsavelId: uenResponsavelId.trim(),
      diretoriaResponsavelId,
      times: sanitizedTimes,
      modulosContratados: sanitizedModulos,
      tiposPermitidos: sanitizedTipos,
      criadoEm,
    };

    const docRef = await adminDb.collection("clientes").add(docData);

    await auditLog("cliente_criado", {
      ip,
      criadoPorUid: auth.access.uid,
      clienteId: docRef.id,
      nome: normalizedNome,
      uenResponsavelId: uenResponsavelId.trim(),
      diretoriaResponsavelId,
      qtdTimes: sanitizedTimes.length,
      qtdTiposPermitidos: Object.keys(sanitizedTipos).length,
    });

    return NextResponse.json(
      {
        success: true,
        cliente: {
          id: docRef.id,
          ...docData,
          criadoEm: criadoEm.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[GERENCIA_CLIENTES_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao cadastrar cliente",
        error: "Não foi possível concluir o cadastro do cliente.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/clientes -> Atualiza dados do cliente existente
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
      rota: "gerencia-clientes",
      acao: "gerenciar_clientes",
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
      nome,
      corSistema,
      uenResponsavelId,
      times,
      modulosContratados,
      tiposPermitidos,
    } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador obrigatório." },
        { status: 400 }
      );
    }

    if (typeof nome !== "string" || !nome.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Nome obrigatório",
          error: "O nome do cliente é obrigatório.",
        },
        { status: 400 }
      );
    }

    let diretoriaResponsavelId = undefined;
    if (typeof uenResponsavelId === "string" && uenResponsavelId.trim()) {
      const uenDoc = await adminDb
        .collection("uens")
        .doc(uenResponsavelId.trim())
        .get();
      if (uenDoc.exists) {
        diretoriaResponsavelId = uenDoc.data()?.diretoriaID || "";
      }
    }

    const updatePayload = {
      nome: nome.trim(),
      ...(typeof corSistema === "string" && corSistema.trim()
        ? { corSistema: corSistema.trim() }
        : {}),
      ...(typeof uenResponsavelId === "string" && uenResponsavelId.trim()
        ? { uenResponsavelId: uenResponsavelId.trim() }
        : {}),
      ...(diretoriaResponsavelId !== undefined
        ? { diretoriaResponsavelId }
        : {}),
      ...(times !== undefined ? { times: sanitizeTimes(times) } : {}),
      ...(modulosContratados !== undefined
        ? { modulosContratados: sanitizeModulos(modulosContratados) }
        : {}),
      ...(tiposPermitidos !== undefined
        ? { tiposPermitidos: sanitizeTiposPermitidos(tiposPermitidos) }
        : {}),
      atualizadoEm: Timestamp.now(),
    };

    await adminDb.collection("clientes").doc(id).update(updatePayload);

    await auditLog("cliente_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      clienteId: id,
      nome: updatePayload.nome,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GERENCIA_CLIENTES_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar",
        error: "Não foi possível salvar as alterações do cliente.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/clientes -> Remove um cliente do banco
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
      rota: "gerencia-clientes",
      acao: "gerenciar_clientes",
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

    await adminDb.collection("clientes").doc(id).delete();

    await auditLog("cliente_removido", {
      ip,
      removidoPorUid: auth.access.uid,
      clienteId: id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GERENCIA_CLIENTES_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao excluir",
        error: "Não foi possível remover o cliente selecionado.",
      },
      { status: 500 }
    );
  }
}

