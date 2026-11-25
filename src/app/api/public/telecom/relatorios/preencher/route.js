import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { adminStorage, centraisDb, Timestamp } from "@/lib/firebase";
import { extractBearerToken } from "@/lib/api-token";
import {
  auditLog,
  checkRateLimit,
  getClientIp,
  isSameOrigin,
  registerFailure,
} from "@/lib/security";
import { DEFAULT_RELATORIO_CAMPO_SCHEMA } from "@/constants/relatorio-campo-schema";

const COLLECTION_NAME = "relatorios_manutencao";
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_BYTES = 45 * 1024 * 1024; // 45 MB

function sanitizeFileName(name) {
  if (typeof name !== "string" || !name.trim()) return "midia";
  return name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");
}

function verifyTokenHash(rawToken, storedHexHash) {
  if (
    typeof rawToken !== "string" ||
    !rawToken ||
    typeof storedHexHash !== "string" ||
    !/^[a-f0-9]{64}$/i.test(storedHexHash)
  ) {
    return false;
  }
  const candidateBuf = createHash("sha256").update(rawToken).digest();
  const expectedBuf = Buffer.from(storedHexHash, "hex");
  if (candidateBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(candidateBuf, expectedBuf);
}

async function authenticatePublicRelatorio(request, id) {
  const ip = getClientIp(request);
  const rateKey = `pub_relatorio:${ip}`;
  const rate = checkRateLimit(rateKey);
  if (rate.limited) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          code: "RATE_LIMITED",
          error: "Muitas tentativas inválidas. Aguarde alguns minutos.",
        },
        { status: 429 }
      ),
    };
  }

  const rawToken = extractBearerToken(request);
  if (!id || !rawToken) {
    registerFailure(rateKey);
    return {
      ok: false,
      response: NextResponse.json(
        { code: "UNAUTHORIZED", error: "Link ou credencial ausente." },
        { status: 401 }
      ),
    };
  }

  if (!centraisDb) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço temporariamente indisponível." },
        { status: 503 }
      ),
    };
  }

  const docRef = centraisDb.collection(COLLECTION_NAME).doc(id);
  const docSnap = await docRef.get();
  if (!docSnap.exists) {
    registerFailure(rateKey);
    return {
      ok: false,
      response: NextResponse.json(
        { code: "NOT_FOUND", error: "Relatório não encontrado." },
        { status: 404 }
      ),
    };
  }

  const data = docSnap.data() || {};
  if (!data.tokenValido || data.status !== "Pendente") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          code: "TOKEN_EXPIRED",
          error:
            data.status && data.status !== "Pendente"
              ? "Este relatório já foi preenchido e enviado."
              : "Este link de preenchimento não é mais válido.",
        },
        { status: 410 }
      ),
    };
  }

  if (!verifyTokenHash(rawToken, data.token)) {
    registerFailure(rateKey);
    await auditLog("relatorio_publico_token_invalido", { ip, relatorioId: id });
    return {
      ok: false,
      response: NextResponse.json(
        { code: "UNAUTHORIZED", error: "Token de acesso inválido." },
        { status: 401 }
      ),
    };
  }

  return { ok: true, docRef, data, ip };
}

async function loadActiveSchema() {
  try {
    const cfgSnap = await centraisDb
      .collection("config_telecom")
      .doc("relatorio_campo_schema")
      .get();
    if (cfgSnap.exists) {
      const cfg = cfgSnap.data();
      if (Array.isArray(cfg?.fases) && cfg.fases.length > 0) {
        return cfg.fases;
      }
    }
  } catch {
    // fallback silencioso para o schema padrão
  }
  return DEFAULT_RELATORIO_CAMPO_SCHEMA;
}

