import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  enriquecerTrocasWfm,
  notificarPowerAutomateTrocaWfm,
} from "@/lib/trocas-wfm-server";

// GET /api/escalas/aprovar-trocas -> Lista todas as trocas WFM para supervisores
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "escalas-aprovar-trocas", request });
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

    const snap = await adminDb.collection("trocas_wfm").get();
    const trocas = await enriquecerTrocasWfm(snap.docs);

    const podeAprovarTrocas = hasPermission(
      auth.access,
      "aprovar_trocas_wfm"
    );

    return NextResponse.json({
      trocas,
      podeAprovarTrocas,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[APROVAR_TROCAS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar solicitações de troca.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/escalas/aprovar-trocas -> Aprovar ou recusar solicitação em "aguardando supervisor"
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não permitida." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "escalas-aprovar-trocas",
      acao: "aprovar_trocas_wfm",
      request,
    });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    const uid = session?.uid;
    if (!uid) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida." },
        { status: 401 }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const action = typeof body?.action === "string" ? body.action.trim() : "";

    if (!id || (action !== "aprovar" && action !== "recusar")) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          error: "Informe o identificador da troca e uma ação válida.",
        },
        { status: 400 }
      );
    }

    const trocaRef = adminDb.collection("trocas_wfm").doc(id);
    const [trocaSnap, supSnap] = await Promise.all([
      trocaRef.get(),
      adminDb.collection("usuarios").doc(uid).get(),
    ]);

    if (!trocaSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Solicitação de troca não encontrada." },
        { status: 404 }
      );
    }

    const docData = trocaSnap.data() || {};
    if (docData.status !== "aguardando supervisor") {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          error:
            "Apenas solicitações com status 'aguardando supervisor' podem ser avaliadas aqui.",
        },
        { status: 400 }
      );
    }

    const supData = supSnap.exists ? supSnap.data() : {};
    const supervisorNome =
      supData?.nome || session.name || session.email || "Supervisor";
    const agora = Timestamp.now();

    const updates =
      action === "aprovar"
        ? {
            status: "aprovado",
            aprovadoEm: agora,
            aprovadoPorNome: supervisorNome,
            aprovadoPorUid: uid,
            atualizadoEm: agora,
          }
        : {
            status: "cancelado",
            atualizadoEm: agora,
          };

    await trocaRef.update(updates);
    const updatedSnap = await trocaRef.get();
    const [trocaEnriquecida] = await enriquecerTrocasWfm([updatedSnap]);

    await auditLog("TROCA_WFM_SUPERVISOR", {
      ip,
      uid,
      trocaId: id,
      action,
      novoStatus: updates.status,
    });

    if (action === "aprovar") {
      await notificarPowerAutomateTrocaWfm(trocaEnriquecida);
    }

    return NextResponse.json({ troca: trocaEnriquecida });
  } catch (error) {
    console.error("[APROVAR_TROCAS_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao processar aprovação da troca.",
      },
      { status: 500 }
    );
  }
}

