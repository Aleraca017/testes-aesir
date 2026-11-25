import { NextResponse } from "next/server";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const COLLECTION_NAME = "checklists";
const SEIS_HORAS_MS = 6 * 60 * 60 * 1000;

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function countEquipamentosSite(data = {}) {
  const dispCount =
    data.dispositivos && typeof data.dispositivos === "object"
      ? Object.values(data.dispositivos).filter((d) => d?.ativo !== false).length
      : 0;

  if (dispCount > 0) return dispCount;

  const eq = data.equipamentosProtegidos;
  if (eq && typeof eq === "object") {
    if (Array.isArray(eq.equipamentos)) {
      const len = eq.equipamentos.filter(Boolean).length;
      if (len > 0) return len;
    }
    if (typeof eq.equipamento === "string" && eq.equipamento.trim()) {
      return eq.equipamento
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean).length;
    }
  }

  return 1;
}

function formatChecklistSummary(id, data = {}) {
  return {
    id,
    preenchidoPor:
      typeof data.preenchidoPor === "string" ? data.preenchidoPor : "",
    preenchidoEm: serializeTimestamp(data.preenchidoEm),
    totalSites: Number(data.totalSites || 0),
    sitesComAnormalidade: Number(data.sitesComAnormalidade || 0),
    equipamentosComAnormalidade: Number(
      data.equipamentosComAnormalidade || 0
    ),
    sites:
      data.sites && typeof data.sites === "object" && !Array.isArray(data.sites)
        ? data.sites
        : {},
  };
}

// GET /api/inteligencia/telecom/controle/checklists
// Verifica trava de 6h a partir do último checklist em 'centrais/checklists'.
// Se liberado, carrega sites ativos de 'sites_odeen' e envia o último checklist como base.
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!centraisDb || !adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const podeVerHistorico = hasPermission(
      auth.access,
      "historico_checklist",
      { strict: true }
    );

    const historicoSnap = await centraisDb
      .collection(COLLECTION_NAME)
      .orderBy("preenchidoEm", "desc")
      .limit(podeVerHistorico ? 20 : 1)
      .get();

    const historico = [];
    historicoSnap.forEach((doc) => {
      historico.push(formatChecklistSummary(doc.id, doc.data()));
    });

    const ultimoChecklist = historico[0] || null;
    const nowMs = Date.now();
    let bloqueado = false;
    let proximoPreenchimentoEm = null;
    let tempoRestanteMs = 0;

    if (ultimoChecklist?.preenchidoEm) {
      const ultimoMs = new Date(ultimoChecklist.preenchidoEm).getTime();
      if (Number.isFinite(ultimoMs)) {
        const liberacaoMs = ultimoMs + SEIS_HORAS_MS;
        if (nowMs < liberacaoMs) {
          bloqueado = true;
          tempoRestanteMs = liberacaoMs - nowMs;
          proximoPreenchimentoEm = new Date(liberacaoMs).toISOString();
        }
      }
    }

    // Economia de consultas: só carrega sites_odeen quando o preenchimento está liberado
    let sites = [];
    if (!bloqueado) {
      const sitesSnap = await adminDb.collection("sites_odeen").get();
      sitesSnap.forEach((doc) => {
        const data = doc.data() || {};
        if (data.ativo === false) return;
        const endereco =
          data.endereco && typeof data.endereco === "object"
            ? data.endereco
            : {};

        sites.push({
          id: doc.id,
          nome: typeof data.nome === "string" ? data.nome : "",
          msan: typeof data.msan === "string" ? data.msan : "",
          armario: typeof data.armario === "string" ? data.armario : "",
          clienteNome:
            typeof data.clienteNome === "string" ? data.clienteNome : "",
          uf: typeof endereco.uf === "string" ? endereco.uf : "",
          endereco:
            typeof endereco.extenso === "string" ? endereco.extenso : "",
          qtdEquipamentos: countEquipamentosSite(data),
        });
      });

      sites.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    }

    return NextResponse.json({
      bloqueado,
      proximoPreenchimentoEm,
      tempoRestanteMs,
      ultimoChecklist,
      historico: podeVerHistorico ? historico : [],
      minhasPermissoes: auth.access?.acoes || {},
      sites,
    });
  } catch (error) {
    console.error("[TELECOM_CHECKLISTS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar checklists.",
      },
      { status: 500 }
    );
  }
}