async function resolveEnderecoReverso(lat, lng) {
  const baseUrl = process.env.BUSCA_LTLN_API_URL?.trim();
  if (baseUrl) {
    try {
      const targetUrl = new URL(baseUrl);
      targetUrl.searchParams.set("lat", String(lat));
      targetUrl.searchParams.set("lng", String(lng));
      targetUrl.searchParams.set("limit", "1");

      const res = await fetch(targetUrl.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      const json = await res.json().catch(() => null);
      const first =
        Array.isArray(json?.results) && json.results.length > 0
          ? json.results[0]
          : null;
      if (first) {
        const parts = [
          first.address,
          first.district,
          first.city && first.state
            ? `${first.city} - ${String(first.state).toUpperCase()}`
            : first.city || first.state,
          first.cep ? `CEP ${first.cep}` : "",
        ]
          .map((s) => (typeof s === "string" ? s.trim() : ""))
          .filter(Boolean);
        if (parts.length > 0) {
          return parts.join(", ");
        }
      }
    } catch {
      // Continua para fallback vazio
    }
  }
  return "";
}

// GET /api/public/telecom/relatorios/preencher?id=...
// Exige header Authorization: Bearer <rawToken>
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    const action = (searchParams.get("action") || "").trim();

    const authCheck = await authenticatePublicRelatorio(request, id);
    if (!authCheck.ok) return authCheck.response;

    if (action === "reverse_geocode") {
      const lat = Number(String(searchParams.get("lat") || "").replace(",", "."));
      const lng = Number(String(searchParams.get("lng") || "").replace(",", "."));
      if (
        !Number.isFinite(lat) ||
        lat < -90 ||
        lat > 90 ||
        !Number.isFinite(lng) ||
        lng < -180 ||
        lng > 180
      ) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Coordenadas inválidas." },
          { status: 400 }
        );
      }

      const enderecoExtenso = await resolveEnderecoReverso(lat, lng);
      return NextResponse.json({
        enderecoExtenso:
          enderecoExtenso ||
          authCheck.data?.dadosBasicos?.enderecoSite ||
          `Lat ${lat.toFixed(6)}, Lng ${lng.toFixed(6)}`,
      });
    }

    const db = authCheck.data?.dadosBasicos || {};
    const schema = await loadActiveSchema();

    return NextResponse.json({
      relatorio: {
        id,
        siteNome: db.siteNome || "",
        codigoMsan: db.codigoMsan || "",
        enderecoSite: db.enderecoSite || "",
        tipoGabinete: db.tipoGabinete || "",
        tipoRede: db.tipoRede || "",
        tipoServico: db.tipoServico || "",
        prestadorNome: db.prestadorNome || "",
      },
      schema,
    });
  } catch (error) {
    console.error("[RELATORIO_PUBLICO_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao validar relatório." },
      { status: 500 }
    );
  }
}

