import { NextResponse } from "next/server";
import { adminAuth, adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { USUARIOS_INTERNOS_COLLECTION } from "@/lib/usuarios-collections";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  classifyCargoToNivelId,
  createDefaultNiveis,
  sanitizeMembros,
  sanitizeNiveis,
} from "@/lib/meu-time";

const ORGANOGRAMAS_COLLECTION = "organogramas";

async function listAllAuthUsers() {
  const users = [];
  let pageToken;
  let pages = 0;

  do {
    const result = await adminAuth.listUsers(1000, pageToken);
    users.push(...result.users);
    pageToken = result.pageToken;
    pages += 1;
  } while (pageToken && pages < 10);

  return users;
}

function isInternalActiveUser(authUser, fsData = {}) {
  if (!authUser || authUser.disabled) return false;

  const claimRole = authUser.customClaims?.role;
  if (claimRole === "cliente" || claimRole === "prestador") return false;
  if (fsData.ativo === false) return false;
  if (fsData.role === "cliente" || fsData.role === "prestador") return false;
  if (fsData.tipoUsuario && fsData.tipoUsuario !== "interno") return false;
  if (typeof fsData.clienteId === "string" && fsData.clienteId.trim()) {
    return false;
  }

  return true;
}

async function loadInternalContext() {
  const [authUsers, usuariosSnap, diretoriasSnap, uensSnap] = await Promise.all([
    listAllAuthUsers(),
    adminDb
      .collection(USUARIOS_INTERNOS_COLLECTION)
      .select(
        "nome",
        "email",
        "cargo",
        "tipoUsuario",
        "clienteId",
        "role",
        "ativo",
        "uenId",
        "uenNome",
        "diretoriaId",
        "diretoriaID",
        "diretoriaNome",
        "diretoria",
        "avatarUrl"
      )
      .get(),
    adminDb.collection("diretorias").select("nome").get(),
    adminDb
      .collection("uens")
      .select("nome", "diretoriaId", "diretoriaID")
      .get(),
  ]);

  const diretoriasMap = new Map();
  const diretorias = [];
  diretoriasSnap.forEach((doc) => {
    const data = doc.data() || {};
    const nome = typeof data.nome === "string" ? data.nome.trim() : "";
    if (!nome) return;
    const item = { id: doc.id, nome };
    diretorias.push(item);
    diretoriasMap.set(doc.id, nome);
  });
  diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const uensMap = new Map();
  const uens = [];
  uensSnap.forEach((doc) => {
    const data = doc.data() || {};
    const nome = typeof data.nome === "string" ? data.nome.trim() : "";
    if (!nome) return;
    const dirId =
      typeof (data.diretoriaId || data.diretoriaID) === "string"
        ? (data.diretoriaId || data.diretoriaID).trim()
        : "";
    const item = {
      id: doc.id,
      nome,
      diretoriaId: dirId || null,
      diretoriaNome: (dirId && diretoriasMap.get(dirId)) || null,
    };
    uens.push(item);
    uensMap.set(doc.id, item);
  });
  uens.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const fsUsersMap = new Map();
  usuariosSnap.forEach((doc) => {
    fsUsersMap.set(doc.id, doc.data() || {});
  });

  const usuariosInternos = [];
  const internalMap = new Map();
  const internalUidsSet = new Set();

  for (const authUser of authUsers) {
    const fsData = fsUsersMap.get(authUser.uid) || {};
    if (!isInternalActiveUser(authUser, fsData)) continue;

    const uenId =
      typeof fsData.uenId === "string" && fsData.uenId.trim()
        ? fsData.uenId.trim()
        : null;
    const uenInfo = uenId ? uensMap.get(uenId) : null;

    const rawDirId = fsData.diretoriaId || fsData.diretoriaID || "";
    const diretoriaId =
      (typeof rawDirId === "string" && rawDirId.trim()) ||
      uenInfo?.diretoriaId ||
      null;

    const diretoriaNome =
      (typeof fsData.diretoriaNome === "string" && fsData.diretoriaNome.trim()) ||
      (typeof fsData.diretoria === "string" && fsData.diretoria.trim()) ||
      (diretoriaId && diretoriasMap.get(diretoriaId)) ||
      uenInfo?.diretoriaNome ||
      null;

    const nome =
      (typeof fsData.nome === "string" && fsData.nome.trim()) ||
      (typeof authUser.displayName === "string" &&
        authUser.displayName.trim()) ||
      (typeof authUser.email === "string" && authUser.email.split("@")[0]) ||
      "Colaborador";

    const item = {
      uid: authUser.uid,
      nome,
      email:
        (typeof fsData.email === "string" && fsData.email.trim()) ||
        authUser.email ||
        "",
      cargo: typeof fsData.cargo === "string" ? fsData.cargo.trim() : "",
      role: authUser.customClaims?.role === "adm" ? "adm" : "operador",
      avatarUrl:
        (typeof fsData.avatarUrl === "string" && fsData.avatarUrl.trim()) ||
        authUser.photoURL ||
        "",
      uenId,
      uenNome:
        (typeof fsData.uenNome === "string" && fsData.uenNome.trim()) ||
        uenInfo?.nome ||
        null,
      diretoriaId,
      diretoriaNome,
    };

    usuariosInternos.push(item);
    internalMap.set(authUser.uid, item);
    internalUidsSet.add(authUser.uid);
  }

  usuariosInternos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return {
    usuariosInternos,
    internalMap,
    internalUidsSet,
    diretorias,
    diretoriasMap,
    uens,
  };
}

