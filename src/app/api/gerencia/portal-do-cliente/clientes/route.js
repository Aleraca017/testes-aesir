import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const MODULOS_DISPONIVEIS = [
  "monitoramentoWebRedesSociais",
  "monitoramentoWebSentimento",
  "monitoramentoWebCargas",
  "monitoramentoWebMarketplace",
  "protection",
  "tickets",
  "sindicancias",
];

function sanitizeTimes(times) {
  if (!Array.isArray(times)) return [];
  return times
    .map((t) => (typeof t === "string" ? t.trim() : ""))
    .filter((t) => t.length > 0);
}

function sanitizeVisibilidadeTimes(visibilidadeTimes, timesValidos) {
  const result = {};
  const validSet = new Set(Array.isArray(timesValidos) ? timesValidos : []);
  if (validSet.size === 0) return result;

  const rawMap =
    visibilidadeTimes && typeof visibilidadeTimes === "object"
      ? visibilidadeTimes
      : {};

  for (const timeOrigem of validSet) {
    const listaRaw = Array.isArray(rawMap[timeOrigem])
      ? rawMap[timeOrigem]
      : [timeOrigem];
    const filtrados = Array.from(
      new Set(
        listaRaw
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter((t) => validSet.has(t))
      )
    );
    if (!filtrados.includes(timeOrigem)) {
      filtrados.unshift(timeOrigem);
    }
    result[timeOrigem] = filtrados;
  }

  return result;
}

function sanitizePrazoSindicancias(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed =
    typeof value === "number" && Number.isFinite(value)
      ? Math.trunc(value)
      : Number.parseInt(String(value).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 36500) return null;
  return parsed;
}

function sanitizeModulos(modulos) {
  const result = {};
  for (const mod of MODULOS_DISPONIVEIS) {
    const entry = {
      ativo: Boolean(modulos?.[mod]?.ativo),
    };
    if (mod === "sindicancias") {
      const prazo = sanitizePrazoSindicancias(modulos?.[mod]?.prazo);
      if (prazo !== null) {
        entry.prazo = prazo;
      }
    }
    result[mod] = entry;
  }
  return result;
}

function sanitizeSci2Link(sci2CliId, sci2CliNome) {
  if (sci2CliId === null || sci2CliId === undefined || sci2CliId === "") {
    return { sci2_cliId: null, sci2_cliNome: "" };
  }

  const parsedId =
    typeof sci2CliId === "number" && Number.isFinite(sci2CliId)
      ? Math.trunc(sci2CliId)
      : Number.parseInt(String(sci2CliId).trim(), 10);

  if (!Number.isFinite(parsedId)) {
    return { sci2_cliId: null, sci2_cliNome: "" };
  }

  const nome = typeof sci2CliNome === "string" ? sci2CliNome.trim() : "";
  return { sci2_cliId: parsedId, sci2_cliNome: nome };
}

function sanitizeTiposPermitidos(tiposPermitidos) {
  const result = {};
  if (!tiposPermitidos || typeof tiposPermitidos !== "object") return result;

  for (const [solicId, config] of Object.entries(tiposPermitidos)) {
    if (!config || typeof config !== "object") continue;

    const sla = parseInt(config.sla, 10);
    const valor = parseInt(config.valor, 10);

    result[solicId] = {
      ...(typeof config.nome === "string" && config.nome.trim()
        ? { nome: config.nome.trim() }
        : {}),
      sla: isNaN(sla) || sla < 0 ? 0 : sla,
      valor: isNaN(valor) || valor < 0 ? 0 : valor,
      uenId: typeof config.uenId === "string" ? config.uenId.trim() : "",
      ...(typeof config.uenNome === "string" && config.uenNome.trim()
        ? { uenNome: config.uenNome.trim() }
        : {}),
      times: Array.isArray(config.times)
        ? config.times
            .filter((t) => typeof t === "string" && t.trim())
            .map((t) => t.trim())
        : [],
    };
  }
  return result;
}

