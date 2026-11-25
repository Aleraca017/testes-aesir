import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { serializeGeoPoint } from "@/lib/geopoint";
import {
  HOUVE_ALTERACOES_OPCOES,
  TIPOS_GABINETE_OPCOES,
  TIPOS_REDE_OPCOES,
  TIPOS_SERVICO_RELATORIO_OPCOES,
  SUB_STATUS_RELATORIO_OPCOES,
} from "@/constants/relatorio-campo-schema";

const COLLECTION_NAME = "relatorios_manutencao";

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function parseTimestampInput(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T12:00:00.000-03:00`
    : trimmed;
  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime())) return null;
  return Timestamp.fromDate(parsed);
}

function buildMapsLinkFromGeo(latlong) {
  const geo = serializeGeoPoint(latlong);
  if (!geo) return "";
  return `https://www.google.com/maps?q=${geo.latitude},${geo.longitude}`;
}

export function formatRelatorioSummary(id, data = {}) {
  const db = data.dadosBasicos && typeof data.dadosBasicos === "object" ? data.dadosBasicos : {};
  return {
    id,
    status: typeof data.status === "string" ? data.status : "Pendente",
    tokenValido: Boolean(data.tokenValido),
    criadoEm: serializeTimestamp(data.criadoEm),
    atualizadoEm: serializeTimestamp(data.atualizadoEm),
    criadoPorNome: typeof data.criadoPorNome === "string" ? data.criadoPorNome : "",
    dadosBasicos: {
      siteId: db.siteId || "",
      siteNome: db.siteNome || "",
      codigoMsan: db.codigoMsan || "",
      caUtilizado: db.caUtilizado || "",
      contemGradil: Boolean(db.contemGradil),
      dataInicio: serializeTimestamp(db.dataInicio),
      dataFotos: serializeTimestamp(db.dataFotos),
      dataFim: serializeTimestamp(db.dataFim),
      detentoraSite: db.detentoraSite || "",
      enderecoSite: db.enderecoSite || "",
      gradeGpon: Boolean(db.gradeGpon),
      "houveAlterações": db["houveAlterações"] || db.houveAlteracoes || "",
      linkMaps: db.linkMaps || "",
      qtdMsan: Number.isFinite(Number(db.qtdMsan)) ? Math.trunc(Number(db.qtdMsan)) : 0,
      tipoGabinete: db.tipoGabinete || "",
      tipoRede: db.tipoRede || "",
      tipoServico: db.tipoServico || "",
      subStatus: db.subStatus || "",
      prestadorId: db.prestadorId || "",
      prestadorNome: db.prestadorNome || "",
    },
  };
}

// GET /api/inteligencia/telecom/manutencao/relatorios
// - padrão: lista últimos 50 relatórios
// - ?scope=sites: carrega sites_odeen sob demanda
// - ?scope=prestadores: carrega tecnicos_internos (db 'interno') sob demanda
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

      const snap = await adminDb.collection("sites_odeen").get();
      const sites = [];
      snap.forEach((doc) => {
        const d = doc.data() || {};
        if (d.ativo === false) return;
        const end = d.endereco && typeof d.endereco === "object" ? d.endereco : {};
        sites.push({
          id: doc.id,
          nome: typeof d.nome === "string" ? d.nome : "",
          msan: typeof d.msan === "string" ? d.msan : "",
          detentora: typeof d.detentora === "string" ? d.detentora : "",
          endereco: typeof end.extenso === "string" ? end.extenso : "",
          uf: typeof end.uf === "string" ? end.uf : "",
          linkMaps: buildMapsLinkFromGeo(end.latlong),
        });
      });

      sites.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ sites });
    }

    if (scope === "prestadores") {
      if (!adminDb) {
        return NextResponse.json(
          { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
          { status: 503 }
        );
      }

      const snap = await adminDb.collection("tecnicos_internos").get();
      const prestadores = [];
      snap.forEach((doc) => {
        const d = doc.data() || {};
        if (d.ativo === false) return;
        const nome =
          (typeof d.nome === "string" && d.nome.trim()) ||
          (typeof d.nomeCompleto === "string" && d.nomeCompleto.trim()) ||
          (typeof d.email === "string" && d.email.trim()) ||
          doc.id;
        prestadores.push({
          id: doc.id,
          nome,
          documento: typeof d.documento === "string" ? d.documento : "",
          telefone: typeof d.telefone === "string" ? d.telefone : "",
        });
      });

      prestadores.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ prestadores });
    }

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco 'centrais' indisponível." },
        { status: 503 }
      );
    }

    const snap = await centraisDb
      .collection(COLLECTION_NAME)
      .orderBy("criadoEm", "desc")
      .limit(50)
      .get();

    const relatorios = [];
    snap.forEach((doc) => {
      relatorios.push(formatRelatorioSummary(doc.id, doc.data()));
    });

    return NextResponse.json({ relatorios });
  } catch (error) {
    console.error("[RELATORIOS_MANUTENCAO_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao consultar relatórios." },
      { status: 500 }
    );
  }
}

