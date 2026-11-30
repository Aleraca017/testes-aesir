import { NextResponse } from "next/server";
import { Filter } from "firebase-admin/firestore";
import { adminDb, FieldValue, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  FEED_SELECT_FIELDS,
  MODULO_FEED_CONFIG,
  getFeedRoutePermission,
  getModulosContratadosAtivos,
  getWebmonFirestore,
  mapFeedDoc,
  normalizeSentimento,
  resolveFeedUserContext,
} from "@/lib/webmonitoramento-feed";

const SENTIMENTOS_VALIDOS = new Set(["POSITIVO", "NEUTRO", "NEGATIVO"]);

function parseDateParam(dateStr, isEndOfDay = false) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return null;
  }
  const suffix = isEndOfDay ? "T23:59:59.999-03:00" : "T00:00:00.000-03:00";
  const ms = new Date(`${dateStr.trim()}${suffix}`).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function getDefaultDateRangeMs() {
  const now = Date.now();
  const brOffsetMs = -3 * 60 * 60 * 1000;
  const brNow = new Date(now + brOffsetMs);
  const pad = (n) => String(n).padStart(2, "0");
  const todayStr = `${brNow.getUTCFullYear()}-${pad(brNow.getUTCMonth() + 1)}-${pad(brNow.getUTCDate())}`;

  const endMs = parseDateParam(todayStr, true) ?? now;
  const startDate = new Date(endMs - 6 * 24 * 60 * 60 * 1000 + brOffsetMs);
  const startStr = `${startDate.getUTCFullYear()}-${pad(startDate.getUTCMonth() + 1)}-${pad(startDate.getUTCDate())}`;
  const startMs = parseDateParam(startStr, false) ?? endMs - 7 * 24 * 60 * 60 * 1000;

  return { startMs, endMs, startStr, endStr: todayStr };
}

async function queryFeedDocuments({
  db,
  collectionName,
  clienteId,
  startMs,
  endMs,
}) {
  const colRef = db.collection(collectionName);
  const startTs = Timestamp.fromMillis(startMs);
  const endTs = Timestamp.fromMillis(endMs);

  // Tenta primeiro por clienteId (ID principal do cliente no sistema) + range de data
  try {
    const snap = await colRef
      .where("clienteId", "==", clienteId)
      .where("dataPublicacao", ">=", startTs)
      .where("dataPublicacao", "<=", endTs)
      .select(...FEED_SELECT_FIELDS)
      .limit(2000)
      .get();
    if (!snap.empty) return snap.docs;
  } catch (err) {
    const isMissingIndex =
      err?.code === 9 ||
      String(err?.message || "").includes("FAILED_PRECONDITION") ||
      String(err?.message || "").includes("requires an index");
    if (!isMissingIndex) throw err;
  }

  // Fallback unificado buscando tanto clienteId quanto cliente_id (sem exigir índice composto)
  const unifiedSnap = await colRef
    .where(
      Filter.or(
        Filter.where("clienteId", "==", clienteId),
        Filter.where("cliente_id", "==", clienteId)
      )
    )
    .select(...FEED_SELECT_FIELDS)
    .limit(2000)
    .get();

  return unifiedSnap.docs;
}