// GET /api/gerencia/clientes -> Lista apenas os clientes na abertura da página.
// Dados de outras coleções (uens, diretorias, solicitacoes) são buscados sob demanda via ?scope=uens ou ?scope=solicitacoes
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-clientes-empresas", request });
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

    // Busca sob demanda de UENs e Diretorias (ao clicar no select de UEN)
    if (scope === "uens") {
      const [uensSnap, diretoriasSnap] = await Promise.all([
        adminDb.collection("uens").get(),
        adminDb.collection("diretorias").get(),
      ]);

      const diretorias = [];
      const diretoriasMap = new Map();
      diretoriasSnap.forEach((doc) => {
        const data = doc.data();
        const obj = { id: doc.id, nome: data.nome || "" };
        diretorias.push(obj);
        diretoriasMap.set(doc.id, data.nome || "");
      });

      const uens = [];
      uensSnap.forEach((doc) => {
        const data = doc.data();
        const dirId = data.diretoriaID || data.diretoriaId || "";
        uens.push({
          id: doc.id,
          nome: data.nome || "",
          diretoriaID: dirId,
          diretoriaNome: diretoriasMap.get(dirId) || "",
        });
      });

      uens.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return NextResponse.json({ uens, diretorias });
    }

    // Busca sob demanda de Solicitações (ao clicar no select para vincular solicitação ao cliente)
    if (scope === "solicitacoes") {
      const solicitacoesSnap = await adminDb
        .collection("config_solicitacoes")
        .get();
      const solicitacoes = [];
      solicitacoesSnap.forEach((doc) => {
        const data = doc.data();
        solicitacoes.push({
          id: doc.id,
          nome: data.nome || "",
          slaPadrao: typeof data.slaPadrao === "number" ? data.slaPadrao : 0,
          valorPadrao:
            typeof data.valorPadrao === "number" ? data.valorPadrao : 0,
        });
      });
      solicitacoes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ solicitacoes });
    }

    // Busca sob demanda de clientes do SCI2 (/cliente/dropdown)
    if (scope === "sci2") {
      const baseUrl = process.env.SCI2_BASE_URL_APISCI2?.trim()?.replace(/\/+$/, "");
      const apiKey = process.env.ALEXANDRE_KEY?.trim();

      if (!baseUrl || !apiKey) {
        return NextResponse.json(
          {
            code: "SERVER_ERROR",
            error: "Integração com a API SCI2 não está configurada no servidor.",
          },
          { status: 503 }
        );
      }

      const response = await fetch(`${baseUrl}/cliente/dropdown`, {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        return NextResponse.json(
          {
            code: "UPSTREAM_ERROR",
            error:
              data?.message ||
              data?.error ||
              "A API SCI2 retornou um erro ao consultar os clientes.",
          },
          { status: 502 }
        );
      }

      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.results)
        ? data.results
        : Array.isArray(data?.items)
        ? data.items
        : [];

      const clientesSci2 = rawList
        .map((item) => {
          const value =
            typeof item?.value === "number" && Number.isFinite(item.value)
              ? Math.trunc(item.value)
              : Number.parseInt(String(item?.value ?? "").trim(), 10);
          const label =
            typeof item?.label === "string" ? item.label.trim() : "";
          return { value, label };
        })
        .filter((item) => Number.isFinite(item.value) && item.label.length > 0)
        .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

      return NextResponse.json({ clientesSci2 });
    }

    // Listagem padrão da página: consulta APENAS a coleção 'clientes'
    const clientesSnap = await adminDb.collection("clientes").get();

    const clientes = [];
    clientesSnap.forEach((doc) => {
      const data = doc.data();
      const rawTimes = Array.isArray(data.times) ? data.times : [];

      clientes.push({
        id: doc.id,
        nome: data.nome || "",
        corSistema: data.corSistema || "#3b82f6",
        uenResponsavelId: data.uenResponsavelId || "",
        uenResponsavelNome: data.uenResponsavelNome || "",
        diretoriaResponsavelId: data.diretoriaResponsavelId || "",
        diretoriaResponsavelNome: data.diretoriaResponsavelNome || "",
        times: rawTimes,
        visibilidadeTimes: sanitizeVisibilidadeTimes(
          data.visibilidadeTimes,
          rawTimes
        ),
        modulosContratados: sanitizeModulos(data.modulosContratados),
        tiposPermitidos: data.tiposPermitidos || {},
        sci2_cliId: Number.isInteger(data.sci2_cliId) ? data.sci2_cliId : null,
        sci2_cliNome:
          typeof data.sci2_cliNome === "string" ? data.sci2_cliNome : "",
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
      });
    });

    clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      clientes,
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
      rota: "gerencia-clientes-empresas",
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
      visibilidadeTimes,
      modulosContratados,
      tiposPermitidos,
      sci2_cliId,
      sci2_cliNome,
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

    const uenData = uenDoc.data() || {};
    const uenResponsavelNome = uenData.nome || "";
    const diretoriaResponsavelId =
      uenData.diretoriaID || uenData.diretoriaId || "";
    let diretoriaResponsavelNome = "";
    if (diretoriaResponsavelId) {
      const dirDoc = await adminDb
        .collection("diretorias")
        .doc(diretoriaResponsavelId)
        .get();
      if (dirDoc.exists) {
        diretoriaResponsavelNome = dirDoc.data()?.nome || "";
      }
    }

    const normalizedNome = nome.trim();
    const normalizedCor =
      typeof corSistema === "string" && corSistema.trim()
        ? corSistema.trim()
        : "#3b82f6";

    const sanitizedTimes = sanitizeTimes(times);
    const sanitizedVisibilidadeTimes = sanitizeVisibilidadeTimes(
      visibilidadeTimes,
      sanitizedTimes
    );
    const sanitizedModulos = sanitizeModulos(modulosContratados);
    const sanitizedTipos = sanitizeTiposPermitidos(tiposPermitidos);
    const sanitizedSci2 = sanitizeSci2Link(sci2_cliId, sci2_cliNome);
    const criadoEm = Timestamp.now();

    const docData = {
      nome: normalizedNome,
      corSistema: normalizedCor,
      uenResponsavelId: uenResponsavelId.trim(),
      uenResponsavelNome,
      diretoriaResponsavelId,
      diretoriaResponsavelNome,
      times: sanitizedTimes,
      visibilidadeTimes: sanitizedVisibilidadeTimes,
      modulosContratados: sanitizedModulos,
      tiposPermitidos: sanitizedTipos,
      ...sanitizedSci2,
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
      rota: "gerencia-clientes-empresas",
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
      visibilidadeTimes,
      modulosContratados,
      tiposPermitidos,
      sci2_cliId,
      sci2_cliNome,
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

    let uenResponsavelNome = undefined;
    let diretoriaResponsavelId = undefined;
    let diretoriaResponsavelNome = undefined;
    if (typeof uenResponsavelId === "string" && uenResponsavelId.trim()) {
      const uenDoc = await adminDb
        .collection("uens")
        .doc(uenResponsavelId.trim())
        .get();
      if (uenDoc.exists) {
        const uenData = uenDoc.data() || {};
        uenResponsavelNome = uenData.nome || "";
        diretoriaResponsavelId =
          uenData.diretoriaID || uenData.diretoriaId || "";
        diretoriaResponsavelNome = "";
        if (diretoriaResponsavelId) {
          const dirDoc = await adminDb
            .collection("diretorias")
            .doc(diretoriaResponsavelId)
            .get();
          if (dirDoc.exists) {
            diretoriaResponsavelNome = dirDoc.data()?.nome || "";
          }
        }
      }
    }

    const sanitizedTimesPatch =
      times !== undefined ? sanitizeTimes(times) : undefined;

    const updatePayload = {
      nome: nome.trim(),
      ...(typeof corSistema === "string" && corSistema.trim()
        ? { corSistema: corSistema.trim() }
        : {}),
      ...(typeof uenResponsavelId === "string" && uenResponsavelId.trim()
        ? { uenResponsavelId: uenResponsavelId.trim() }
        : {}),
      ...(uenResponsavelNome !== undefined ? { uenResponsavelNome } : {}),
      ...(diretoriaResponsavelId !== undefined
        ? { diretoriaResponsavelId }
        : {}),
      ...(diretoriaResponsavelNome !== undefined
        ? { diretoriaResponsavelNome }
        : {}),
      ...(sanitizedTimesPatch !== undefined
        ? { times: sanitizedTimesPatch }
        : {}),
      ...(visibilidadeTimes !== undefined && sanitizedTimesPatch !== undefined
        ? {
            visibilidadeTimes: sanitizeVisibilidadeTimes(
              visibilidadeTimes,
              sanitizedTimesPatch
            ),
          }
        : {}),
      ...(modulosContratados !== undefined
        ? { modulosContratados: sanitizeModulos(modulosContratados) }
        : {}),
      ...(tiposPermitidos !== undefined
        ? { tiposPermitidos: sanitizeTiposPermitidos(tiposPermitidos) }
        : {}),
      ...(sci2_cliId !== undefined || sci2_cliNome !== undefined
        ? sanitizeSci2Link(sci2_cliId, sci2_cliNome)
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
      rota: "gerencia-clientes-empresas",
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

