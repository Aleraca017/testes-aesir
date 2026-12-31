import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { parseSafeInt, toTrimmedString } from "@/lib/pagamentos";
import {
  AGENTES_COLLECTION,
  PAGAMENTOS_COLLECTION,
  TECNICOS_COLLECTION,
  canLancarPagamentosSci2,
  canLancarPagamentosSoft,
  formatPagamentoResponse,
} from "@/lib/pagamentos-server";

const ROTA_PERMISSAO = "inteligencia-financeiro-lancamentos";
const DEFAULT_INITIAL_LIMIT = 40;
const DEFAULT_MORE_LIMIT = 20;
const MAX_QUERY_LIMIT = 500;
const SCAN_BATCH_SIZE = 100;
const MAX_SCAN_DOCS = 1500;

const DEFAULT_UENS = ["NS", "NST", "NID"];
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function buildAcoesDisponiveis(access) {
  return {
    verDetalhesAvancados: hasPermission(access, "ver_dados_sensiveis", {
      strict: true,
    }),
    lancarSoft: canLancarPagamentosSoft(access),
    lancarSci2: canLancarPagamentosSci2(access),
  };
}

function parseBrtDayStart(dateStr) {
  if (!dateStr || !ISO_DATE_RE.test(dateStr)) return null;
  const d = new Date(`${dateStr}T00:00:00.000-03:00`);
  if (Number.isNaN(d.getTime())) return null;
  return Timestamp.fromDate(d);
}

function parseBrtDayEnd(dateStr) {
  if (!dateStr || !ISO_DATE_RE.test(dateStr)) return null;
  const d = new Date(`${dateStr}T23:59:59.999-03:00`);
  if (Number.isNaN(d.getTime())) return null;
  return Timestamp.fromDate(d);
}

async function fetchContagensPorUen() {
  if (!adminDb) return { NS: 0, NST: 0, NID: 0 };

  const results = await Promise.all(
    DEFAULT_UENS.map((uen) =>
      adminDb
        .collection(PAGAMENTOS_COLLECTION)
        .where("uenNome", "==", uen)
        .count()
        .get()
        .then((snap) => [uen, snap?.data?.()?.count ?? 0])
        .catch(() => [uen, 0])
    )
  );

  return Object.fromEntries(results);
}

