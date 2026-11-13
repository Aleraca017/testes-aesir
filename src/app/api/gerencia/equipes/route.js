import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

// GET /api/gerencia/equipes -> Lista diretorias e uens cadastradas
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-equipes", request });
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

    const [diretoriasSnap, uensSnap] = await Promise.all([
      adminDb.collection("diretorias").get(),
      adminDb.collection("uens").get(),
    ]);

    const diretorias = [];
    diretoriasSnap.forEach((doc) => {
      const data = doc.data();
      diretorias.push({
        id: doc.id,
        nome: data.nome || "",
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
      });
    });

    const uens = [];
    uensSnap.forEach((doc) => {
      const data = doc.data();
      uens.push({
        id: doc.id,
        nome: data.nome || "",
        diretoriaID: data.diretoriaID || "",
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
      });
    });

    // Ordena alfabeticamente por nome
    diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    uens.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      diretorias,
      uens,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[GERENCIA_EQUIPES_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar diretorias e UENs.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/equipes -> Cria Diretoria (coleção 'diretorias') ou UEN (coleção 'uens' com nome e diretoriaID)
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const baseAuth = await authorize({ rota: "gerencia-equipes", request });
    if (!baseAuth.ok) return baseAuth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { tipo, nome, diretoriaID, uensNomes } = body ?? {};

    // Criação de Diretoria (+ opcionalmente UENs vinculadas já no mesmo envio)
    if (tipo === "diretoria") {
      const authDir = await authorize({
        rota: "gerencia-equipes",
        acao: "gerenciar_diretoria",
        strict: true,
        request,
      });
      if (!authDir.ok) return authDir.response;

      if (
        Array.isArray(uensNomes) &&
        uensNomes.some((u) => typeof u === "string" && u.trim())
      ) {
        const authUen = await authorize({
          rota: "gerencia-equipes",
          acao: "gerenciar_equipes",
          strict: true,
          request,
        });
        if (!authUen.ok) return authUen.response;
      }

      if (typeof nome !== "string" || !nome.trim()) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Nome obrigatório",
            error: "Informe o nome da diretoria para continuar.",
          },
          { status: 400 }
        );
      }

      const normalizedNome = nome.trim();
      const criadoEm = Timestamp.now();

      const diretoriaRef = await adminDb.collection("diretorias").add({
        nome: normalizedNome,
        criadoEm,
      });

      const uensCriadas = [];
      if (Array.isArray(uensNomes) && uensNomes.length > 0) {
        const validUens = uensNomes
          .filter((u) => typeof u === "string" && u.trim())
          .map((u) => u.trim());

        for (const uenNome of validUens) {
          const uenRef = await adminDb.collection("uens").add({
            nome: uenNome,
            diretoriaID: diretoriaRef.id,
            criadoEm,
          });
          uensCriadas.push({
            id: uenRef.id,
            nome: uenNome,
            diretoriaID: diretoriaRef.id,
            criadoEm: criadoEm.toDate().toISOString(),
          });
        }
      }

      await auditLog("diretoria_criada", {
        ip,
        criadoPorUid: baseAuth.access.uid,
        diretoriaID: diretoriaRef.id,
        nome: normalizedNome,
        qtdUensVinculadas: uensCriadas.length,
      });

      return NextResponse.json(
        {
          success: true,
          diretoria: {
            id: diretoriaRef.id,
            nome: normalizedNome,
            criadoEm: criadoEm.toDate().toISOString(),
          },
          uensCriadas,
        },
        { status: 201 }
      );
    }

    // Criação de UEN vinculada a uma Diretoria
    if (tipo === "uen") {
      const authUen = await authorize({
        rota: "gerencia-equipes",
        acao: "gerenciar_equipes",
        strict: true,
        request,
      });
      if (!authUen.ok) return authUen.response;

      if (
        typeof nome !== "string" ||
        !nome.trim() ||
        typeof diretoriaID !== "string" ||
        !diretoriaID.trim()
      ) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Dados incompletos",
            error: "Informe o nome da UEN e selecione a diretoria vinculada.",
          },
          { status: 400 }
        );
      }

      const normalizedNome = nome.trim();
      const normalizedDiretoriaID = diretoriaID.trim();

      // Verifica se a diretoria existe
      const dirSnap = await adminDb
        .collection("diretorias")
        .doc(normalizedDiretoriaID)
        .get();

      if (!dirSnap.exists) {
        return NextResponse.json(
          {
            code: "NOT_FOUND",
            title: "Diretoria não encontrada",
            error: "A diretoria selecionada não existe.",
          },
          { status: 404 }
        );
      }

      const criadoEm = Timestamp.now();
      const uenRef = await adminDb.collection("uens").add({
        nome: normalizedNome,
        diretoriaID: normalizedDiretoriaID,
        criadoEm,
      });

      await auditLog("uen_criada", {
        ip,
        criadoPorUid: baseAuth.access.uid,
        uenID: uenRef.id,
        nome: normalizedNome,
        diretoriaID: normalizedDiretoriaID,
      });

      return NextResponse.json(
        {
          success: true,
          uen: {
            id: uenRef.id,
            nome: normalizedNome,
            diretoriaID: normalizedDiretoriaID,
            criadoEm: criadoEm.toDate().toISOString(),
          },
        },
        { status: 201 }
      );
    }

    return NextResponse.json(
      { code: "INVALID_TYPE", error: "Tipo de operação inválido." },
      { status: 400 }
    );
  } catch (error) {
    console.error("[GERENCIA_EQUIPES_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao salvar registro",
        error: "Não foi possível concluir o cadastro.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/equipes -> Atualiza Diretoria ou UEN
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const baseAuth = await authorize({ rota: "gerencia-equipes", request });
    if (!baseAuth.ok) return baseAuth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { tipo, id, nome, diretoriaID } = body ?? {};

    if (!id || typeof id !== "string" || typeof nome !== "string" || !nome.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Dados inválidos",
          error: "O identificador e o nome são obrigatórios.",
        },
        { status: 400 }
      );
    }

    const normalizedNome = nome.trim();

    if (tipo === "diretoria") {
      const authDir = await authorize({
        rota: "gerencia-equipes",
        acao: "gerenciar_diretoria",
        strict: true,
        request,
      });
      if (!authDir.ok) return authDir.response;

      await adminDb.collection("diretorias").doc(id).update({
        nome: normalizedNome,
      });

      await auditLog("diretoria_atualizada", {
        ip,
        atualizadoPorUid: baseAuth.access.uid,
        diretoriaID: id,
        nome: normalizedNome,
      });

      return NextResponse.json({ success: true });
    }

    if (tipo === "uen") {
      const authUen = await authorize({
        rota: "gerencia-equipes",
        acao: "gerenciar_equipes",
        strict: true,
        request,
      });
      if (!authUen.ok) return authUen.response;

      const payload = { nome: normalizedNome };
      if (typeof diretoriaID === "string" && diretoriaID.trim()) {
        payload.diretoriaID = diretoriaID.trim();
      }

      await adminDb.collection("uens").doc(id).update(payload);

      await auditLog("uen_atualizada", {
        ip,
        atualizadoPorUid: baseAuth.access.uid,
        uenID: id,
        ...payload,
      });

      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { code: "INVALID_TYPE", error: "Tipo de operação inválido." },
      { status: 400 }
    );
  } catch (error) {
    console.error("[GERENCIA_EQUIPES_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar",
        error: "Não foi possível salvar as alterações.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/equipes -> Remove uma UEN ou Diretoria (e suas UENs vinculadas)
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const baseAuth = await authorize({ rota: "gerencia-equipes", request });
    if (!baseAuth.ok) return baseAuth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { tipo, id } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador obrigatório." },
        { status: 400 }
      );
    }

    if (tipo === "diretoria") {
      const authDir = await authorize({
        rota: "gerencia-equipes",
        acao: "gerenciar_diretoria",
        strict: true,
        request,
      });
      if (!authDir.ok) return authDir.response;

      // Remove também as UENs vinculadas a esta diretoria
      const linkedUensSnap = await adminDb
        .collection("uens")
        .where("diretoriaID", "==", id)
        .get();

      const batch = adminDb.batch();
      linkedUensSnap.forEach((doc) => {
        batch.delete(doc.ref);
      });
      batch.delete(adminDb.collection("diretorias").doc(id));
      await batch.commit();

      await auditLog("diretoria_removida", {
        ip,
        removidoPorUid: baseAuth.access.uid,
        diretoriaID: id,
        uensRemovidas: linkedUensSnap.size,
      });

      return NextResponse.json({ success: true });
    }

    if (tipo === "uen") {
      const authUen = await authorize({
        rota: "gerencia-equipes",
        acao: "gerenciar_equipes",
        strict: true,
        request,
      });
      if (!authUen.ok) return authUen.response;

      await adminDb.collection("uens").doc(id).delete();
      await auditLog("uen_removida", {
        ip,
        removidoPorUid: baseAuth.access.uid,
        uenID: id,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { code: "INVALID_TYPE", error: "Tipo inválido." },
      { status: 400 }
    );
  } catch (error) {
    console.error("[GERENCIA_EQUIPES_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao remover",
        error: "Não foi possível excluir o registro selecionado.",
      },
      { status: 500 }
    );
  }
}