// POST /api/inteligencia/telecom/controle/checklists
// Salva um novo checklist na coleção 'checklists' (db 'centrais') respeitando a trava de 6h.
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

    const session = await getSession();
    if (!centraisDb || !adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    // Valida trava de 6h no servidor
    const ultimoSnap = await centraisDb
      .collection(COLLECTION_NAME)
      .orderBy("preenchidoEm", "desc")
      .limit(1)
      .get();

    let ultimoSitesMap = {};
    if (!ultimoSnap.empty) {
      const ultimoData = ultimoSnap.docs[0].data() || {};
      ultimoSitesMap =
        ultimoData.sites && typeof ultimoData.sites === "object"
          ? ultimoData.sites
          : {};
      const ultimoMs = ultimoData.preenchidoEm?.toDate
        ? ultimoData.preenchidoEm.toDate().getTime()
        : 0;
      if (ultimoMs && Date.now() < ultimoMs + SEIS_HORAS_MS) {
        const liberacao = new Date(ultimoMs + SEIS_HORAS_MS).toISOString();
        return NextResponse.json(
          {
            code: "CHECKLIST_LOCKED",
            error: "O checklist já foi preenchido nas últimas 6 horas.",
            proximoPreenchimentoEm: liberacao,
          },
          { status: 429 }
        );
      }
    }

    const body = await request.json().catch(() => ({}));
    const rawSites =
      body?.sites && typeof body.sites === "object" && !Array.isArray(body.sites)
        ? body.sites
        : null;

    if (!rawSites || Object.keys(rawSites).length === 0) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Nenhum site foi enviado no checklist.",
        },
        { status: 400 }
      );
    }

    // Carrega sites_odeen para validar IDs e contagem de equipamentos
    const sitesSnap = await adminDb.collection("sites_odeen").get();
    const sitesDbMap = new Map();
    sitesSnap.forEach((doc) => {
      const data = doc.data() || {};
      if (data.ativo === false) return;
      sitesDbMap.set(doc.id, {
        nome: typeof data.nome === "string" ? data.nome : "",
        msan: typeof data.msan === "string" ? data.msan : "",
        uf:
          data.endereco && typeof data.endereco.uf === "string"
            ? data.endereco.uf
            : "",
        qtdEquipamentos: countEquipamentosSite(data),
      });
    });

    const sitesPayload = {};
    let sitesComAnormalidade = 0;
    let equipamentosComAnormalidade = 0;

    for (const [siteId, dbSite] of sitesDbMap.entries()) {
      const info = rawSites[siteId];
      if (!info || info.verificado !== true) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `O site "${dbSite.nome}" ainda não foi aberto e confirmado no checklist.`,
          },
          { status: 400 }
        );
      }

      const semAnormalidades = info?.semAnormalidades !== false;
      const anormalidade = semAnormalidades
        ? ""
        : typeof info?.anormalidade === "string"
        ? info.anormalidade.trim()
        : "";

      if (!semAnormalidades && !anormalidade) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: `Descreva a anormalidade encontrada no site "${dbSite.nome}".`,
          },
          { status: 400 }
        );
      }

      if (!semAnormalidades) {
        sitesComAnormalidade += 1;
        equipamentosComAnormalidade += dbSite.qtdEquipamentos;
      }

      const anterior = ultimoSitesMap?.[siteId];
      const tinhaAnormalidadeAntes = Boolean(
        anterior && anterior.semAnormalidades === false
      );

      sitesPayload[siteId] = {
        siteId,
        siteNome: dbSite.nome,
        msan: dbSite.msan,
        uf: dbSite.uf,
        semAnormalidades,
        anormalidade,
        qtdEquipamentos: dbSite.qtdEquipamentos,
        resolvidoEmRelacaoAoAnterior:
          tinhaAnormalidadeAntes && semAnormalidades,
      };
    }

    const totalSites = Object.keys(sitesPayload).length;
    if (totalSites === 0) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Nenhum site válido encontrado para salvar o checklist.",
        },
        { status: 400 }
      );
    }

    const preenchidoPor =
      session?.name || session?.email || auth.access?.uid || "Usuário";
    const preenchidoEm = Timestamp.now();

    const docData = {
      sites: sitesPayload,
      preenchidoPor,
      preenchidoPorUid: auth.access?.uid || "",
      preenchidoEm,
      totalSites,
      sitesComAnormalidade,
      equipamentosComAnormalidade,
    };

    const docRef = await centraisDb.collection(COLLECTION_NAME).add(docData);

    await auditLog("checklist_telecom_criado", {
      ip,
      uid: auth.access.uid,
      checklistId: docRef.id,
      totalSites,
      sitesComAnormalidade,
      equipamentosComAnormalidade,
    });

    return NextResponse.json(
      {
        success: true,
        checklist: formatChecklistSummary(docRef.id, docData),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[TELECOM_CHECKLISTS_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar o checklist.",
      },
      { status: 500 }
    );
  }
}
