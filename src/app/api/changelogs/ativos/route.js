import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { requireApiSession } from "@/lib/authorize";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";

// GET /api/changelogs/ativos -> Retorna os changelogs aplicáveis ao usuário logado
export async function GET(request) {
  try {
    const sessionAuth = await requireApiSession(request);
    if (!sessionAuth.ok) return sessionAuth.response;
    const { session } = sessionAuth;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const userSnap = await getUsuarioDocSnapshot(session.uid, {
      role: session.role,
    });
    const userData = userSnap?.exists ? userSnap.data() : {};
    const grupoAcessoId = userData.grupoAcessoId || "";
    const role = session.role || "operador";

    const snap = await adminDb.collection("changelogs").get();
    const changelogs = [];

    snap.forEach((doc) => {
      const data = doc.data();
      const publico = Array.isArray(data.publicoAlvo)
        ? data.publicoAlvo
        : ["todos"];

      const isParaTodos = publico.includes("todos");
      const isParaGrupo = grupoAcessoId && publico.includes(grupoAcessoId);
      const isAdm = role === "adm";

      if (isAdm || isParaTodos || isParaGrupo) {
        const rawVistoPor = Array.isArray(data.vistoPor) ? data.vistoPor : [];
        const jaVisto = rawVistoPor.some((v) =>
          typeof v === "object" ? v?.uid === session.uid : v === session.uid
        );

        changelogs.push({
          id: doc.id,
          titulo: data.titulo || "Atualização do Sistema",
          versao: data.versao || "1.0.0",
          versaoNumero:
            typeof data.versaoNumero === "number" ? data.versaoNumero : 0,
          tipo: data.tipo || "base",
          autorNome: data.autorNome || "Equipe do Sistema",
          alteracoes: Array.isArray(data.alteracoes) ? data.alteracoes : [],
          dataCriacao: data.dataCriacao?.toDate
            ? data.dataCriacao.toDate().toISOString()
            : data.criadoEm?.toDate
            ? data.criadoEm.toDate().toISOString()
            : null,
          jaVisto: Boolean(jaVisto),
        });
      }
    });

    // Ordena do mais recente para o mais antigo por data de criação
    changelogs.sort((a, b) => {
      const dataA = a.dataCriacao ? new Date(a.dataCriacao).getTime() : 0;
      const dataB = b.dataCriacao ? new Date(b.dataCriacao).getTime() : 0;
      return dataB - dataA;
    });

    return NextResponse.json({
      success: true,
      changelogs,
    });
  } catch (error) {
    console.error("[CHANGELOGS_ATIVOS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar changelogs ativos.",
      },
      { status: 500 }
    );
  }
}

