import { NextResponse } from "next/server";
import { adminDb, FieldValue } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getRequiredRoutePermission, hasPermission } from "@/lib/access";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const PERMISSAO_CONFIGURAR = "configurar_webmonitoramento";

const MODULO_TO_CONFIG_KEY = {
  monitoramentoWebSentimento: "sentimento",
  monitoramentoWebCargas: "cargas",
  monitoramentoWebRedesSociais: "redesSociais",
  monitoramentoWebMarketplace: "marketplace",
};

const WEBMONITORAMENTO_MODULOS = Object.keys(MODULO_TO_CONFIG_KEY);

function getRoutePermission() {
  return getRequiredRoutePermission("/webmonitoramento/configuracao") || null;
}

function getModulosContratadosAtivos(modulosContratados) {
  if (!modulosContratados || typeof modulosContratados !== "object") {
    return [];
  }
  return WEBMONITORAMENTO_MODULOS.filter(
    (mod) => modulosContratados?.[mod]?.ativo === true
  );
}

function sanitizeCidadesInteresse(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, 160);
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= 300) break;
  }

  return result;
}

// Palavra única em minúsculas
function sanitizeKeywords(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim().replace(/\s+/g, "").toLocaleLowerCase("pt-BR").slice(0, 100);
    if (!cleaned) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= 500) break;
  }

  return result;
}

// Até 3 keywords existentes em keywords
function sanitizeTopKeywords(value, validKeywords) {
  if (!Array.isArray(value) || !Array.isArray(validKeywords)) return [];
  const validSet = new Set(validKeywords);
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim().replace(/\s+/g, "").toLocaleLowerCase("pt-BR");
    if (!cleaned || !validSet.has(cleaned) || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= 3) break;
  }

  return result;
}

function sanitizeQueries(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const rawClassif = item.classificacao ?? item["classificação"] ?? "";
    const rawExpr = item.expressao ?? item["expressão"] ?? "";

    const classificacao =
      typeof rawClassif === "string" ? rawClassif.trim().slice(0, 120) : "";
    const expressao =
      typeof rawExpr === "string" ? rawExpr.trim().slice(0, 500) : "";

    if (!classificacao || !expressao) continue;

    const dedupKey = `${classificacao.toLocaleLowerCase("pt-BR")}::${expressao.toLocaleLowerCase("pt-BR")}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    result.push({ classificacao, expressao });
    if (result.length >= 300) break;
  }

  return result;
}

// Sempre salva com # na frente, removendo # extras e espaços
function sanitizeHashtags(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const body = item.trim().replace(/^#+/, "").replace(/\s+/g, "").slice(0, 100);
    if (!body) continue;
    const formatted = `#${body}`;
    const key = formatted.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(formatted);
    if (result.length >= 500) break;
  }

  return result;
}

// Sempre salva SEM o @ na frente
function sanitizePerfis(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const body = item.trim().replace(/^@+/, "").replace(/\s+/g, "").slice(0, 100);
    if (!body) continue;
    const key = body.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(body);
    if (result.length >= 500) break;
  }

  return result;
}

function slugifyLocation(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 100);
}