// POST /api/inteligencia/telecom/manutencao/relatorios
// Cria um novo relatório com status 'Pendente', token criptografado com SHA-256 e tokenValido = true
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!adminDb || !centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço de banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const raw = body?.dadosBasicos && typeof body.dadosBasicos === "object"
      ? body.dadosBasicos
      : body;

    const siteId = typeof raw?.siteId === "string" ? raw.siteId.trim() : "";
    if (!siteId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione um site." },
        { status: 400 }
      );
    }

    const siteSnap = await adminDb.collection("sites_odeen").doc(siteId).get();
    if (!siteSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Site selecionado não foi encontrado." },
        { status: 404 }
      );
    }

    const siteData = siteSnap.data() || {};
    const siteEnd =
      siteData.endereco && typeof siteData.endereco === "object"
        ? siteData.endereco
        : {};

    const prestadorId =
      typeof raw?.prestadorId === "string" ? raw.prestadorId.trim() : "";
    let prestadorNome =
      typeof raw?.prestadorNome === "string" ? raw.prestadorNome.trim() : "";

    if (!prestadorId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione o prestador responsável." },
        { status: 400 }
      );
    }

    const prestSnap = await adminDb
      .collection("tecnicos_internos")
      .doc(prestadorId)
      .get();
    if (prestSnap.exists) {
      const pData = prestSnap.data() || {};
      prestadorNome =
        (typeof pData.nome === "string" && pData.nome.trim()) ||
        (typeof pData.nomeCompleto === "string" && pData.nomeCompleto.trim()) ||
        prestadorNome ||
        prestadorId;
    }

    const dataInicioTs = parseTimestampInput(raw?.dataInicio);
    const dataFotosTs = parseTimestampInput(raw?.dataFotos);
    const dataFimTs = parseTimestampInput(raw?.dataFim);

    if (!dataInicioTs || !dataFotosTs || !dataFimTs) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Preencha Data de Início, Data das Fotos e Data de Fim.",
        },
        { status: 400 }
      );
    }

    const houveAlteracoesVal =
      typeof (raw?.["houveAlterações"] ?? raw?.houveAlteracoes) === "string"
        ? (raw?.["houveAlterações"] ?? raw?.houveAlteracoes).trim()
        : "";
    if (!HOUVE_ALTERACOES_OPCOES.includes(houveAlteracoesVal)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione se houve alterações." },
        { status: 400 }
      );
    }

    const tipoGabinete =
      typeof raw?.tipoGabinete === "string" ? raw.tipoGabinete.trim() : "";
    if (!TIPOS_GABINETE_OPCOES.includes(tipoGabinete)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione um tipo de gabinete válido." },
        { status: 400 }
      );
    }

    const tipoRede =
      typeof raw?.tipoRede === "string" ? raw.tipoRede.trim() : "";
    if (!TIPOS_REDE_OPCOES.includes(tipoRede)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione um tipo de rede válido." },
        { status: 400 }
      );
    }

    const tipoServico =
      typeof raw?.tipoServico === "string" ? raw.tipoServico.trim() : "";
    if (!TIPOS_SERVICO_RELATORIO_OPCOES.includes(tipoServico)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione um tipo de serviço válido." },
        { status: 400 }
      );
    }

    const subStatus =
      typeof raw?.subStatus === "string" ? raw.subStatus.trim() : "";
    if (!SUB_STATUS_RELATORIO_OPCOES.includes(subStatus)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione um sub-status válido." },
        { status: 400 }
      );
    }

    const qtdMsanParsed = Number.parseInt(String(raw?.qtdMsan ?? "0"), 10);
    const qtdMsan = Number.isFinite(qtdMsanParsed) && qtdMsanParsed >= 0 ? qtdMsanParsed : 0;

    // Gera token secreto aleatório e salva apenas o hash SHA-256 no Firestore
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");

    const session = await getSession();
    const criadoPorNome =
      session?.name || session?.email || auth.access?.uid || "Usuário";
    const agora = Timestamp.now();

    const docData = {
      criadoEm: agora,
      atualizadoEm: agora,
      criadoPorUid: auth.access.uid,
      criadoPorNome,
      status: "Pendente",
      token: tokenHash,
      tokenValido: true,
      dadosBasicos: {
        siteId,
        siteNome: typeof siteData.nome === "string" ? siteData.nome : "",
        codigoMsan: typeof siteData.msan === "string" ? siteData.msan : "",
        caUtilizado:
          typeof raw?.caUtilizado === "string" ? raw.caUtilizado.trim() : "",
        contemGradil: Boolean(raw?.contemGradil),
        dataInicio: dataInicioTs,
        dataFotos: dataFotosTs,
        dataFim: dataFimTs,
        detentoraSite:
          typeof siteData.detentora === "string" ? siteData.detentora : "",
        enderecoSite:
          typeof siteEnd.extenso === "string" ? siteEnd.extenso : "",
        gradeGpon: Boolean(raw?.gradeGpon),
        "houveAlterações": houveAlteracoesVal,
        linkMaps: buildMapsLinkFromGeo(siteEnd.latlong),
        qtdMsan,
        tipoGabinete,
        tipoRede,
        tipoServico,
        subStatus,
        prestadorId,
        prestadorNome,
      },
    };

    const docRef = await centraisDb.collection(COLLECTION_NAME).add(docData);

    await auditLog("relatorio_manutencao_criado", {
      ip,
      uid: auth.access.uid,
      relatorioId: docRef.id,
      siteId,
      prestadorId,
      tipoServico,
    });

    return NextResponse.json(
      {
        success: true,
        relatorio: formatRelatorioSummary(docRef.id, docData),
        rawToken,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[RELATORIOS_MANUTENCAO_POST]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível criar o relatório." },
      { status: 500 }
    );
  }
}