// GET /api/inteligencia/financeiro/lancamentos
// - ?scope=filtros -> retorna agentes, clientes e contagens totais por UEN (NS, NST, NID)
// - padrão -> lista pagamentos da UEN selecionada (40 por padrão, +20 via cursorId) com filtros de agente, cliente e período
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
    const scope = toTrimmedString(searchParams.get("scope")).toLowerCase();

    if (scope === "filtros") {
      const [agentesSnap, tecnicosSnap, clientesSnap, contagensUen] =
        await Promise.all([
          adminDb
            .collection(AGENTES_COLLECTION)
            .select("nome", "nomeGrupo", "sci2Id", "ativo")
            .get(),
          adminDb
            .collection(TECNICOS_COLLECTION)
            .select("nome", "documento", "chavePix", "ativo")
            .get(),
          adminDb
            .collection("clientes")
            .select("nome", "corSistema")
            .get(),
          fetchContagensPorUen(),
        ]);

      const agentes = [];
      agentesSnap.forEach((doc) => {
        const d = doc.data() || {};
        const nome = toTrimmedString(d.nome);
        if (!nome) return;
        agentes.push({
          id: doc.id,
          nome,
          nomeGrupo: toTrimmedString(d.nomeGrupo),
          sci2Id: parseSafeInt(d.sci2Id),
          ativo: d.ativo !== false,
        });
      });
      agentes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      const tecnicos = [];
      tecnicosSnap.forEach((doc) => {
        const d = doc.data() || {};
        const nome = toTrimmedString(d.nome);
        if (!nome) return;
        tecnicos.push({
          id: doc.id,
          nome,
          documento: toTrimmedString(d.documento),
          chavePix: toTrimmedString(d.chavePix),
          ativo: d.ativo !== false,
        });
      });
      tecnicos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      const clientes = [];
      clientesSnap.forEach((doc) => {
        const d = doc.data() || {};
        const nome = toTrimmedString(d.nome);
        if (!nome) return;
        clientes.push({
          id: doc.id,
          nome,
          corSistema: toTrimmedString(d.corSistema) || "#3b82f6",
        });
      });
      clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return NextResponse.json({
        agentes,
        tecnicos,
        clientes,
        contagensUen,
        acoesDisponiveis: buildAcoesDisponiveis(auth.access),
      });
    }

    const rawUen = toTrimmedString(searchParams.get("uen")).toUpperCase();
    const uen = DEFAULT_UENS.includes(rawUen) ? rawUen : "NS";
    const apoioId = toTrimmedString(searchParams.get("apoioId"));
    const clienteId = toTrimmedString(searchParams.get("clienteId"));
    const inicioRaw = toTrimmedString(searchParams.get("inicio"));
    const fimRaw = toTrimmedString(searchParams.get("fim"));
    const cursorId = toTrimmedString(searchParams.get("cursorId"));

    const limitParam = Number.parseInt(searchParams.get("limit") || "", 10);
    const defaultLimit = cursorId ? DEFAULT_MORE_LIMIT : DEFAULT_INITIAL_LIMIT;
    const queryLimit =
      Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(limitParam, MAX_QUERY_LIMIT)
        : defaultLimit;

    const startTs = inicioRaw ? parseBrtDayStart(inicioRaw) : null;
    const endTs = fimRaw ? parseBrtDayEnd(fimRaw) : null;

    if (inicioRaw && !startTs) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Data inicial inválida." },
        { status: 400 }
      );
    }
    if (fimRaw && !endTs) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Data final inválida." },
        { status: 400 }
      );
    }
    if (startTs && endTs && startTs.toMillis() > endTs.toMillis()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "A data inicial não pode ser posterior à data final.",
        },
        { status: 400 }
      );
    }

    let baseQuery = adminDb.collection(PAGAMENTOS_COLLECTION);
    if (startTs) {
      baseQuery = baseQuery.where("criadoEm", ">=", startTs);
    }
    if (endTs) {
      baseQuery = baseQuery.where("criadoEm", "<=", endTs);
    }
    baseQuery = baseQuery.orderBy("criadoEm", "desc");

    let scanCursor = null;
    if (cursorId) {
      const cursorSnap = await adminDb
        .collection(PAGAMENTOS_COLLECTION)
        .doc(cursorId)
        .get();
      if (!cursorSnap.exists) {
        return NextResponse.json(
          {
            code: "INVALID_CURSOR",
            error: "Referência de paginação não encontrada.",
          },
          { status: 400 }
        );
      }
      scanCursor = cursorSnap;
    }

    // Varre em lotes usando apenas o índice simples de criadoEm (sem exigir índices compostos)
    const matchedDocs = [];
    let scannedTotal = 0;
    let exhausted = false;
    let lastScannedDoc = null;

    while (matchedDocs.length < queryLimit + 1 && scannedTotal < MAX_SCAN_DOCS) {
      const remainingScan = MAX_SCAN_DOCS - scannedTotal;
      const batchSize = Math.min(SCAN_BATCH_SIZE, remainingScan);

      let batchQuery = baseQuery.limit(batchSize);
      if (scanCursor) {
        batchQuery = batchQuery.startAfter(scanCursor);
      }

      const snap = await batchQuery.get();
      if (snap.empty) {
        exhausted = true;
        break;
      }

      for (const doc of snap.docs) {
        lastScannedDoc = doc;
        const d = doc.data() || {};

        const docUen = toTrimmedString(d.uenNome).toUpperCase();
        if (docUen !== uen) continue;

        if (apoioId && toTrimmedString(d.apoioId) !== apoioId) continue;

        if (clienteId) {
          const docClienteId =
            d.clienteId !== null && d.clienteId !== undefined
              ? String(d.clienteId).trim()
              : "";
          if (docClienteId !== clienteId) continue;
        }

        matchedDocs.push(doc);
        if (matchedDocs.length >= queryLimit + 1) {
          break;
        }
      }

      scannedTotal += snap.docs.length;
      scanCursor = snap.docs[snap.docs.length - 1];

      if (snap.docs.length < batchSize) {
        exhausted = true;
        break;
      }
    }

    const hasMoreByMatches = matchedDocs.length > queryLimit;
    const pageDocs = hasMoreByMatches
      ? matchedDocs.slice(0, queryLimit)
      : matchedDocs;

    const hasMore = hasMoreByMatches || !exhausted;
    const nextCursorId = hasMoreByMatches
      ? pageDocs[pageDocs.length - 1]?.id || null
      : !exhausted
      ? lastScannedDoc?.id || null
      : null;

    const pagamentos = pageDocs.map((doc) =>
      formatPagamentoResponse(doc.id, doc.data())
    );

    const contagensUen = !cursorId ? await fetchContagensPorUen() : undefined;

    return NextResponse.json({
      uen,
      pagamentos,
      hasMore,
      nextCursorId,
      ...(contagensUen ? { contagensUen } : {}),
      acoesDisponiveis: buildAcoesDisponiveis(auth.access),
    });
  } catch (error) {
    console.error("[INTELIGENCIA_FINANCEIRO_LANCAMENTOS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar os pagamentos financeiros.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/financeiro/lancamentos
// Body: { pagamentoId: string, modo: "soft" | "sci2" }
// - modo "soft": exige permissão estrita `lancar_pagamentos_soft` (inclusive admin),
//   altera status para "lancado" e registra lancadoPor e lancadoEm.
// - modo "sci2": exige permissão estrita `lancar_pagamentos_sci2` (inclusive admin),
//   reservado para a integração oficial com o SCi2.
export async function PATCH(request) {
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

    let body = null;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { code: "INVALID_JSON", error: "Corpo da requisição inválido." },
        { status: 400 }
      );
    }

    const pagamentoId = toTrimmedString(body?.pagamentoId);
    const modo = toTrimmedString(body?.modo).toLowerCase();

    if (!pagamentoId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do pagamento é obrigatório." },
        { status: 400 }
      );
    }

    if (modo !== "soft" && modo !== "sci2") {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Modo de lançamento inválido. Use 'soft' ou 'sci2'.",
        },
        { status: 400 }
      );
    }

    if (modo === "sci2") {
      if (!canLancarPagamentosSci2(auth.access)) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "Você não possui permissão para realizar lançamento oficial no SCi2.",
          },
          { status: 403 }
        );
      }

      return NextResponse.json(
        {
          code: "NOT_IMPLEMENTED",
          error:
            "A integração de lançamento oficial no SCi2 ainda será configurada.",
        },
        { status: 501 }
      );
    }

    // Modo Soft
    if (!canLancarPagamentosSoft(auth.access)) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não possui permissão para realizar lançamento soft.",
        },
        { status: 403 }
      );
    }

    const pagRef = adminDb.collection(PAGAMENTOS_COLLECTION).doc(pagamentoId);
    const userRef = adminDb.collection("usuarios").doc(auth.access.uid);

    const [pagSnap, userSnap] = await Promise.all([pagRef.get(), userRef.get()]);

    if (!pagSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Pagamento não encontrado." },
        { status: 404 }
      );
    }

    const pagData = pagSnap.data() || {};
    const statusAtual = toTrimmedString(pagData.status).toLowerCase();
    if (statusAtual === "lancado") {
      return NextResponse.json(
        {
          code: "ALREADY_LAUNCHED",
          error: "Este pagamento já se encontra com status Lançado.",
        },
        { status: 409 }
      );
    }

    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const lancadoPor =
      toTrimmedString(userData.nome) ||
      toTrimmedString(userData.email) ||
      toTrimmedString(auth.access.email) ||
      "Usuário";
    const lancadoPorEmail =
      toTrimmedString(userData.email) || toTrimmedString(auth.access.email);

    const agora = Timestamp.now();
    const updatePayload = {
      status: "lancado",
      lancadoPor,
      lancadoPorId: auth.access.uid,
      lancadoPorEmail,
      lancadoEm: agora,
      lancamentoTipo: "soft",
      atualizadoEm: agora,
    };

    await pagRef.update(updatePayload);

    return NextResponse.json({
      ok: true,
      pagamento: formatPagamentoResponse(pagSnap.id, {
        ...pagData,
        ...updatePayload,
      }),
    });
  } catch (error) {
    console.error(
      "[INTELIGENCIA_FINANCEIRO_LANCAMENTOS_PATCH]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar o status do pagamento.",
      },
      { status: 500 }
    );
  }
}
