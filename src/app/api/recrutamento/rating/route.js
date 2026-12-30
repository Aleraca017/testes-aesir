import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  RATING_MAX_PERGUNTA_LENGTH,
  RATING_MAX_ROTULO_LENGTH,
  RATING_PERGUNTA_SLOTS,
  RATING_PERGUNTAS_COUNT,
  createEmptyRatingPerguntas,
  isInteligenciaDiretoria,
  isRatingConfigComplete,
  normalizeRatingPerguntas,
  normalizeUenKey,
} from "@/lib/agente-rating";
import {
  RATING_CONFIG_COLLECTION,
  listBancoPerguntas,
  loadInteligenciaDiretoriasAndUens,
} from "@/lib/agente-rating-server";

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") {
    const d = ts.toDate();
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof ts === "string") return ts;
  return null;
}

// GET /api/recrutamento/rating -> Lista diretorias/UENs da Inteligência (DIPS), configs e banco de perguntas
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "recrutamento-rating", request });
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

    const [dipsData, configsSnap, bancoPerguntas] = await Promise.all([
      loadInteligenciaDiretoriasAndUens(),
      adminDb.collection(RATING_CONFIG_COLLECTION).get(),
      listBancoPerguntas(),
    ]);

    const configByUenId = new Map();
    const configByUenNome = new Map();
    configsSnap.forEach((doc) => {
      const d = doc.data() || {};
      const perguntas = normalizeRatingPerguntas(d.perguntas);
      const entry = {
        id: doc.id,
        uenId:
          typeof d.uenId === "string" && d.uenId.trim()
            ? d.uenId.trim()
            : doc.id,
        uenNome: typeof d.uenNome === "string" ? d.uenNome.trim() : "",
        uenNomeNormalizado:
          typeof d.uenNomeNormalizado === "string" && d.uenNomeNormalizado.trim()
            ? d.uenNomeNormalizado.trim()
            : normalizeUenKey(d.uenNome || ""),
        perguntas,
        configured: isRatingConfigComplete(perguntas),
        atualizadoEm: serializeTimestamp(d.atualizadoEm),
        atualizadoPorNome:
          typeof d.atualizadoPorNome === "string" ? d.atualizadoPorNome : "",
      };
      configByUenId.set(doc.id, entry);
      if (entry.uenId) configByUenId.set(entry.uenId, entry);
      if (entry.uenNomeNormalizado) {
        configByUenNome.set(entry.uenNomeNormalizado, entry);
      }
    });

    const uens = dipsData.uens.map((u) => {
      const normNome = normalizeUenKey(u.nome);
      const cfg =
        configByUenId.get(u.id) ||
        (normNome ? configByUenNome.get(normNome) : null) ||
        null;

      const perguntas = cfg ? cfg.perguntas : createEmptyRatingPerguntas();
      const preenchidas = perguntas.filter(
        (p) => p.pergunta.trim().length > 0
      ).length;

      return {
        id: u.id,
        nome: u.nome,
        diretoriaID: u.diretoriaID,
        diretoriaNome: u.diretoriaNome,
        configured: Boolean(cfg?.configured),
        preenchidas,
        perguntas,
        atualizadoEm: cfg?.atualizadoEm || null,
        atualizadoPorNome: cfg?.atualizadoPorNome || "",
      };
    });

    return NextResponse.json({
      diretorias: dipsData.diretorias,
      uens,
      bancoPerguntas,
    });
  } catch (error) {
    console.error("[RECRUTAMENTO_RATING_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar configurações de Rating por UEN.",
      },
      { status: 500 }
    );
  }
}