function slugifyIdPart(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function sanitizeOptionalPrice(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed =
    typeof value === "number"
      ? value
      : Number(String(value).trim().replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
}

function sanitizeMarketplacePlatformList(platformKey, rawList) {
  if (!Array.isArray(rawList)) return [];
  const seenKeys = new Set();
  const seenIds = new Set();
  const result = [];

  for (let idx = 0; idx < rawList.length; idx += 1) {
    const item = rawList[idx];
    if (!item || typeof item !== "object") continue;

    const query =
      typeof item.query === "string"
        ? item.query.trim().replace(/\s+/g, " ").slice(0, 160)
        : "";
    const cidade =
      typeof item.cidade === "string" ? item.cidade.trim().slice(0, 120) : "";
    const uf =
      typeof item.uf === "string"
        ? item.uf.trim().toUpperCase().slice(0, 2)
        : "";

    if (!query || !cidade || uf.length !== 2) continue;

    const location = slugifyLocation(cidade) || slugifyLocation(item.location);
    const olxState = uf.toLowerCase();

    let minPrice = sanitizeOptionalPrice(item.minPrice);
    let maxPrice = sanitizeOptionalPrice(item.maxPrice);
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      [minPrice, maxPrice] = [maxPrice, minPrice];
    }

    const enabled = item.enabled !== false;

    const dedupKey = [
      query.toLocaleLowerCase("pt-BR"),
      uf,
      cidade.toLocaleLowerCase("pt-BR"),
      minPrice ?? "",
      maxPrice ?? "",
    ].join("::");

    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    let id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim().slice(0, 120)
        : `${platformKey}_${slugifyIdPart(query) || "busca"}_${location || "br"}-${olxState}_${idx + 1}`;

    if (seenIds.has(id)) {
      id = `${id}_${idx + 1}`;
    }
    seenIds.add(id);

    result.push({
      id,
      query,
      cidade,
      uf,
      location,
      olxState,
      minPrice,
      maxPrice,
      enabled,
    });

    if (result.length >= 300) break;
  }

  return result;
}

function sanitizeTipoConfig(configKey, rawEntry = {}) {
  const entry = rawEntry && typeof rawEntry === "object" ? rawEntry : {};

  if (configKey === "redesSociais") {
    return {
      hashtags: sanitizeHashtags(entry.hashtags),
      keywords: sanitizeKeywords(entry.keywords),
      perfis: sanitizePerfis(entry.perfis),
    };
  }

  if (configKey === "marketplace") {
    return {
      facebook: sanitizeMarketplacePlatformList("facebook", entry.facebook),
      olx: sanitizeMarketplacePlatformList("olx", entry.olx),
      mercadolivre: sanitizeMarketplacePlatformList(
        "mercadolivre",
        entry.mercadolivre
      ),
    };
  }

  // sentimento e cargas seguem o mesmo padrão
  const keywords = sanitizeKeywords(entry.keywords);
  return {
    cidadesInteresse: sanitizeCidadesInteresse(entry.cidadesInteresse),
    keywords,
    query: sanitizeQueries(entry.query),
    topKeywords: sanitizeTopKeywords(entry.topKeywords, keywords),
  };
}

function normalizeConfigForModulos(rawConfig = {}, modulosAtivos = []) {
  const result = {};
  for (const mod of modulosAtivos) {
    const configKey = MODULO_TO_CONFIG_KEY[mod];
    if (!configKey) continue;
    result[configKey] = sanitizeTipoConfig(configKey, rawConfig?.[configKey]);
  }
  return result;
}

async function resolveUserContext(access) {
  const uid = access.uid;
  const userSnap = await getUsuarioDocSnapshot(uid, { role: access.role });
  const userData = userSnap?.exists ? userSnap.data() || {} : {};

  const userClienteId =
    typeof userData.clienteId === "string" && userData.clienteId.trim()
      ? userData.clienteId.trim()
      : null;

  const isUsuarioCliente = Boolean(userClienteId);
  const podeConfigurarInterno =
    !isUsuarioCliente &&
    hasPermission(access, PERMISSAO_CONFIGURAR, {
      strict: true,
    });

  return {
    uid,
    nome: userData.nome || "",
    email: userData.email || "",
    userClienteId,
    isUsuarioCliente,
    podeConfigurarInterno,
  };
}

// GET /api/webmonitoramento/configuracao
// Lê webmonitoramento.config diretamente do documento do cliente em clientes/{clienteId}
export async function GET(request) {
  try {
    const auth = await authorize({ rota: getRoutePermission(), request });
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

    const ctx = await resolveUserContext(auth.access);

    // Usuário interno precisa explicitamente da permissão configurar_webmonitoramento (inclusive admin)
    if (!ctx.isUsuarioCliente && !ctx.podeConfigurarInterno) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui a permissão configurar_webmonitoramento para configurar o webmonitoramento de clientes.",
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";
    const onlyConfig = searchParams.get("onlyConfig") === "1";

    let clientesDisponiveis = [];
    let targetClienteId = null;
    let targetClienteData = null;

    if (ctx.isUsuarioCliente) {
      targetClienteId = ctx.userClienteId;
      const clienteSnap = await adminDb
        .collection("clientes")
        .doc(targetClienteId)
        .get();

      if (!clienteSnap.exists) {
        return NextResponse.json(
          {
            code: "NOT_FOUND",
            error: "O cliente vinculado ao seu usuário não foi encontrado.",
          },
          { status: 404 }
        );
      }

      targetClienteData = clienteSnap.data() || {};
    } else {
      if (!onlyConfig) {
        const clientesSnap = await adminDb.collection("clientes").get();
        clientesSnap.forEach((doc) => {
          const data = doc.data() || {};
          const modulosAtivos = getModulosContratadosAtivos(
            data.modulosContratados
          );
          if (modulosAtivos.length === 0) return;

          clientesDisponiveis.push({
            id: doc.id,
            nome: data.nome || "Cliente sem nome",
            corSistema: data.corSistema || "#3b82f6",
            modulosAtivos,
          });
        });

        clientesDisponiveis.sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR")
        );
      }

      targetClienteId = queryClienteId || null;

      if (targetClienteId) {
        const clienteSnap = await adminDb
          .collection("clientes")
          .doc(targetClienteId)
          .get();

        if (!clienteSnap.exists) {
          return NextResponse.json(
            {
              code: "NOT_FOUND",
              error: "O cliente selecionado não foi encontrado.",
            },
            { status: 404 }
          );
        }

        targetClienteData = clienteSnap.data() || {};
      }
    }

    if (!targetClienteId || !targetClienteData) {
      return NextResponse.json({
        usuario: {
          uid: ctx.uid,
          nome: ctx.nome,
          email: ctx.email,
          isAdmin: auth.access.isAdmin,
          isInterno: !ctx.isUsuarioCliente,
          clienteId: ctx.userClienteId,
          podeConfigurarInterno: ctx.podeConfigurarInterno,
        },
        clientesDisponiveis,
        cliente: null,
        config: {},
        updatedAt: null,
      });
    }

    const modulosAtivos = getModulosContratadosAtivos(
      targetClienteData.modulosContratados
    );

    const webmon =
      targetClienteData.webmonitoramento &&
      typeof targetClienteData.webmonitoramento === "object"
        ? targetClienteData.webmonitoramento
        : {};
    const rawConfig =
      webmon.config && typeof webmon.config === "object" ? webmon.config : {};

    const config = normalizeConfigForModulos(rawConfig, modulosAtivos);
    const updatedAt =
      webmon?.updatedAt && typeof webmon.updatedAt.toDate === "function"
        ? webmon.updatedAt.toDate().toISOString()
        : null;

    return NextResponse.json({
      usuario: {
        uid: ctx.uid,
        nome: ctx.nome,
        email: ctx.email,
        isAdmin: auth.access.isAdmin,
        isInterno: !ctx.isUsuarioCliente,
        clienteId: ctx.userClienteId,
        podeConfigurarInterno: ctx.podeConfigurarInterno,
      },
      ...(!onlyConfig ? { clientesDisponiveis } : {}),
      cliente: {
        id: targetClienteId,
        nome: targetClienteData.nome || "Cliente",
        corSistema: targetClienteData.corSistema || "#3b82f6",
        modulosAtivos,
      },
      config,
      updatedAt,
    });
  } catch (error) {
    console.error(
      "[WEBMONITORAMENTO_CONFIG_GET]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar as configurações do webmonitoramento.",
      },
      { status: 500 }
    );
  }
}

