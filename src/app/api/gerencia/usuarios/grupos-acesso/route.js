import { NextResponse } from "next/server";
import { adminAuth, adminDb, FieldValue, Timestamp } from "@/lib/firebase";
import { getSession } from "@/lib/session";
import { authorize } from "@/lib/authorize";
import { invalidateAccessCache } from "@/lib/access";
import {
  USUARIOS_INTERNOS_COLLECTION,
  USUARIOS_CLIENTES_COLLECTION,
  getUsuarioDocSnapshot,
} from "@/lib/usuarios-collections";
import { sanitizeClientGroupPermissoes } from "@/lib/client-access-routes";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const TIPOS_VALIDOS = ["interno", "cliente"];
const TIPOS_INTERNOS_VALIDOS = ["operador", "master"];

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

async function removeMembersFromOtherGroups({ uids, excludeGroupId = null }) {
  if (!Array.isArray(uids) || uids.length === 0) return;

  const uidSet = new Set(uids);
  const allGroupsSnap = await adminDb.collection("grupos_acesso").get();
  const batch = adminDb.batch();
  let updates = 0;

  allGroupsSnap.forEach((doc) => {
    if (excludeGroupId && doc.id === excludeGroupId) return;
    const data = doc.data() || {};
    const membros = Array.isArray(data.membros) ? data.membros : [];
    const toRemove = membros.filter((m) => uidSet.has(m));
    if (toRemove.length > 0) {
      batch.update(doc.ref, {
        membros: FieldValue.arrayRemove(...toRemove),
        atualizadoEm: Timestamp.now(),
      });
      updates += 1;
    }
  });

  if (updates > 0) {
    await batch.commit().catch((err) => {
      console.warn("[REMOVE_OTHER_GROUPS_WARN]", err?.message);
    });
  }
}

async function filterCompatibleMembers({ uids, tipo }) {
  if (!Array.isArray(uids) || uids.length === 0) return [];
  const preferredRole = tipo === "cliente" ? "cliente" : "operador";
  const checks = await Promise.all(
    uids.map(async (uid) => {
      try {
        const [authUser, fsSnap] = await Promise.all([
          adminAuth.getUser(uid),
          getUsuarioDocSnapshot(uid, { role: preferredRole }),
        ]);
        const fsData = fsSnap?.exists ? fsSnap.data() || {} : {};
        const isCliente = Boolean(
          authUser.customClaims?.role === "cliente" ||
            fsData.tipoUsuario === "cliente" ||
            (typeof fsData.clienteId === "string" && fsData.clienteId.trim())
        );
        if (tipo === "cliente") {
          return isCliente ? uid : null;
        }
        return !isCliente ? uid : null;
      } catch {
        return null;
      }
    })
  );
  return checks.filter(Boolean);
}