// PUT /api/recrutamento/rating -> Salva as 5 perguntas de Rating para uma UEN da Diretoria de Inteligência (DIPS)
export async function PUT(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "recrutamento-rating", request });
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

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { code: "INVALID_BODY", error: "Dados inválidos para salvar o rating." },
        { status: 400 }
      );
    }

    const uenId = typeof body.uenId === "string" ? body.uenId.trim() : "";
    if (!uenId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione uma UEN válida." },
        { status: 400 }
      );
    }

    const [uenSnap, userSnap] = await Promise.all([
      adminDb.collection("uens").doc(uenId).get(),
      adminDb.collection("usuarios").doc(auth.access.uid).get(),
    ]);

    if (!uenSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "A UEN selecionada não foi encontrada." },
        { status: 404 }
      );
    }

    const uenData = uenSnap.data() || {};
    const diretoriaId = String(
      uenData.diretoriaID || uenData.diretoriaId || ""
    ).trim();
    const dirSnap = diretoriaId
      ? await adminDb.collection("diretorias").doc(diretoriaId).get()
      : null;
    const diretoriaNome = dirSnap?.exists
      ? String(dirSnap.data()?.nome || "").trim()
      : "";

    if (!isInteligenciaDiretoria(diretoriaNome)) {
      return NextResponse.json(
        {
          code: "UEN_NOT_DIPS",
          error:
            "Por ora, a configuração de Rating está disponível apenas para UENs da Diretoria de Inteligência (DIPS).",
        },
        { status: 400 }
      );
    }

    const uenNome = String(uenData.nome || "").trim();
    const uenNomeNormalizado = normalizeUenKey(uenNome);

    const rawPerguntas = Array.isArray(body.perguntas) ? body.perguntas : [];
    if (rawPerguntas.length !== RATING_PERGUNTAS_COUNT) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: `É obrigatório informar exatamente ${RATING_PERGUNTAS_COUNT} perguntas para a UEN.`,
        },
        { status: 400 }
      );
    }

    const perguntas = [];
    for (let i = 0; i < RATING_PERGUNTAS_COUNT; i += 1) {
      const slotId = RATING_PERGUNTA_SLOTS[i];
      const item =
        rawPerguntas.find((p) => p?.id === slotId) || rawPerguntas[i] || {};

      const rotuloRaw =
        typeof item.rotuloCurto === "string" ? item.rotuloCurto.trim() : "";
      const perguntaRaw =
        typeof item.pergunta === "string" ? item.pergunta.trim() : "";
      const bancoPerguntaId =
        typeof item.bancoPerguntaId === "string" && item.bancoPerguntaId.trim()
          ? item.bancoPerguntaId.trim()
          : "";

      if (!perguntaRaw) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `Preencha o texto da pergunta ${i + 1} antes de salvar.`,
          },
          { status: 400 }
        );
      }

      if (perguntaRaw.length > RATING_MAX_PERGUNTA_LENGTH) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `A pergunta ${i + 1} deve ter no máximo ${RATING_MAX_PERGUNTA_LENGTH} caracteres.`,
          },
          { status: 400 }
        );
      }

      if (rotuloRaw.length > RATING_MAX_ROTULO_LENGTH) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `O rótulo curto da pergunta ${i + 1} deve ter no máximo ${RATING_MAX_ROTULO_LENGTH} caracteres.`,
          },
          { status: 400 }
        );
      }

      perguntas.push({
        id: slotId,
        rotuloCurto: rotuloRaw,
        pergunta: perguntaRaw,
        ...(bancoPerguntaId ? { bancoPerguntaId } : {}),
      });
    }

    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const atualizadoPorNome =
      (typeof userData.nome === "string" && userData.nome.trim()) ||
      auth.access.email ||
      "Usuário";
    const agora = Timestamp.now();

    const docData = {
      uenId: uenSnap.id,
      uenNome,
      uenNomeNormalizado,
      diretoriaId,
      diretoriaNome,
      perguntas,
      atualizadoEm: agora,
      atualizadoPorUid: auth.access.uid,
      atualizadoPorNome,
    };

    await adminDb
      .collection(RATING_CONFIG_COLLECTION)
      .doc(uenSnap.id)
      .set(docData, { merge: true });

    await auditLog("rating_uen_configurado", {
      ip,
      uid: auth.access.uid,
      uenId: uenSnap.id,
      uenNome,
      diretoriaNome,
      qtdPerguntas: perguntas.length,
    });

    return NextResponse.json({
      success: true,
      config: {
        id: uenSnap.id,
        uenId: uenSnap.id,
        uenNome,
        uenNomeNormalizado,
        diretoriaID: diretoriaId,
        diretoriaNome,
        configured: true,
        preenchidas: RATING_PERGUNTAS_COUNT,
        perguntas,
        atualizadoEm: agora.toDate().toISOString(),
        atualizadoPorNome,
      },
    });
  } catch (error) {
    console.error("[RECRUTAMENTO_RATING_PUT]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar a configuração de Rating da UEN.",
      },
      { status: 500 }
    );
  }
}