// PUT /api/webmonitoramento/configuracao -> Salva em clientes/{clienteId} -> webmonitoramento.config.{sentimento|cargas|redesSociais}
export async function PUT(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: getRoutePermission(), request });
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

    const ctx = await resolveUserContext(auth.access);

    if (!ctx.isUsuarioCliente && !ctx.podeConfigurarInterno) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui a permissão configurar_webmonitoramento para salvar configurações.",
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Payload inválido." },
        { status: 400 }
      );
    }

    const targetClienteId = ctx.isUsuarioCliente
      ? ctx.userClienteId
      : typeof body.clienteId === "string"
      ? body.clienteId.trim()
      : "";

    if (!targetClienteId) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Selecione um cliente para salvar as configurações.",
        },
        { status: 400 }
      );
    }

    const clienteRef = adminDb.collection("clientes").doc(targetClienteId);
    const clienteSnap = await clienteRef.get();

    if (!clienteSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Cliente não encontrado." },
        { status: 404 }
      );
    }

    const clienteData = clienteSnap.data() || {};
    const modulosAtivos = getModulosContratadosAtivos(
      clienteData.modulosContratados
    );

    if (modulosAtivos.length === 0) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Este cliente não possui módulos de webmonitoramento contratados.",
        },
        { status: 403 }
      );
    }

    const incomingConfig =
      body.config && typeof body.config === "object" ? body.config : {};

    const sanitizedConfig = normalizeConfigForModulos(
      incomingConfig,
      modulosAtivos
    );

    const existingConfig =
      clienteData?.webmonitoramento?.config &&
      typeof clienteData.webmonitoramento.config === "object"
        ? clienteData.webmonitoramento.config
        : {};

    // Preserva configurações de tipos eventualmente desativados e atualiza os ativos
    const mergedConfig = {
      ...existingConfig,
      ...sanitizedConfig,
    };

    await clienteRef.update({
      "webmonitoramento.config": mergedConfig,
      "webmonitoramento.updatedAt": FieldValue.serverTimestamp(),
      "webmonitoramento.updatedByUid": ctx.uid,
      "webmonitoramento.updatedByNome": ctx.nome,
    });

    await auditLog("webmonitoramento_config_atualizada", {
      ip,
      atualizadoPorUid: ctx.uid,
      isUsuarioCliente: ctx.isUsuarioCliente,
      clienteId: targetClienteId,
      clienteNome: clienteData.nome || "",
      modulosAtualizados: modulosAtivos,
    });

    return NextResponse.json({
      ok: true,
      clienteId: targetClienteId,
      config: sanitizedConfig,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "[WEBMONITORAMENTO_CONFIG_PUT]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar as configurações do webmonitoramento.",
      },
      { status: 500 }
    );
  }
}