async function syncGrupoAcessoMembros({ uids, grupoAcessoId, preferredRole }) {
  if (!Array.isArray(uids) || uids.length === 0) return;

  const fallbackCollection =
    preferredRole === "cliente"
      ? USUARIOS_CLIENTES_COLLECTION
      : USUARIOS_INTERNOS_COLLECTION;

  const snaps = await Promise.all(
    uids.map((uid) => getUsuarioDocSnapshot(uid, { role: preferredRole }))
  );

  const batch = adminDb.batch();
  uids.forEach((uid, index) => {
    const snap = snaps[index];
    const targetRef = snap?.exists
      ? snap.ref
      : adminDb.collection(fallbackCollection).doc(uid);
    batch.set(targetRef, { grupoAcessoId }, { merge: true });
  });

  await batch.commit().catch((err) => {
    console.warn("[SYNC_USUARIOS_BATCH_WARN]", err?.message);
  });
}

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
    const auth = await authorize({
      rota: "gerencia-usuarios-grupos-acesso",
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
      firestoreClientUsersSnap,
      allAuthUsers,
      permissoesSistemaSnap,
    ] = await Promise.all([
      adminDb.collection("grupos_acesso").get(),
      adminDb.collection("diretorias").get(),
      adminDb.collection("clientes").get(),
      adminDb.collection(USUARIOS_INTERNOS_COLLECTION).get(),
      adminDb.collection(USUARIOS_CLIENTES_COLLECTION).get(),
      listAllAuthUsers(),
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

    const permissoesSistemaSindicancia = [
      {
        id: "alterar_status_sind",
        descricao:
          "Alterar o status da sindicância em qualquer ordem, inclusive retroceder ou reabrir casos encerrados",
        categoria: "Sindicância",
      },
      {
        id: "editar_dados_sind",
        descricao:
          "Editar Serviço/Tipo, Tipo de Veículo, Analista, Local/Placa e Agente na tratativa de sindicâncias",
        categoria: "Sindicância",
      },
      {
        id: "gerenciar_metas_sind",
        descricao:
          "Lançar e excluir elogios e críticas nas metas mensais de sindicâncias",
        categoria: "Sindicância",
      },
    ];

    for (const permSind of permissoesSistemaSindicancia) {
      if (!catalogoPermissoes.some((p) => p.id === permSind.id)) {
        await adminDb
          .collection("permissoes_sistema")
          .doc(permSind.id)
          .set(
            {
              ...permSind,
              criadoEm: Timestamp.now(),
              atualizadoEm: Timestamp.now(),
            },
            { merge: true }
          )
          .catch(() => {});
        catalogoPermissoes.push(permSind);
      }
    }

    const permissoesPortalCliente = [
      {
        id: "acessar_portal_clientes",
        descricao:
          "Acessar o Portal do Cliente (clientes-aesir) como suporte/visualização interna (necessário inclusive para administradores)",
        categoria: "Portal do Cliente",
      },
    ];

    for (const permPortal of permissoesPortalCliente) {
      if (!catalogoPermissoes.some((p) => p.id === permPortal.id)) {
        await adminDb
          .collection("permissoes_sistema")
          .doc(permPortal.id)
          .set(
            {
              ...permPortal,
              criadoEm: Timestamp.now(),
              atualizadoEm: Timestamp.now(),
            },
            { merge: true }
          )
          .catch(() => {});
        catalogoPermissoes.push(permPortal);
      }
    }

    const permissoesPlanner = [
      {
        id: "pode_solicitar_demandas",
        descricao:
          "Solicitar e registrar novas demandas de desenvolvimento no Planner (necessário inclusive para administradores)",
        categoria: "Planner",
      },
      {
        id: "pode_ver_todas_demandas",
        descricao:
          "Visualizar demandas abertas por todos os usuários no Planner (sem esta permissão, vê apenas as que abriu)",
        categoria: "Planner",
      },
      {
        id: "pode_aprovar_demandas",
        descricao:
          "Aprovar demandas pendentes no Planner e abrir novas demandas diretamente como aprovadas",
        categoria: "Planner",
      },
      {
        id: "pode_desenvolver_demandas",
        descricao:
          "Tratar demandas e movimentá-las entre as etapas no quadro Kanban do Planner",
        categoria: "Planner",
      },
    ];

    for (const permPlanner of permissoesPlanner) {
      if (!catalogoPermissoes.some((p) => p.id === permPlanner.id)) {
        await adminDb
          .collection("permissoes_sistema")
          .doc(permPlanner.id)
          .set(
            {
              ...permPlanner,
              criadoEm: Timestamp.now(),
              atualizadoEm: Timestamp.now(),
            },
            { merge: true }
          )
          .catch(() => {});
        catalogoPermissoes.push(permPlanner);
      }
    }

    const permissoesPagamentos = [
      {
        id: "pode_liberar_pagamentos",
        descricao:
          "Liberar excepcionalmente 1 solicitação de pagamento em sindicâncias ou tickets já encerrados (necessário inclusive para administradores)",
        categoria: "Pagamentos",
      },
      {
        id: "lancar_pagamentos_soft",
        descricao:
          "Realizar lançamento soft de pagamentos no Financeiro, alterando o status para lançado sem integração SCi2 (necessário inclusive para administradores)",
        categoria: "Pagamentos",
      },
      {
        id: "lancar_pagamentos_sci2",
        descricao:
          "Realizar lançamento oficial de pagamentos no Financeiro com envio para o SCi2 (necessário inclusive para administradores)",
        categoria: "Pagamentos",
      },
    ];

    for (const permPag of permissoesPagamentos) {
      if (!catalogoPermissoes.some((p) => p.id === permPag.id)) {
        await adminDb
          .collection("permissoes_sistema")
          .doc(permPag.id)
          .set(
            {
              ...permPag,
              criadoEm: Timestamp.now(),
              atualizadoEm: Timestamp.now(),
            },
            { merge: true }
          )
          .catch(() => {});
        catalogoPermissoes.push(permPag);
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

    // Mapa de Usuários do Firestore (internos + clientes)
    const fsUsersMap = new Map();
    firestoreUsersSnap.forEach((doc) => {
      fsUsersMap.set(doc.id, { ...doc.data(), _fromClientCollection: false });
    });
    firestoreClientUsersSnap.forEach((doc) => {
      fsUsersMap.set(doc.id, { ...doc.data(), _fromClientCollection: true });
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
    const usuarios = allAuthUsers.map((authUser) => {
      const fsData = fsUsersMap.get(authUser.uid) || {};
      const clienteId = fsData.clienteId || null;
      const clienteObj = clienteId ? clientesMap.get(clienteId) : null;
      const role = authUser.customClaims?.role || "operador";
      const grupoAcessoId = fsData.grupoAcessoId || null;
      const grupoAcessoNome = grupoAcessoId
        ? gruposMap.get(grupoAcessoId) || "Grupo não localizado"
        : null;

      // Classifica se o usuário é interno ou cliente
      const isCliente = Boolean(
        fsData._fromClientCollection || clienteId || role === "cliente"
      );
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
      rota: "gerencia-usuarios-grupos-acesso",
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

    const rawPermissoes = sanitizePermissoes(permissoes);
    const normalizedPermissoes =
      normalizedTipo === "cliente"
        ? sanitizeClientGroupPermissoes(rawPermissoes)
        : rawPermissoes;
    const normalizedMembros = await filterCompatibleMembers({
      uids: sanitizeMembros(membros),
      tipo: normalizedTipo,
    });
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

    // Sincroniza apenas o vínculo (grupoAcessoId) nos usuários selecionados e remove de grupos antigos.
    if (normalizedMembros.length > 0) {
      await Promise.all([
        removeMembersFromOtherGroups({
          uids: normalizedMembros,
          excludeGroupId: docRef.id,
        }),
        syncGrupoAcessoMembros({
          uids: normalizedMembros,
          grupoAcessoId: docRef.id,
          preferredRole: normalizedTipo === "cliente" ? "cliente" : "operador",
        }),
      ]);
      normalizedMembros.forEach((uid) => invalidateAccessCache(uid));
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
      rota: "gerencia-usuarios-grupos-acesso",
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

    const resolvedNextTipo = updatePayload.tipo || existingData.tipo || "interno";

    if (Array.isArray(permissoes)) {
      const rawPerms = sanitizePermissoes(permissoes);
      updatePayload.permissoes =
        resolvedNextTipo === "cliente"
          ? sanitizeClientGroupPermissoes(rawPerms)
          : rawPerms;
    } else if (resolvedNextTipo === "cliente" && existingData.tipo !== "cliente") {
      updatePayload.permissoes = sanitizeClientGroupPermissoes(
        existingData.permissoes || []
      );
    }

    let membrosNovos = null;
    if (Array.isArray(membros)) {
      membrosNovos = await filterCompatibleMembers({
        uids: sanitizeMembros(membros),
        tipo: resolvedNextTipo,
      });
      updatePayload.membros = membrosNovos;
    }

    updatePayload.atualizadoEm = Timestamp.now();

    await docRef.update(updatePayload);

    // Sincroniza vínculos de usuários e invalida cache de acesso para efeito imediato.
    const membrosAntigos = sanitizeMembros(existingData.membros);
    if (membrosNovos) {
      const removidos = membrosAntigos.filter((m) => !membrosNovos.includes(m));
      const adicionados = membrosNovos.filter((m) => !membrosAntigos.includes(m));

      await Promise.all([
        removeMembersFromOtherGroups({
          uids: adicionados,
          excludeGroupId: id,
        }),
        syncGrupoAcessoMembros({
          uids: removidos,
          grupoAcessoId: null,
          preferredRole: existingData.tipo === "cliente" ? "cliente" : "operador",
        }),
        syncGrupoAcessoMembros({
          uids: adicionados,
          grupoAcessoId: id,
          preferredRole: resolvedNextTipo === "cliente" ? "cliente" : "operador",
        }),
      ]);

      new Set([...membrosAntigos, ...membrosNovos]).forEach((uid) =>
        invalidateAccessCache(uid)
      );
    } else {
      membrosAntigos.forEach((uid) => invalidateAccessCache(uid));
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
      rota: "gerencia-usuarios-grupos-acesso",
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
      await syncGrupoAcessoMembros({
        uids: membros,
        grupoAcessoId: null,
        preferredRole: data.tipo === "cliente" ? "cliente" : "operador",
      });
      membros.forEach((uid) => invalidateAccessCache(uid));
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

