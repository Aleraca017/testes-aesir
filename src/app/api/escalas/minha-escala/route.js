import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { getSession } from "@/lib/session";
import { extractTrocaComUids } from "@/lib/escalas-utils";
import {
  carregarEscalasDoUsuario,
  enriquecerTrocasWfm,
} from "@/lib/trocas-wfm-server";

// GET /api/escalas/minha-escala -> Retorna escalas, colegas de troca (trocaCom) e solicitações WFM do usuário
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "escalas-minha-escala", request });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    const uid = session?.uid;

    if (!uid) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão do usuário inválida." },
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

    const [escalas, userDocSnap, trocasSolSnap, trocasColSnap] =
      await Promise.all([
        carregarEscalasDoUsuario(uid),
        adminDb.collection("usuarios").doc(uid).get(),
        adminDb
          .collection("trocas_wfm")
          .where("solicitanteId", "==", uid)
          .get(),
        adminDb
          .collection("trocas_wfm")
          .where("solicitadoId", "==", uid)
          .get(),
      ]);

    const userData = userDocSnap.exists ? userDocSnap.data() : {};

    // Resolve colegas permitidos pelo campo trocaCom
    const trocaComUids = extractTrocaComUids(userData?.trocaCom, uid);
    let colegasTrocaCom = [];
    if (trocaComUids.length > 0) {
      const colegaSnaps = await Promise.all(
        trocaComUids.map((cid) => adminDb.collection("usuarios").doc(cid).get())
      );
      colegasTrocaCom = colegaSnaps
        .filter((s) => s.exists)
        .map((s) => {
          const d = s.data() || {};
          return {
            uid: s.id,
            nome: d.nome || "Colaborador",
            cargo: d.cargo || "",
            email: d.email || "",
            diretoria: d.diretoriaNome || d.diretoria || "",
            diretoriaId: d.diretoriaId || "",
          };
        })
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    }

    // Mescla solicitações onde o usuário é solicitante ou solicitado
    const trocasDocsMap = new Map();
    trocasSolSnap.forEach((doc) => trocasDocsMap.set(doc.id, doc));
    trocasColSnap.forEach((doc) => trocasDocsMap.set(doc.id, doc));
    const trocas = await enriquecerTrocasWfm(
      Array.from(trocasDocsMap.values())
    );

    const podeSolicitarTrocas = hasPermission(
      auth.access,
      "solicitar_trocas_wfm"
    );

    return NextResponse.json({
      usuario: {
        uid,
        nome: userData?.nome || session.name || "",
        email: userData?.email || session.email || "",
        cargo: userData?.cargo || session.cargo || "",
        diretoria: userData?.diretoriaNome || userData?.diretoria || "",
        diretoriaId: userData?.diretoriaId || "",
      },
      escalas,
      colegasTrocaCom,
      trocas,
      podeSolicitarTrocas,
      minhasPermissoes: auth.access?.acoes || {},
      serverNow: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[MINHA_ESCALA_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar sua escala de trabalho.",
      },
      { status: 500 }
    );
  }
}