function serializeOrganograma(
  doc,
  diretoriasMap,
  internalUidsSet,
  internalMap = null,
  uensCatalogo = null
) {
  const data = doc.data ? doc.data() || {} : doc || {};
  const id = doc.id || data.id;

  const niveis = sanitizeNiveis(data.niveis);
  const membros = sanitizeMembros(
    data.membros,
    niveis,
    internalUidsSet,
    internalMap,
    uensCatalogo
  );

  const diretoriaId =
    typeof data.diretoriaId === "string" && data.diretoriaId.trim()
      ? data.diretoriaId.trim()
      : null;
  const diretoriaNome =
    (diretoriaId && diretoriasMap.get(diretoriaId)) ||
    (typeof data.diretoriaNome === "string" && data.diretoriaNome.trim()) ||
    null;

  return {
    id,
    nome: typeof data.nome === "string" ? data.nome.trim() : "Organograma",
    descricao:
      typeof data.descricao === "string" ? data.descricao.trim() : "",
    diretoriaId,
    diretoriaNome,
    niveis,
    membros,
    criadoEm: data.criadoEm?.toDate
      ? data.criadoEm.toDate().toISOString()
      : null,
    atualizadoEm: data.atualizadoEm?.toDate
      ? data.atualizadoEm.toDate().toISOString()
      : null,
  };
}

