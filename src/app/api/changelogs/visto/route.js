import { NextResponse } from "next/server";
import { adminDb, Timestamp, FieldValue } from "@/lib/firebase";
import { getSession } from "@/lib/session";
import { isSameOrigin } from "@/lib/security";

// POST /api/changelogs/visto -> Registra que o usuário visualizou o changelog
export async function POST(request) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem não autorizada." },
        { status: 403 }
      );
    }

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { changelogId } = body ?? {};

    if (!changelogId || typeof changelogId !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do changelog obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection("changelogs").doc(changelogId.trim());
    const [changelogSnap, userSnap] = await Promise.all([
      docRef.get(),
      adminDb.collection("usuarios").doc(session.uid).get(),
    ]);

    if (!changelogSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Changelog não encontrado." },
        { status: 404 }
      );
    }

    const existingVisto = Array.isArray(changelogSnap.data()?.vistoPor)
      ? changelogSnap.data().vistoPor
      : [];

    const jaRegistrado = existingVisto.some((v) =>
      typeof v === "object" ? v?.uid === session.uid : v === session.uid
    );

    if (!jaRegistrado) {
      const userData = userSnap.exists ? userSnap.data() : {};
      const nome = userData.nome || session.name || "Colaborador";
      const agora = Timestamp.now();

      const registro = {
        uid: session.uid,
        nome: nome.trim(),
        data: agora,
      };

      await docRef.update({
        vistoPor: FieldValue.arrayUnion(registro),
      });

      return NextResponse.json({
        success: true,
        novoRegistro: {
          uid: registro.uid,
          nome: registro.nome,
          data: agora.toDate().toISOString(),
        },
      });
    }

    return NextResponse.json({
      success: true,
      jaRegistrado: true,
    });
  } catch (error) {
    console.error("[CHANGELOGS_VISTO_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível registrar a visualização do changelog.",
      },
      { status: 500 }
    );
  }
}

