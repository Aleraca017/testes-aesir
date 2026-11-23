import { NextResponse } from "next/server";
import { adminAuth, adminDb, Timestamp } from "@/lib/firebase";
import { getSession } from "@/lib/session";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const TIPOS_VALIDOS = ["interno", "cliente"];
const TIPOS_INTERNOS_VALIDOS = ["operador", "master"];

function sanitizeMembros(membros) {
  if (!Array.isArray(membros)) return [];
  return membros
    .map((m) => (typeof m === "string" ? m.trim() : ""))
    .filter((m) => m.length > 0);
}

function sanitizePermissoes(permissoes) {
  if (!Array.isArray(permissoes)) return [];
  return permissoes
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter((p) => p.length > 0);
}

function sanitizePermissoesMap(input) {
  const result = {};
  if (!input) return result;

  if (Array.isArray(input)) {
    for (const p of input) {
      if (typeof p === "string" && p.trim()) {
        result[p.trim()] = true;
      }
    }
    return result;
  }

  if (typeof input === "object") {
    for (const [key, val] of Object.entries(input)) {
      if (typeof key === "string" && key.trim()) {
        result[key.trim()] = Boolean(val);
      }
    }
  }
  return result;
}

// GET /api/gerencia/usuarios/grupos-acesso
// Retorna grupos de acesso e dados auxiliares (diretorias e usuários) para montagem do formulário
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-usuarios", request });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de autenticação ou banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const [
      gruposSnap,
      diretoriasSnap,
      clientesSnap,
      firestoreUsersSnap,
      listUsersResult,
      permissoesSistemaSnap,
    ] = await Promise.all([
      adminDb.collection("grupos_acesso").get(),
      adminDb.collection("diretorias").get(),
      adminDb.collection("clientes").get(),
      adminDb.collection("usuarios").get(),
      adminAuth.listUsers(300),
      adminDb.collection("permissoes_sistema").get(),
    ]);

    // Catálogo de Permissões de Ação do Sistema
    const catalogoPermissoes = [];
    permissoesSistemaSnap.forEach((doc) => {
      const data = doc.data();
      catalogoPermissoes.push({
        id: doc.id,
        descricao: data.descricao || "",
        categoria: data.categoria || "Geral",
      });
    });

    if (!catalogoPermissoes.some((p) => p.id === "gerenciar_valores")) {
      const novaPerm = {
        id: "gerenciar_valores",
        descricao: "Criar, editar e excluir tipos de acionamentos e valores no sistema",
        categoria: "Valores",
      };
      await adminDb
        .collection("permissoes_sistema")
        .doc(novaPerm.id)
        .set(
          {
            ...novaPerm,
            criadoEm: Timestamp.now(),
            atualizadoEm: Timestamp.now(),
          },
          { merge: true }
        )
        .catch(() => {});
      catalogoPermissoes.push(novaPerm);
    }

    if (!catalogoPermissoes.some((p) => p.id === "gerenciar_dop")) {
      const novaPermDop = {
        id: "gerenciar_dop",
        descricao: "Configurar postos da equipe DOP, clientes de plantão e tipos de atuações",
        categoria: "DOP",
      };
      await adminDb
        .collection("permissoes_sistema")
        .doc(novaPermDop.id)
        .set(
          {
            ...novaPermDop,
            criadoEm: Timestamp.now(),
            atualizadoEm: Timestamp.now(),
          },
          { merge: true }
        )
        .catch(() => {});
      catalogoPermissoes.push(novaPermDop);
    }

    if (
      !catalogoPermissoes.some((p) => p.id === "gerenciar_padrao_arquivamento")
    ) {
      const novaPermArq = {
        id: "gerenciar_padrao_arquivamento",
        descricao:
          "Criar, aprovar e excluir padrões de arquivamento do plantão DOP",
        categoria: "DOP",
      };
      await adminDb
        .collection("permissoes_sistema")
        .doc(novaPermArq.id)
        .set(
          {
            ...novaPermArq,
            criadoEm: Timestamp.now(),
            atualizadoEm: Timestamp.now(),
          },
          { merge: true }
        )
        .catch(() => {});
      catalogoPermissoes.push(novaPermArq);
    }

    const permissoesWfm = [
      {
        id: "controlar_status_solicitacoes",
        descricao:
          "Retroceder ou alterar livremente o status de solicitações já avançadas ou finalizadas",
        categoria: "Tickets",
      },
      {
        id: "editar_mensagem_full",
        descricao:
          "Editar mensagens do chat de tratativas a qualquer momento e realizar exclusão lógica (soft delete)",
        categoria: "Tickets",
      },
      {
        id: "visualizar_tickets_clientes",
        descricao:
          "Visualizar solicitações e chats na visão de histórico dos clientes em modo somente leitura",
        categoria: "Tickets",
      },
    ];

    for (const permWfm of permissoesWfm) {
      if (!catalogoPermissoes.some((p) => p.id === permWfm.id)) {
        await adminDb
          .collection("permissoes_sistema")
          .doc(permWfm.id)
          .set(
            {
              ...permWfm,
              criadoEm: Timestamp.now(),
              atualizadoEm: Timestamp.now(),
            },
            { merge: true }
          )
          .catch(() => {});
        catalogoPermissoes.push(permWfm);
      }
    }

    catalogoPermissoes.sort((a, b) => {
      const catComp = a.categoria.localeCompare(b.categoria, "pt-BR");
      if (catComp !== 0) return catComp;
      return a.id.localeCompare(b.id, "pt-BR");
    });

    // Mapa de Diretorias
    const diretoriasMap = new Map();
    const diretorias = [];
    diretoriasSnap.forEach((doc) => {
      const data = doc.data();
      const dir = { id: doc.id, nome: data.nome || "Sem nome" };
      diretorias.push(dir);
      diretoriasMap.set(doc.id, dir.nome);
    });
    diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    // Mapa de Clientes
    const clientesMap = new Map();
    clientesSnap.forEach((doc) => {
      const data = doc.data();
      clientesMap.set(doc.id, {
        id: doc.id,
        nome: data.nome || "Sem nome",
        corSistema: data.corSistema || "#3b82f6",
      });
    });

    // Mapa de Usuários do Firestore
    const fsUsersMap = new Map();
    firestoreUsersSnap.forEach((doc) => {
      fsUsersMap.set(doc.id, doc.data());
    });

    // Monta lista de Grupos de Acesso primeiro para mapear IDs -> Nomes
    const gruposMap = new Map();
    const grupos = [];
    gruposSnap.forEach((doc) => {
      const data = doc.data();
      const membros = sanitizeMembros(data.membros);
      const criadoEmDate = data.criadoEm?.toDate
        ? data.criadoEm.toDate().toISOString()
        : null;

      gruposMap.set(doc.id, data.nome || "Sem nome");

      grupos.push({
        id: doc.id,
        nome: data.nome || "Sem nome",
        descricao: data.descricao || "",
        diretoria: data.diretoria || "",
        diretoriaNome: diretoriasMap.get(data.diretoria) || "Diretoria não informada",
        tipo: data.tipo === "cliente" ? "cliente" : "interno",
        tipoInterno:
          data.tipo === "interno"
            ? data.tipoInterno === "master"
              ? "master"
              : "operador"
            : null,
        permissoes: sanitizePermissoes(data.permissoes),
        membros,
        quantidadeMembros: membros.length,
        criadoEm: criadoEmDate,
      });
    });

    grupos.sort((a, b) => {
      const dateA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const dateB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return dateB - dateA;
    });

    // Monta lista de usuários unificada com dados de permissões e grupo vinculado
    const usuarios = listUsersResult.users.map((authUser) => {
      const fsData = fsUsersMap.get(authUser.uid) || {};
      const clienteId = fsData.clienteId || null;
      const clienteObj = clienteId ? clientesMap.get(clienteId) : null;
      const role = authUser.customClaims?.role || "operador";
      const grupoAcessoId = fsData.grupoAcessoId || null;
      const grupoAcessoNome = grupoAcessoId
        ? gruposMap.get(grupoAcessoId) || "Grupo não localizado"
        : null;

      // Classifica se o usuário é interno ou cliente
      const isCliente = Boolean(clienteId || role === "cliente");
      const permissoesObj =
        fsData.permissoes && typeof fsData.permissoes === "object"
          ? sanitizePermissoesMap(fsData.permissoes)
          : {};

      return {
        uid: authUser.uid,
        nome: fsData.nome || authUser.displayName || "",
        email: fsData.email || authUser.email || "",
        cargo: fsData.cargo || "",
        role,
        clienteId,
        clienteNome: clienteObj?.nome || null,
        clienteCor: clienteObj?.corSistema || null,
        tipoUsuario: isCliente ? "cliente" : "interno",
        disabled: Boolean(authUser.disabled),
        grupoAcessoId,
        grupoAcessoNome,
        permissoes: permissoesObj,
      };
    });

    usuarios.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      grupos,
      auxiliares: {
        diretorias,
        usuarios,
        catalogoPermissoes,
      },
    });
  } catch (error) {
    console.error("[GRUPOS_ACESSO_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar grupos de acesso.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/usuarios/grupos-acesso
// Cria um novo grupo de acesso
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    // Alterar grupos exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios",
      acao: "gerenciar_permissoes",
      request,
    });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { nome, descricao, diretoria, tipo, tipoInterno, permissoes, membros } =
      body ?? {};

    if (typeof nome !== "string" || !nome.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Nome obrigatório",
          error: "Informe o nome do grupo de acesso.",
        },
        { status: 400 }
      );
    }

    const normalizedNome = nome.trim();
    const normalizedDescricao =
      typeof descricao === "string" ? descricao.trim() : "";
    const normalizedDiretoria =
      typeof diretoria === "string" ? diretoria.trim() : "";
    const normalizedTipo = TIPOS_VALIDOS.includes(tipo) ? tipo : "interno";

    let normalizedTipoInterno = null;
    if (normalizedTipo === "interno") {
      normalizedTipoInterno = TIPOS_INTERNOS_VALIDOS.includes(tipoInterno)
        ? tipoInterno
        : "operador";
    }

    const normalizedPermissoes = sanitizePermissoes(permissoes);
    const normalizedMembros = sanitizeMembros(membros);
    const criadoEmTimestamp = Timestamp.now();

    const novoGrupoDoc = {
      nome: normalizedNome,
      descricao: normalizedDescricao,
      diretoria: normalizedDiretoria,
      tipo: normalizedTipo,
      tipoInterno: normalizedTipoInterno,
      permissoes: normalizedPermissoes,
      membros: normalizedMembros,
      criadoEm: criadoEmTimestamp,
    };

    const docRef = await adminDb.collection("grupos_acesso").add(novoGrupoDoc);

    // Sincroniza apenas o vínculo (grupoAcessoId) nos usuários selecionados.
    // 'permissoes' do usuário é o mapa de AÇÕES e nunca é sobrescrito pelo grupo;
    // as rotas liberadas vêm do próprio grupo (grupos_acesso/{id}.permissoes).
    if (normalizedMembros.length > 0) {
      const batch = adminDb.batch();
      for (const uid of normalizedMembros) {
        const uRef = adminDb.collection("usuarios").doc(uid);
        batch.set(uRef, { grupoAcessoId: docRef.id }, { merge: true });
      }
      await batch.commit().catch((err) => {
        console.warn("[SYNC_USUARIOS_BATCH_WARN]", err?.message);
      });
    }

    await auditLog("grupo_acesso_criado", {
      ip,
      criadoPorUid: session.uid,
      grupoId: docRef.id,
      nome: normalizedNome,
      tipo: normalizedTipo,
      tipoInterno: normalizedTipoInterno,
      totalMembros: normalizedMembros.length,
    });

    return NextResponse.json(
      {
        success: true,
        grupo: {
          id: docRef.id,
          ...novoGrupoDoc,
          quantidadeMembros: normalizedMembros.length,
          criadoEm: criadoEmTimestamp.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[GRUPOS_ACESSO_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao cadastrar grupo",
        error: "Não foi possível cadastrar o grupo de acesso.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/usuarios/grupos-acesso
// Atualiza um grupo de acesso existente
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    // Alterar grupos exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios",
      acao: "gerenciar_permissoes",
      request,
    });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const {
      id,
      nome,
      descricao,
      diretoria,
      tipo,
      tipoInterno,
      permissoes,
      membros,
    } = body ?? {};

    // A edição do mapa de ações de um usuário tem endpoint próprio (permissoes-usuario)
    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do grupo é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection("grupos_acesso").doc(id);
    const snap = await docRef.get();

    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Grupo de acesso não encontrado." },
        { status: 404 }
      );
    }

    const existingData = snap.data();
    const updatePayload = {};

    if (typeof nome === "string" && nome.trim()) {
      updatePayload.nome = nome.trim();
    }
    if (typeof descricao === "string") {
      updatePayload.descricao = descricao.trim();
    }
    if (typeof diretoria === "string") {
      updatePayload.diretoria = diretoria.trim();
    }
    if (typeof tipo === "string" && TIPOS_VALIDOS.includes(tipo)) {
      updatePayload.tipo = tipo;
      if (tipo === "interno") {
        updatePayload.tipoInterno = TIPOS_INTERNOS_VALIDOS.includes(tipoInterno)
          ? tipoInterno
          : "operador";
      } else {
        updatePayload.tipoInterno = null;
      }
    } else if (tipoInterno !== undefined) {
      if (existingData.tipo === "interno") {
        updatePayload.tipoInterno = TIPOS_INTERNOS_VALIDOS.includes(tipoInterno)
          ? tipoInterno
          : "operador";
      } else {
        updatePayload.tipoInterno = null;
      }
    }

    if (Array.isArray(permissoes)) {
      updatePayload.permissoes = sanitizePermissoes(permissoes);
    }

    let membrosNovos = null;
    if (Array.isArray(membros)) {
      membrosNovos = sanitizeMembros(membros);
      updatePayload.membros = membrosNovos;
    }

    updatePayload.atualizadoEm = Timestamp.now();

    await docRef.update(updatePayload);

    // Sincroniza vínculos de usuários caso os membros tenham sido alterados.
    // Apenas 'grupoAcessoId' é sincronizado: o mapa de ações do usuário não é tocado.
    if (membrosNovos) {
      const membrosAntigos = sanitizeMembros(existingData.membros);
      const removidos = membrosAntigos.filter((m) => !membrosNovos.includes(m));
      const adicionados = membrosNovos.filter((m) => !membrosAntigos.includes(m));

      const batch = adminDb.batch();
      for (const uid of removidos) {
        const uRef = adminDb.collection("usuarios").doc(uid);
        batch.set(uRef, { grupoAcessoId: null }, { merge: true });
      }
      for (const uid of adicionados) {
        const uRef = adminDb.collection("usuarios").doc(uid);
        batch.set(uRef, { grupoAcessoId: id }, { merge: true });
      }

      await batch.commit().catch((err) => {
        console.warn("[SYNC_USUARIOS_BATCH_WARN]", err?.message);
      });
    }

    await auditLog("grupo_acesso_atualizado", {
      ip,
      atualizadoPorUid: session.uid,
      grupoId: id,
      alteracoes: Object.keys(updatePayload),
    });

    return NextResponse.json({
      success: true,
      grupo: {
        id,
        ...existingData,
        ...updatePayload,
        quantidadeMembros: (updatePayload.membros ?? existingData.membros ?? []).length,
        atualizadoEm: updatePayload.atualizadoEm.toDate().toISOString(),
      },
    });
  } catch (error) {
    console.error("[GRUPOS_ACESSO_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar grupo",
        error: "Não foi possível salvar as alterações do grupo de acesso.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/usuarios/grupos-acesso
// Remove um grupo de acesso
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    // Alterar grupos exige acesso ao módulo e a permissão de ação 'gerenciar_permissoes'
    const auth = await authorize({
      rota: "gerencia-usuarios",
      acao: "gerenciar_permissoes",
      request,
    });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida ou expirada." },
        { status: 401 }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do grupo não informado." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection("grupos_acesso").doc(id);
    const snap = await docRef.get();

    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Grupo de acesso não encontrado." },
        { status: 404 }
      );
    }

    const data = snap.data();
    const membros = sanitizeMembros(data.membros);

    // Remove o vínculo nos usuários antes de apagar o grupo (o mapa de ações do usuário é preservado)
    if (membros.length > 0) {
      const batch = adminDb.batch();
      for (const uid of membros) {
        const uRef = adminDb.collection("usuarios").doc(uid);
        batch.set(uRef, { grupoAcessoId: null }, { merge: true });
      }
      await batch.commit().catch((err) => {
        console.warn("[SYNC_USUARIOS_BATCH_WARN]", err?.message);
      });
    }

    await docRef.delete();

    await auditLog("grupo_acesso_excluido", {
      ip,
      excluidoPorUid: session.uid,
      grupoId: id,
      nome: data.nome,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GRUPOS_ACESSO_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao excluir grupo",
        error: "Não foi possível remover o grupo de acesso.",
      },
      { status: 500 }
    );
  }
}

