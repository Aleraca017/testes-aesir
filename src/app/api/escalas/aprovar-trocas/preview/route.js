import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { carregarEscalasDoUsuario } from "@/lib/trocas-wfm-server";

// GET /api/escalas/aprovar-trocas/preview?id=<trocaId>
// Carrega sob demanda apenas as escalas dos colaboradores envolvidos na troca selecionada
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

    const id = request.nextUrl.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          error: "Informe o identificador da solicitação de troca.",
        },
        { status: 400 }
      );
    }

    const trocaSnap = await adminDb.collection("trocas_wfm").doc(id).get();
    if (!trocaSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Solicitação de troca não encontrada." },
        { status: 404 }
      );
    }

    const data = trocaSnap.data() || {};
    const solicitanteId = data.solicitanteId || "";
    const solicitadoId = data.tipo === "12x36" ? data.solicitadoId || "" : "";

    const [escalasSolicitante, escalasColega] = await Promise.all([
      solicitanteId ? carregarEscalasDoUsuario(solicitanteId) : Promise.resolve([]),
      solicitadoId ? carregarEscalasDoUsuario(solicitadoId) : Promise.resolve([]),
    ]);

    return NextResponse.json({
      id: trocaSnap.id,
      solicitante: {
        uid: solicitanteId,
        escalas: escalasSolicitante,
      },
      colega: solicitadoId
        ? {
            uid: solicitadoId,
            escalas: escalasColega,
          }
        : null,
    });
  } catch (error) {
    console.error("[APROVAR_TROCAS_PREVIEW_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar a pré-visualização das escalas.",
      },
      { status: 500 }
    );
  }
}