// GET /api/gerencia/meu-time -> Lista organogramas, níveis, usuários internos, diretorias e UENs
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-meu-time", request });
    if (!auth.ok) return auth.response;

    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const [context, organogramasSnap] = await Promise.all([
      loadInternalContext(),
      adminDb.collection(ORGANOGRAMAS_COLLECTION).get(),
    ]);

    const organogramas = [];
    organogramasSnap.forEach((doc) => {
      organogramas.push(
        serializeOrganograma(
          doc,
          context.diretoriasMap,
          context.internalUidsSet,
          context.internalMap,
          context.uens
        )
      );
    });

    organogramas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      organogramas,
      usuariosInternos: context.usuariosInternos,
      diretorias: context.diretorias,
      uens: context.uens,
      podeEditar: hasPermission(auth.access, "gerenciar_meu_time", {
        strict: true,
      }),
    });
  } catch (error) {
    console.error("[GERENCIA_MEU_TIME_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar os organogramas e colaboradores internos.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/meu-time -> Cria um novo organograma de time
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia-meu-time",
      acao: "gerenciar_meu_time",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const nome =
      typeof body?.nome === "string" ? body.nome.trim().slice(0, 120) : "";
    const descricao =
      typeof body?.descricao === "string"
        ? body.descricao.trim().slice(0, 300)
        : "";
    const rawDiretoriaId =
      typeof body?.diretoriaId === "string" && body.diretoriaId.trim()
        ? body.diretoriaId.trim()
        : null;
    const importarDiretoria = Boolean(body?.importarDiretoria);

    if (!nome) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Nome obrigatório",
          error: "Informe o nome do organograma para continuar.",
        },
        { status: 400 }
      );
    }

    const context = await loadInternalContext();

    let diretoriaId = null;
    let diretoriaNome = null;
    if (rawDiretoriaId && context.diretoriasMap.has(rawDiretoriaId)) {
      diretoriaId = rawDiretoriaId;
      diretoriaNome = context.diretoriasMap.get(rawDiretoriaId);
    }

    const niveis =
      Array.isArray(body?.niveis) && body.niveis.length > 0
        ? sanitizeNiveis(body.niveis)
        : createDefaultNiveis();

    let membros = sanitizeMembros(
      body?.membros,
      niveis,
      context.internalUidsSet,
      context.internalMap,
      context.uens
    );

    if (importarDiretoria && diretoriaId && membros.length === 0) {
      const usuariosDaDiretoria = context.usuariosInternos.filter(
        (u) =>
          u.diretoriaId === diretoriaId ||
          (diretoriaNome &&
            u.diretoriaNome &&
            u.diretoriaNome.toLowerCase() === diretoriaNome.toLowerCase())
      );

      membros = sanitizeMembros(
        usuariosDaDiretoria.map((u, idx) => ({
          uid: u.uid,
          nivelId: classifyCargoToNivelId(u.cargo, niveis),
          ordem: idx,
          superiorUid: null,
          diretorias: u.diretoriaNome ? [u.diretoriaNome] : [],
          uens: u.uenNome ? [u.uenNome] : [],
        })),
        niveis,
        context.internalUidsSet,
        context.internalMap,
        context.uens
      );
    }

    const agora = Timestamp.now();
    const docData = {
      nome,
      descricao,
      diretoriaId,
      diretoriaNome,
      niveis,
      membros,
      criadoEm: agora,
      criadoPorUid: auth.access.uid,
      atualizadoEm: agora,
      atualizadoPorUid: auth.access.uid,
    };

    const docRef = await adminDb
      .collection(ORGANOGRAMAS_COLLECTION)
      .add(docData);

    await auditLog("organograma_meu_time_criado", {
      ip,
      criadoPorUid: auth.access.uid,
      organogramaId: docRef.id,
      nome,
      diretoriaId,
      totalNiveis: niveis.length,
      totalMembros: membros.length,
    });

    return NextResponse.json(
      {
        success: true,
        organograma: {
          id: docRef.id,
          nome,
          descricao,
          diretoriaId,
          diretoriaNome,
          niveis,
          membros,
          criadoEm: agora.toDate().toISOString(),
          atualizadoEm: agora.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[GERENCIA_MEU_TIME_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao criar organograma",
        error: "Não foi possível salvar o novo organograma.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/meu-time -> Atualiza metadados, níveis e/ou membros do organograma
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia-meu-time",
      acao: "gerenciar_meu_time",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id.trim() : "";

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do organograma é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(ORGANOGRAMAS_COLLECTION).doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          title: "Organograma não encontrado",
          error: "O organograma selecionado não foi encontrado.",
        },
        { status: 404 }
      );
    }

    const existing = docSnap.data() || {};
    const context = await loadInternalContext();

    let nextNome =
      typeof existing.nome === "string" ? existing.nome.trim() : "Organograma";
    if (body?.nome !== undefined) {
      const candidate =
        typeof body.nome === "string" ? body.nome.trim().slice(0, 120) : "";
      if (!candidate) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Nome obrigatório",
            error: "O nome do organograma não pode ficar vazio.",
          },
          { status: 400 }
        );
      }
      nextNome = candidate;
    }

    const nextDescricao =
      body?.descricao !== undefined
        ? typeof body.descricao === "string"
          ? body.descricao.trim().slice(0, 300)
          : ""
        : typeof existing.descricao === "string"
        ? existing.descricao.trim()
        : "";

    let nextDiretoriaId =
      typeof existing.diretoriaId === "string" && existing.diretoriaId.trim()
        ? existing.diretoriaId.trim()
        : null;
    let nextDiretoriaNome =
      (nextDiretoriaId && context.diretoriasMap.get(nextDiretoriaId)) ||
      existing.diretoriaNome ||
      null;

    if (body?.diretoriaId !== undefined) {
      const rawDirId =
        typeof body.diretoriaId === "string" && body.diretoriaId.trim()
          ? body.diretoriaId.trim()
          : null;
      if (rawDirId && context.diretoriasMap.has(rawDirId)) {
        nextDiretoriaId = rawDirId;
        nextDiretoriaNome = context.diretoriasMap.get(rawDirId);
      } else {
        nextDiretoriaId = null;
        nextDiretoriaNome = null;
      }
    }

    const nextNiveis =
      body?.niveis !== undefined
        ? sanitizeNiveis(body.niveis)
        : sanitizeNiveis(existing.niveis);

    const rawMembrosSource =
      body?.membros !== undefined ? body.membros : existing.membros;
    const nextMembros = sanitizeMembros(
      rawMembrosSource,
      nextNiveis,
      context.internalUidsSet,
      context.internalMap,
      context.uens
    );

    const agora = Timestamp.now();
    await docRef.update({
      nome: nextNome,
      descricao: nextDescricao,
      diretoriaId: nextDiretoriaId,
      diretoriaNome: nextDiretoriaNome,
      niveis: nextNiveis,
      membros: nextMembros,
      atualizadoEm: agora,
      atualizadoPorUid: auth.access.uid,
    });

    await auditLog("organograma_meu_time_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      organogramaId: id,
      nome: nextNome,
      diretoriaId: nextDiretoriaId,
      totalNiveis: nextNiveis.length,
      totalMembros: nextMembros.length,
    });

    return NextResponse.json({
      success: true,
      organograma: {
        id,
        nome: nextNome,
        descricao: nextDescricao,
        diretoriaId: nextDiretoriaId,
        diretoriaNome: nextDiretoriaNome,
        niveis: nextNiveis,
        membros: nextMembros,
        criadoEm: existing.criadoEm?.toDate
          ? existing.criadoEm.toDate().toISOString()
          : null,
        atualizadoEm: agora.toDate().toISOString(),
      },
    });
  } catch (error) {
    console.error("[GERENCIA_MEU_TIME_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar organograma",
        error: "Não foi possível salvar as alterações do organograma.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/meu-time -> Remove um organograma
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia-meu-time",
      acao: "gerenciar_meu_time",
      strict: true,
      request,
    });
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

    let id = "";
    try {
      const body = await request.json();
      id = typeof body?.id === "string" ? body.id.trim() : "";
    } catch {
      const { searchParams } = new URL(request.url);
      id = (searchParams.get("id") || "").trim();
    }

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do organograma é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(ORGANOGRAMAS_COLLECTION).doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          title: "Organograma não encontrado",
          error: "O organograma informado não existe.",
        },
        { status: 404 }
      );
    }

    const existingNome = docSnap.data()?.nome || "";
    await docRef.delete();

    await auditLog("organograma_meu_time_removido", {
      ip,
      removidoPorUid: auth.access.uid,
      organogramaId: id,
      nome: existingNome,
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("[GERENCIA_MEU_TIME_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao remover organograma",
        error: "Não foi possível excluir o organograma.",
      },
      { status: 500 }
    );
  }
}