export async function GET(request) {
  try {
    const auth = await authorize({ rota: getFeedRoutePermission(), request });
    if (!auth.ok) return auth.response;

    const webmonDb = getWebmonFirestore();
    if (!adminDb || !webmonDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const ctx = await resolveFeedUserContext(auth.access);

    if (!ctx.isUsuarioCliente && !ctx.podeVisualizarInterno) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não possui permissão para visualizar o feed de clientes.",
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const queryClienteId = searchParams.get("clienteId")?.trim() || "";
    const queryModulo = searchParams.get("modulo")?.trim() || "";
    const docId = searchParams.get("docId")?.trim() || "";
    const onlyFeed = searchParams.get("onlyFeed") === "1";

    // Leitura sob demanda do texto completo de uma única notícia
    if (docId) {
      const targetClienteId = ctx.isUsuarioCliente
        ? ctx.userClienteId
        : queryClienteId;

      if (!targetClienteId || !MODULO_FEED_CONFIG[queryModulo]) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Parâmetros inválidos." },
          { status: 400 }
        );
      }

      const modInfo = MODULO_FEED_CONFIG[queryModulo];
      const singleSnap = await webmonDb
        .collection(modInfo.collection)
        .doc(docId)
        .get();

      if (!singleSnap.exists) {
        return NextResponse.json(
          { code: "NOT_FOUND", error: "Publicação não encontrada." },
          { status: 404 }
        );
      }

      const rawData = singleSnap.data() || {};
      if (ctx.isUsuarioCliente) {
        const owners = [rawData.clienteId, rawData.cliente_id]
          .filter((v) => typeof v === "string" && v.trim())
          .map((v) => v.trim());
        if (owners.length > 0 && !owners.includes(ctx.userClienteId)) {
          return NextResponse.json(
            { code: "FORBIDDEN", error: "Acesso negado a esta publicação." },
            { status: 403 }
          );
        }
      }

      return NextResponse.json({
        item: mapFeedDoc(singleSnap, { includeFullText: true }),
      });
    }

    const defaultRange = getDefaultDateRangeMs();
    const deParam = searchParams.get("de")?.trim() || "";
    const ateParam = searchParams.get("ate")?.trim() || "";

    const startMs = parseDateParam(deParam, false) ?? defaultRange.startMs;
    const endMs = parseDateParam(ateParam, true) ?? defaultRange.endMs;
    const effectiveStartMs = Math.min(startMs, endMs);
    const effectiveEndMs = Math.max(startMs, endMs);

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
      if (!onlyFeed) {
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
          isInterno: !ctx.isUsuarioCliente,
          podeEditarSentimento: ctx.podeEditarSentimento,
        },
        clientesDisponiveis,
        cliente: null,
        moduloAtivo: null,
        cidadesInteresse: [],
        classificacoesConfiguradas: [],
        periodo: {
          de: deParam || defaultRange.startStr,
          ate: ateParam || defaultRange.endStr,
        },
        items: [],
        serverNowMs: Date.now(),
      });
    }

    const modulosAtivos = getModulosContratadosAtivos(
      targetClienteData.modulosContratados
    );

    if (modulosAtivos.length === 0) {
      return NextResponse.json({
        usuario: {
          uid: ctx.uid,
          nome: ctx.nome,
          isInterno: !ctx.isUsuarioCliente,
          podeEditarSentimento: ctx.podeEditarSentimento,
        },
        ...(!onlyFeed ? { clientesDisponiveis } : {}),
        cliente: {
          id: targetClienteId,
          nome: targetClienteData.nome || "Cliente",
          corSistema: targetClienteData.corSistema || "#3b82f6",
          modulosAtivos: [],
        },
        moduloAtivo: null,
        cidadesInteresse: [],
        classificacoesConfiguradas: [],
        periodo: {
          de: deParam || defaultRange.startStr,
          ate: ateParam || defaultRange.endStr,
        },
        items: [],
        serverNowMs: Date.now(),
      });
    }

    const activeModulo = modulosAtivos.includes(queryModulo)
      ? queryModulo
      : modulosAtivos[0];

    const modInfo = MODULO_FEED_CONFIG[activeModulo];
    const rawModuloConfig =
      targetClienteData?.webmonitoramento?.config?.[modInfo.configKey] || {};

    let cidadesInteresse = [];
    let classificacoesConfiguradas = [];

    if (modInfo.configKey === "marketplace") {
      const cidadesMap = new Map();
      const buscasMap = new Map();

      for (const plat of ["facebook", "olx", "mercadolivre"]) {
        const list = Array.isArray(rawModuloConfig?.[plat])
          ? rawModuloConfig[plat]
          : [];
        for (const entry of list) {
          if (!entry || typeof entry !== "object" || entry.enabled === false) {
            continue;
          }
          const q = typeof entry.query === "string" ? entry.query.trim() : "";
          if (q && !buscasMap.has(q.toLocaleLowerCase("pt-BR"))) {
            buscasMap.set(q.toLocaleLowerCase("pt-BR"), q);
          }
          const cid =
            typeof entry.cidade === "string" ? entry.cidade.trim() : "";
          const uf =
            typeof entry.uf === "string" ? entry.uf.trim().toUpperCase() : "";
          if (cid && uf) {
            const formatted = `${cid} - ${uf}`;
            if (!cidadesMap.has(formatted.toLocaleLowerCase("pt-BR"))) {
              cidadesMap.set(formatted.toLocaleLowerCase("pt-BR"), formatted);
            }
          }
        }
      }

      cidadesInteresse = Array.from(cidadesMap.values());
      classificacoesConfiguradas = Array.from(buscasMap.values());
    } else {
      cidadesInteresse = Array.isArray(rawModuloConfig.cidadesInteresse)
        ? rawModuloConfig.cidadesInteresse
        : [];

      classificacoesConfiguradas = Array.from(
        new Set(
          (Array.isArray(rawModuloConfig.query) ? rawModuloConfig.query : [])
            .map((q) =>
              typeof q?.classificacao === "string" ? q.classificacao.trim() : ""
            )
            .filter(Boolean)
        )
      );
    }

    const docs = await queryFeedDocuments({
      db: webmonDb,
      collectionName: modInfo.collection,
      clienteId: targetClienteId,
      startMs: effectiveStartMs,
      endMs: effectiveEndMs,
    });

    const items = [];
    for (const docSnap of docs) {
      const mapped = mapFeedDoc(docSnap);
      if (!mapped.ts) continue;
      if (mapped.ts < effectiveStartMs || mapped.ts > effectiveEndMs) continue;
      items.push(mapped);
    }

    items.sort((a, b) => (b.ts || 0) - (a.ts || 0));

    return NextResponse.json({
      usuario: {
        uid: ctx.uid,
        nome: ctx.nome,
        isInterno: !ctx.isUsuarioCliente,
        podeEditarSentimento: ctx.podeEditarSentimento,
      },
      ...(!onlyFeed ? { clientesDisponiveis } : {}),
      cliente: {
        id: targetClienteId,
        nome: targetClienteData.nome || "Cliente",
        corSistema: targetClienteData.corSistema || "#3b82f6",
        modulosAtivos,
      },
      moduloAtivo: activeModulo,
      cidadesInteresse,
      classificacoesConfiguradas,
      periodo: {
        de: deParam || defaultRange.startStr,
        ate: ateParam || defaultRange.endStr,
      },
      items,
      serverNowMs: Date.now(),
    });
  } catch (error) {
    console.error(
      "[WEBMONITORAMENTO_FEED_GET]",
      error?.code,
      error?.message || error
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar o feed de publicações.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/webmonitoramento/feed -> Edita o sentimento da notícia e registra histórico no documento
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: getFeedRoutePermission(), request });
    if (!auth.ok) return auth.response;

    const webmonDb = getWebmonFirestore();
    if (!adminDb || !webmonDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const ctx = await resolveFeedUserContext(auth.access);

    // Exige explicitamente a permissão editar_sentimento_webmonitoramento (inclusive admin)
    if (!ctx.podeEditarSentimento) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você não possui a permissão editar_sentimento_webmonitoramento para alterar o sentimento.",
        },
        { status: 403 }
      );
    }

    if (!ctx.isUsuarioCliente && !ctx.podeVisualizarInterno) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não possui acesso ao feed de clientes.",
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const docId = typeof body?.docId === "string" ? body.docId.trim() : "";
    const modulo = typeof body?.modulo === "string" ? body.modulo.trim() : "";
    const rawSentimento =
      typeof body?.sentimento === "string"
        ? body.sentimento.trim().toUpperCase()
        : "";

    if (!docId || !MODULO_FEED_CONFIG[modulo] || !SENTIMENTOS_VALIDOS.has(rawSentimento)) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe docId, módulo e sentimento válido (POSITIVO, NEUTRO ou NEGATIVO).",
        },
        { status: 400 }
      );
    }

    const modInfo = MODULO_FEED_CONFIG[modulo];
    const docRef = webmonDb.collection(modInfo.collection).doc(docId);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Publicação não encontrada." },
        { status: 404 }
      );
    }

    const docData = docSnap.data() || {};

    if (ctx.isUsuarioCliente) {
      const owners = [docData.clienteId, docData.cliente_id]
        .filter((v) => typeof v === "string" && v.trim())
        .map((v) => v.trim());
      if (owners.length > 0 && !owners.includes(ctx.userClienteId)) {
        return NextResponse.json(
          { code: "FORBIDDEN", error: "Acesso negado a esta publicação." },
          { status: 403 }
        );
      }
    }

    const sentimentoAtual = normalizeSentimento(docData.sentimento);
    if (sentimentoAtual === rawSentimento) {
      return NextResponse.json({
        ok: true,
        unchanged: true,
        id: docId,
        sentimento: rawSentimento,
        sentimentoEditado: Boolean(docData.sentimentoEditado),
      });
    }

    const alteradoEm = Timestamp.now();

    await docRef.update({
      sentimento: rawSentimento,
      sentimentoEditado: true,
      sentimentoHistorico: FieldValue.arrayUnion({
        alteradoEm,
        de: sentimentoAtual,
        para: rawSentimento,
        usuarioEmail: ctx.email,
        usuarioNome: ctx.nome,
        usuarioUid: ctx.uid,
      }),
    });

    await auditLog("webmonitoramento_sentimento_editado", {
      ip,
      docId,
      modulo,
      collection: modInfo.collection,
      de: sentimentoAtual,
      para: rawSentimento,
      usuarioUid: ctx.uid,
      usuarioEmail: ctx.email,
    });

    return NextResponse.json({
      ok: true,
      id: docId,
      sentimento: rawSentimento,
      sentimentoEditado: true,
    });
  } catch (error) {
    console.error(
      "[WEBMONITORAMENTO_FEED_PATCH]",
      error?.code,
      error?.message || error
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar o sentimento da publicação.",
      },
      { status: 500 }
    );
  }
}