// POST /api/public/telecom/relatorios/preencher?id=...
// - multipart/form-data: upload de foto ou vídeo para Firebase Storage
// - application/json: salva preenchimentoCampo, muda status para 'campoPreenchido' e invalida o token
export async function POST(request) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();

    const authCheck = await authenticatePublicRelatorio(request, id);
    if (!authCheck.ok) return authCheck.response;

    const contentType = request.headers.get("content-type") || "";

    // Upload individual de foto ou vídeo para o Storage
    if (contentType.includes("multipart/form-data")) {
      if (!adminStorage) {
        return NextResponse.json(
          { code: "SERVER_ERROR", error: "Serviço de Storage indisponível." },
          { status: 503 }
        );
      }

      const formData = await request.formData();
      const file = formData.get("file");
      const campoId = sanitizeFileName(String(formData.get("campoId") || "item"));

      if (!file || typeof file.arrayBuffer !== "function" || file.size <= 0) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Arquivo inválido ou vazio." },
          { status: 400 }
        );
      }

      const mime = String(file.type || "").toLowerCase();
      const isImage = mime.startsWith("image/");
      const isVideo = mime.startsWith("video/");

      if (!isImage && !isVideo) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Apenas arquivos de imagem ou vídeo são permitidos.",
          },
          { status: 400 }
        );
      }

      if (isImage && file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "A imagem excede o limite de 15 MB." },
          { status: 400 }
        );
      }
      if (isVideo && file.size > MAX_VIDEO_BYTES) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "O vídeo excede o limite de 45 MB." },
          { status: 400 }
        );
      }

      const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim();
      const bucket = bucketName
        ? adminStorage.bucket(bucketName)
        : adminStorage.bucket();

      const safeName = sanitizeFileName(file.name || (isVideo ? "video.webm" : "foto.jpg"));
      const storagePath = `relatorios_manutencao/${id}/${campoId}_${Date.now()}_${safeName}`;
      const downloadToken = randomUUID();
      const buffer = Buffer.from(await file.arrayBuffer());

      const fileRef = bucket.file(storagePath);
      await fileRef.save(buffer, {
        resumable: false,
        contentType: mime,
        metadata: {
          contentType: mime,
          metadata: {
            firebaseStorageDownloadTokens: downloadToken,
            relatorioId: id,
            campoId,
          },
        },
      });

      const encodedPath = encodeURIComponent(storagePath);
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;

      return NextResponse.json({
        success: true,
        midia: {
          nome: file.name || safeName,
          tipo: mime,
          tamanho: file.size,
          storagePath,
          url,
          enviadoEm: new Date().toISOString(),
        },
      });
    }

    // Finalização do preenchimento em campo
    const body = await request.json().catch(() => ({}));
    const respostas =
      body?.respostas && typeof body.respostas === "object" ? body.respostas : null;

    if (!respostas) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Dados do preenchimento ausentes." },
        { status: 400 }
      );
    }

    const schema = await loadActiveSchema();

    // Validação das fases e obrigatoriedades (fotos e vídeo da Fase 4)
    for (const fase of schema) {
      const respFase = respostas[fase.id] || {};
      for (const campo of fase.campos || []) {
        const valor = respFase[campo.id];

        if (campo.tipo === "checklist_buttons") {
          if (campo.obrigatorio && (!Array.isArray(valor) || valor.length === 0)) {
            return NextResponse.json(
              {
                code: "INVALID_INPUT",
                error: `Selecione ao menos um item em "${campo.label}" (${fase.titulo}).`,
              },
              { status: 400 }
            );
          }
        } else if (campo.tipo === "photo_only") {
          if (campo.obrigatorio && !valor?.foto?.url) {
            return NextResponse.json(
              {
                code: "INVALID_INPUT",
                error: `Envie a foto obrigatória em "${campo.label}" (${fase.titulo}).`,
              },
              { status: 400 }
            );
          }
        } else if (campo.tipo === "conditional_photo") {
          if (campo.obrigatorio && typeof valor?.possui !== "boolean") {
            return NextResponse.json(
              {
                code: "INVALID_INPUT",
                error: `Responda Sim ou Não em "${campo.label}" (${fase.titulo}).`,
              },
              { status: 400 }
            );
          }
          const exigeFoto =
            valor?.possui === true || Boolean(campo.fotoObrigatoriaMesmoSeNao);
          if (campo.obrigatorio && exigeFoto && !valor?.foto?.url) {
            return NextResponse.json(
              {
                code: "INVALID_INPUT",
                error: `A foto em "${campo.label}" (${fase.titulo}) é obrigatória.`,
              },
              { status: 400 }
            );
          }
        } else if (campo.tipo === "battery_interconnection") {
          if (campo.obrigatorio && typeof valor?.possui !== "boolean") {
            return NextResponse.json(
              {
                code: "INVALID_INPUT",
                error: `Informe se houve interligação de baterias (${fase.titulo}).`,
              },
              { status: 400 }
            );
          }
          if (valor?.possui === true) {
            if (!valor?.foto?.url) {
              return NextResponse.json(
                {
                  code: "INVALID_INPUT",
                  error: `Envie a foto da interligação de baterias (${fase.titulo}).`,
                },
                { status: 400 }
              );
            }
            if (campo.videoObrigatorioSeSim && !valor?.video?.url) {
              return NextResponse.json(
                {
                  code: "INVALID_INPUT",
                  error: `Grave ou envie o vídeo da interligação de baterias (${fase.titulo}).`,
                },
                { status: 400 }
              );
            }
          }
        }
      }
    }

    const agora = Timestamp.now();
    const preenchimentoCampo = {
      fases: respostas,
      dispositivoModo: body?.dispositivoModo === "mobile" ? "mobile" : "desktop",
      localizacaoCapturada:
        body?.localizacaoCapturada && typeof body.localizacaoCapturada === "object"
          ? {
              latitude: Number(body.localizacaoCapturada.latitude) || null,
              longitude: Number(body.localizacaoCapturada.longitude) || null,
              enderecoExtenso:
                typeof body.localizacaoCapturada.enderecoExtenso === "string"
                  ? body.localizacaoCapturada.enderecoExtenso
                  : "",
            }
          : null,
      preenchidoEm: agora,
    };

    await authCheck.docRef.update({
      preenchimentoCampo,
      status: "campoPreenchido",
      tokenValido: false,
      atualizadoEm: agora,
    });

    await auditLog("relatorio_manutencao_campo_preenchido", {
      ip: authCheck.ip,
      relatorioId: id,
      dispositivoModo: preenchimentoCampo.dispositivoModo,
    });

    return NextResponse.json({
      success: true,
      status: "campoPreenchido",
    });
  } catch (error) {
    console.error("[RELATORIO_PUBLICO_POST]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao salvar preenchimento de campo." },
      { status: 500 }
    );
  }
}
