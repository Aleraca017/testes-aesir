import "server-only";
import { NextResponse } from "next/server";
import { adminAuth, adminDb, FieldValue, Timestamp } from "@/lib/firebase";
import { getSession } from "@/lib/session";
import { authorize } from "@/lib/authorize";
import { hasPermission, invalidateAccessCache } from "@/lib/access";
import {
  USUARIOS_INTERNOS_COLLECTION,
  USUARIOS_CLIENTES_COLLECTION,
  getUsuarioDocSnapshot,
  resolveTipoUsuario,
} from "@/lib/usuarios-collections";
import { SIDEBAR_MENU } from "@/constants/sidebar-menu";
import { sanitizeClientGroupPermissoes } from "@/lib/client-access-routes";
import {
  PERMISSAO_DIPS,
  PERMISSAO_DOP,
  DIRETORIA_ESCOPO,
  resolvePermissaoDiretoria,
  getRouteDiretoriaEscopo,
  resolveDiretoriaAccess,
  canAccessDiretoriaEscopo,
} from "@/lib/diretorias-permissoes";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const TIPOS_INTERNOS_VALIDOS = ["operador", "master"];

const SISTEMA_PERMISSOES_GARANTIDAS = [
  {
    id: PERMISSAO_DIPS,
    descricao:
      "Visualizar e gerenciar permissões e acessos da diretoria Inteligência (DIPS) (necessário inclusive para administradores)",
    categoria: "Usuários",
    diretoria: DIRETORIA_ESCOPO.DIPS,
  },
  {
    id: PERMISSAO_DOP,
    descricao:
      "Visualizar e gerenciar permissões e acessos da diretoria Operação (DOP) (necessário inclusive para administradores)",
    categoria: "Usuários",
    diretoria: DIRETORIA_ESCOPO.DOP,
  },
  {
    id: "gerenciar_valores",
    descricao:
      "Criar, editar e excluir tipos de acionamentos e valores no sistema",
    categoria: "Valores",
    diretoria: DIRETORIA_ESCOPO.AMBAS,
  },
  {
    id: "gerenciar_dop",
    descricao:
      "Configurar postos da equipe DOP, clientes de plantão e tipos de atuações",
    categoria: "DOP",
    diretoria: DIRETORIA_ESCOPO.DOP,
  },
  {
    id: "gerenciar_meu_time",
    descricao:
      "Criar, editar, ordenar níveis hierárquicos e excluir organogramas no módulo Meu Time (necessário inclusive para administradores)",
    categoria: "Meu Time",
    diretoria: DIRETORIA_ESCOPO.AMBAS,
  },
  {
    id: "gerenciar_padrao_arquivamento",
    descricao:
      "Criar, aprovar e excluir padrões de arquivamento do plantão DOP",
    categoria: "DOP",
    diretoria: DIRETORIA_ESCOPO.DOP,
  },
  {
    id: "alterar_status_sind",
    descricao:
      "Alterar o status da sindicância em qualquer ordem, inclusive retroceder ou reabrir casos encerrados",
    categoria: "Sindicância",
    diretoria: DIRETORIA_ESCOPO.DIPS,
  },
  {
    id: "editar_dados_sind",
    descricao:
      "Editar Serviço/Tipo, Tipo de Veículo, Analista, Local/Placa e Agente na tratativa de sindicâncias",
    categoria: "Sindicância",
    diretoria: DIRETORIA_ESCOPO.DIPS,
  },
  {
    id: "gerenciar_metas_sind",
    descricao:
      "Lançar e excluir elogios e críticas nas metas mensais de sindicâncias",
    categoria: "Sindicância",
    diretoria: DIRETORIA_ESCOPO.DIPS,
  },
  {
    id: "acessar_portal_clientes",
    descricao:
      "Acessar o Portal do Cliente (clientes-aesir) como suporte/visualização interna (necessário inclusive para administradores)",
    categoria: "Portal do Cliente",
    diretoria: DIRETORIA_ESCOPO.AMBAS,
  },
  {
    id: "pode_solicitar_demandas",
    descricao:
      "Solicitar e registrar novas demandas de desenvolvimento no Planner (necessário inclusive para administradores)",
    categoria: "Planner",
    diretoria: DIRETORIA_ESCOPO.AMBAS,
  },
  {
    id: "pode_ver_todas_demandas",
    descricao:
      "Visualizar demandas abertas por todos os usuários no Planner (sem esta permissão, vê apenas as que abriu)",
    categoria: "Planner",
    diretoria: DIRETORIA_ESCOPO.AMBAS,
  },
  {
    id: "pode_aprovar_demandas",
    descricao:
      "Aprovar demandas pendentes no Planner e abrir novas demandas diretamente como aprovadas",
    categoria: "Planner",
    diretoria: DIRETORIA_ESCOPO.AMBAS,
  },
  {
    id: "pode_desenvolver_demandas",
    descricao:
      "Tratar demandas e movimentá-las entre as etapas no quadro Kanban do Planner",
    categoria: "Planner",
    diretoria: DIRETORIA_ESCOPO.AMBAS,
  },
  {
    id: "pode_liberar_pagamentos",
    descricao:
      "Liberar excepcionalmente 1 solicitação de pagamento em sindicâncias ou tickets já encerrados (necessário inclusive para administradores)",
    categoria: "Pagamentos",
    diretoria: DIRETORIA_ESCOPO.AMBAS,
  },
  {
    id: "lancar_pagamentos_soft",
    descricao:
      "Realizar lançamento soft de pagamentos no Financeiro, alterando o status para lançado sem integração SCi2 (necessário inclusive para administradores)",
    categoria: "Pagamentos",
    diretoria: DIRETORIA_ESCOPO.DIPS,
  },
  {
    id: "lancar_pagamentos_sci2",
    descricao:
      "Realizar lançamento oficial de pagamentos no Financeiro com envio para o SCi2 (necessário inclusive para administradores)",
    categoria: "Pagamentos",
    diretoria: DIRETORIA_ESCOPO.DIPS,
  },
];

const IDS_PADRAO_PERMISSOES = new Set([
  PERMISSAO_DIPS,
  PERMISSAO_DOP,
  "alterar_status_sind",
  "editar_dados_sind",
  "gerenciar_metas_sind",
  "pode_liberar_pagamentos",
  "lancar_pagamentos_soft",
  "lancar_pagamentos_sci2",
  "gerenciar_meu_time",
]);

function collectRouteAncestorsMap(items = [], ancestors = [], map = new Map()) {
  for (const item of items) {
    if (item?.id) {
      map.set(item.id, ancestors);
    }
    if (Array.isArray(item?.children) && item.children.length > 0) {
      collectRouteAncestorsMap(
        item.children,
        item?.id ? [...ancestors, item.id] : ancestors,
        map
      );
    }
  }
  return map;
}

const ROUTE_ANCESTORS_MAP = collectRouteAncestorsMap(SIDEBAR_MENU);

function normalizeScope(scope) {
  return scope === "cliente" ? "cliente" : "interno";
}

function getStrictDiretoriaAccess(access) {
  return resolveDiretoriaAccess({
    [PERMISSAO_DIPS]: hasPermission(access, PERMISSAO_DIPS, { strict: true }),
    [PERMISSAO_DOP]: hasPermission(access, PERMISSAO_DOP, { strict: true }),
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

function sanitizePermissoesBooleanMap(input) {
  const result = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return result;
  }

  for (const [key, val] of Object.entries(input)) {
    const id = typeof key === "string" ? key.trim() : "";
    if (id && id.length <= 80 && typeof val === "boolean") {
      result[id] = val;
    }
  }
  return result;
}

function filterRoutePermissoesForAccess(permissoes, dirAccess) {
  return sanitizePermissoes(permissoes).filter((routeId) =>
    canAccessDiretoriaEscopo(getRouteDiretoriaEscopo(routeId), dirAccess)
  );
}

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

async function removeMembersFromOtherGroups({
  uids,
  excludeGroupId = null,
  scope,
}) {
  if (!Array.isArray(uids) || uids.length === 0) return;

  const uidSet = new Set(uids);
  const groupsQuery =
    scope === "cliente"
      ? adminDb.collection("grupos_acesso").where("tipo", "==", "cliente")
      : adminDb.collection("grupos_acesso");

  const allGroupsSnap = await groupsQuery.get();
  const batch = adminDb.batch();
  let updates = 0;

  allGroupsSnap.forEach((doc) => {
    if (excludeGroupId && doc.id === excludeGroupId) return;
    const data = doc.data() || {};
    if (scope === "interno" && data.tipo === "cliente") return;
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

async function filterCompatibleMembers({ uids, scope }) {
  if (!Array.isArray(uids) || uids.length === 0) return [];
  const preferredRole = scope === "cliente" ? "cliente" : "operador";
  const checks = await Promise.all(
    uids.map(async (uid) => {
      try {
        const [authUser, fsSnap] = await Promise.all([
          adminAuth.getUser(uid),
          getUsuarioDocSnapshot(uid, { role: preferredRole }),
        ]);
        const fsData = fsSnap?.exists ? fsSnap.data() || {} : {};
        return resolveTipoUsuario(authUser, fsData) === scope ? uid : null;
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

async function ensureSistemaPermissoes(permissoesSistemaSnap) {
  const catalogoCompleto = [];
  permissoesSistemaSnap.forEach((doc) => {
    const data = doc.data();
    catalogoCompleto.push({
      id: doc.id,
      descricao: data.descricao || "",
      categoria: data.categoria || "Geral",
      diretoria: resolvePermissaoDiretoria(doc.id, data),
    });
  });

  for (const permBase of SISTEMA_PERMISSOES_GARANTIDAS) {
    if (!catalogoCompleto.some((p) => p.id === permBase.id)) {
      await adminDb
        .collection("permissoes_sistema")
        .doc(permBase.id)
        .set(
          {
            ...permBase,
            criadoEm: Timestamp.now(),
            atualizadoEm: Timestamp.now(),
          },
          { merge: true }
        )
        .catch(() => {});
      catalogoCompleto.push(permBase);
    }
  }

  return catalogoCompleto;
}

export async function handleGruposAcessoGet(request, { scope, rota }) {
  const normalizedScope = normalizeScope(scope);

  try {
    const auth = await authorize({ rota, request });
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

    const dirAccess = getStrictDiretoriaAccess(auth.access);

    let gruposSnap;
    let diretoriasSnap;
    let allAuthUsers;
    let permissoesSistemaSnap;
    const clientesMap = new Map();
    const fsUsersMap = new Map();

    if (normalizedScope === "cliente") {
      let clientesSnap;
      let clientUsersSnap;
      let legacyClientSnap;

      [
        gruposSnap,
        diretoriasSnap,
        clientesSnap,
        clientUsersSnap,
        legacyClientSnap,
        allAuthUsers,
        permissoesSistemaSnap,
      ] = await Promise.all([
        adminDb.collection("grupos_acesso").where("tipo", "==", "cliente").get(),
        adminDb.collection("diretorias").get(),
        adminDb.collection("clientes").get(),
        adminDb.collection(USUARIOS_CLIENTES_COLLECTION).get(),
        adminDb
          .collection(USUARIOS_INTERNOS_COLLECTION)
          .where("clienteId", "!=", null)
          .get(),
        listAllAuthUsers(),
        adminDb.collection("permissoes_sistema").get(),
      ]);

      clientesSnap.forEach((doc) => {
        const data = doc.data();
        clientesMap.set(doc.id, {
          id: doc.id,
          nome: data.nome || "Sem nome",
          corSistema: data.corSistema || "#3b82f6",
        });
      });

      // Fallback legado primeiro; coleção 'usuarios_clientes' prevalece
      legacyClientSnap.forEach((doc) => {
        fsUsersMap.set(doc.id, doc.data());
      });
      clientUsersSnap.forEach((doc) => {
        fsUsersMap.set(doc.id, doc.data());
      });

      const missingClientRefs = allAuthUsers
        .filter(
          (u) => u.customClaims?.role === "cliente" && !fsUsersMap.has(u.uid)
        )
        .map((u) =>
          adminDb.collection(USUARIOS_INTERNOS_COLLECTION).doc(u.uid)
        );

      if (missingClientRefs.length > 0) {
        const legacySnaps = await adminDb.getAll(...missingClientRefs);
        legacySnaps.forEach((snap) => {
          if (snap.exists) {
            fsUsersMap.set(snap.id, snap.data());
          }
        });
      }
    } else {
      let firestoreUsersSnap;

      [
        gruposSnap,
        diretoriasSnap,
        firestoreUsersSnap,
        allAuthUsers,
        permissoesSistemaSnap,
      ] = await Promise.all([
        adminDb.collection("grupos_acesso").get(),
        adminDb.collection("diretorias").get(),
        adminDb.collection(USUARIOS_INTERNOS_COLLECTION).get(),
        listAllAuthUsers(),
        adminDb.collection("permissoes_sistema").get(),
      ]);

      firestoreUsersSnap.forEach((doc) => {
        fsUsersMap.set(doc.id, doc.data());
      });
    }

    const catalogoCompleto = await ensureSistemaPermissoes(
      permissoesSistemaSnap
    );

    const permDiretoriaMap = new Map();
    catalogoCompleto.forEach((p) => {
      permDiretoriaMap.set(p.id, resolvePermissaoDiretoria(p.id, p));
    });

    const catalogoPermissoes = catalogoCompleto.filter((p) =>
      canAccessDiretoriaEscopo(p.diretoria, dirAccess)
    );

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

    // Grupos de Acesso filtrados por escopo (interno preserva documentos legados sem campo 'tipo')
    const gruposMap = new Map();
    const grupos = [];
    gruposSnap.forEach((doc) => {
      const data = doc.data() || {};
      const docTipo = data.tipo === "cliente" ? "cliente" : "interno";
      if (docTipo !== normalizedScope) return;

      const membros = sanitizeMembros(data.membros);
      const criadoEmDate = data.criadoEm?.toDate
        ? data.criadoEm.toDate().toISOString()
        : null;

      gruposMap.set(doc.id, data.nome || "Sem nome");

      const basePermissoes =
        normalizedScope === "cliente"
          ? sanitizeClientGroupPermissoes(data.permissoes)
          : data.permissoes;

      grupos.push({
        id: doc.id,
        nome: data.nome || "Sem nome",
        descricao: data.descricao || "",
        diretoria: data.diretoria || "",
        diretoriaNome:
          diretoriasMap.get(data.diretoria) || "Diretoria não informada",
        tipo: normalizedScope,
        tipoInterno:
          normalizedScope === "interno"
            ? data.tipoInterno === "master"
              ? "master"
              : "operador"
            : null,
        permissoes: filterRoutePermissoesForAccess(basePermissoes, dirAccess),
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

    // Lista de usuários filtrada estritamente para o escopo
    const usuarios = allAuthUsers
      .map((authUser) => {
        const fsData = fsUsersMap.get(authUser.uid) || {};
        const tipoUsuario = resolveTipoUsuario(authUser, fsData);
        if (tipoUsuario !== normalizedScope) return null;

        const clienteId =
          normalizedScope === "cliente" ? fsData.clienteId || null : null;
        const clienteObj = clienteId ? clientesMap.get(clienteId) : null;
        const role =
          normalizedScope === "cliente"
            ? "cliente"
            : authUser.customClaims?.role || "operador";
        const grupoAcessoId = fsData.grupoAcessoId || null;
        const grupoAcessoNome = grupoAcessoId
          ? gruposMap.get(grupoAcessoId) || "Grupo não localizado"
          : null;

        const rawPermissoesObj =
          fsData.permissoes && typeof fsData.permissoes === "object"
            ? sanitizePermissoesMap(fsData.permissoes)
            : {};
        const permissoesObj = {};
        for (const [permKey, permVal] of Object.entries(rawPermissoesObj)) {
          const permDir =
            permDiretoriaMap.get(permKey) || resolvePermissaoDiretoria(permKey);
          if (canAccessDiretoriaEscopo(permDir, dirAccess)) {
            permissoesObj[permKey] = permVal;
          }
        }

        return {
          uid: authUser.uid,
          nome: fsData.nome || authUser.displayName || "",
          email: fsData.email || authUser.email || "",
          cargo: fsData.cargo || "",
          role,
          clienteId,
          clienteNome: clienteObj?.nome || fsData.clienteNome || null,
          clienteCor: clienteObj?.corSistema || fsData.clienteCor || null,
          tipoUsuario,
          disabled: Boolean(authUser.disabled),
          grupoAcessoId,
          grupoAcessoNome,
          permissoes: permissoesObj,
        };
      })
      .filter(Boolean);

    usuarios.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      grupos,
      auxiliares: {
        diretorias,
        usuarios,
        catalogoPermissoes,
      },
      minhasPermissoes: auth.access?.acoes || {},
      diretoriaAccess: dirAccess,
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

export async function handleGruposAcessoPost(request, { scope, rota }) {
  const normalizedScope = normalizeScope(scope);
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota,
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
    const { nome, descricao, diretoria, tipoInterno, permissoes, membros } =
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
    const normalizedTipo = normalizedScope;

    const normalizedTipoInterno =
      normalizedTipo === "interno"
        ? TIPOS_INTERNOS_VALIDOS.includes(tipoInterno)
          ? tipoInterno
          : "operador"
        : null;

    const dirAccess = getStrictDiretoriaAccess(auth.access);

    const rawPermissoes = filterRoutePermissoesForAccess(permissoes, dirAccess);
    const normalizedPermissoes =
      normalizedTipo === "cliente"
        ? sanitizeClientGroupPermissoes(rawPermissoes)
        : rawPermissoes;
    const normalizedMembros = await filterCompatibleMembers({
      uids: sanitizeMembros(membros),
      scope: normalizedTipo,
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

    if (normalizedMembros.length > 0) {
      await Promise.all([
        removeMembersFromOtherGroups({
          uids: normalizedMembros,
          excludeGroupId: docRef.id,
          scope: normalizedTipo,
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

export async function handleGruposAcessoPatch(request, { scope, rota }) {
  const normalizedScope = normalizeScope(scope);
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota,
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
    const { id, nome, descricao, diretoria, tipoInterno, permissoes, membros } =
      body ?? {};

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

    const existingData = snap.data() || {};
    const existingTipo =
      existingData.tipo === "cliente" ? "cliente" : "interno";

    if (existingTipo !== normalizedScope) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Este grupo pertence a outro módulo de controle de acesso.",
        },
        { status: 403 }
      );
    }

    const updatePayload = {
      tipo: normalizedScope,
    };

    if (typeof nome === "string" && nome.trim()) {
      updatePayload.nome = nome.trim();
    }
    if (typeof descricao === "string") {
      updatePayload.descricao = descricao.trim();
    }
    if (typeof diretoria === "string") {
      updatePayload.diretoria = diretoria.trim();
    }
    if (normalizedScope === "interno") {
      if (tipoInterno !== undefined) {
        updatePayload.tipoInterno = TIPOS_INTERNOS_VALIDOS.includes(tipoInterno)
          ? tipoInterno
          : "operador";
      }
    } else {
      updatePayload.tipoInterno = null;
    }

    const dirAccess = getStrictDiretoriaAccess(auth.access);

    if (Array.isArray(permissoes)) {
      const existingPerms = sanitizePermissoes(existingData.permissoes);
      const preservedHiddenSet = new Set();

      // Preserva rotas de diretorias às quais o operador atual não possui acesso
      for (const routeId of existingPerms) {
        if (
          !canAccessDiretoriaEscopo(
            getRouteDiretoriaEscopo(routeId),
            dirAccess
          )
        ) {
          preservedHiddenSet.add(routeId);
          const ancestors = ROUTE_ANCESTORS_MAP.get(routeId) || [];
          for (const ancId of ancestors) {
            preservedHiddenSet.add(ancId);
          }
        }
      }

      const allowedSubmitted = filterRoutePermissoesForAccess(
        permissoes,
        dirAccess
      );
      const mergedPerms = Array.from(
        new Set([...preservedHiddenSet, ...allowedSubmitted])
      );

      updatePayload.permissoes =
        normalizedScope === "cliente"
          ? sanitizeClientGroupPermissoes(mergedPerms)
          : mergedPerms;
    }

    let membrosNovos = null;
    if (Array.isArray(membros)) {
      membrosNovos = await filterCompatibleMembers({
        uids: sanitizeMembros(membros),
        scope: normalizedScope,
      });
      updatePayload.membros = membrosNovos;
    }

    updatePayload.atualizadoEm = Timestamp.now();

    await docRef.update(updatePayload);

    const membrosAntigos = sanitizeMembros(existingData.membros);
    if (membrosNovos) {
      const removidos = membrosAntigos.filter((m) => !membrosNovos.includes(m));
      const adicionados = membrosNovos.filter(
        (m) => !membrosAntigos.includes(m)
      );

      await Promise.all([
        removeMembersFromOtherGroups({
          uids: adicionados,
          excludeGroupId: id,
          scope: normalizedScope,
        }),
        syncGrupoAcessoMembros({
          uids: removidos,
          grupoAcessoId: null,
          preferredRole: normalizedScope === "cliente" ? "cliente" : "operador",
        }),
        syncGrupoAcessoMembros({
          uids: adicionados,
          grupoAcessoId: id,
          preferredRole: normalizedScope === "cliente" ? "cliente" : "operador",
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

    const visibleResponsePermissoes = filterRoutePermissoesForAccess(
      normalizedScope === "cliente"
        ? sanitizeClientGroupPermissoes(
            updatePayload.permissoes ?? existingData.permissoes
          )
        : updatePayload.permissoes ?? existingData.permissoes,
      dirAccess
    );

    return NextResponse.json({
      success: true,
      grupo: {
        id,
        ...existingData,
        ...updatePayload,
        permissoes: visibleResponsePermissoes,
        quantidadeMembros: (
          updatePayload.membros ??
          existingData.membros ??
          []
        ).length,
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

export async function handleGruposAcessoDelete(request, { scope, rota }) {
  const normalizedScope = normalizeScope(scope);
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota,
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

    const data = snap.data() || {};
    const existingTipo = data.tipo === "cliente" ? "cliente" : "interno";

    if (existingTipo !== normalizedScope) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Este grupo pertence a outro módulo de controle de acesso.",
        },
        { status: 403 }
      );
    }

    const membros = sanitizeMembros(data.membros);

    if (membros.length > 0) {
      await syncGrupoAcessoMembros({
        uids: membros,
        grupoAcessoId: null,
        preferredRole: normalizedScope === "cliente" ? "cliente" : "operador",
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

export async function handlePermissoesUsuarioPatch(request, { scope, rota }) {
  const normalizedScope = normalizeScope(scope);
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota,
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

    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { uid, permissoes } = body ?? {};

    if (!uid || typeof uid !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "UID do usuário é obrigatório." },
        { status: 400 }
      );
    }

    const dirAccess = getStrictDiretoriaAccess(auth.access);

    if (!dirAccess.hasAny) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error:
            "Você precisa da permissão 'permissoes_dips' ou 'permissoes_dop' para alterar permissões de usuários.",
        },
        { status: 403 }
      );
    }

    // Evita autoelevação: quem não é administrador não altera as próprias permissões
    if (uid === session.uid && !auth.access.isAdmin) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Você não pode alterar as suas próprias permissões.",
        },
        { status: 403 }
      );
    }

    let authUser;
    try {
      authUser = await adminAuth.getUser(uid);
    } catch (err) {
      if (err?.code === "auth/user-not-found") {
        return NextResponse.json(
          { code: "NOT_FOUND", error: "Usuário não encontrado." },
          { status: 404 }
        );
      }
      throw err;
    }

    const snap = await getUsuarioDocSnapshot(uid, {
      role: authUser.customClaims?.role,
    });

    if (!snap || !snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Usuário não encontrado no Firestore." },
        { status: 404 }
      );
    }

    const userData = snap.data() || {};
    if (resolveTipoUsuario(authUser, userData) !== normalizedScope) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Usuário incompatível com este módulo de permissões.",
        },
        { status: 403 }
      );
    }

    const catalogSnap = await adminDb.collection("permissoes_sistema").get();
    const catalogDiretoriaMap = new Map();
    catalogSnap.docs.forEach((d) => {
      catalogDiretoriaMap.set(
        d.id,
        resolvePermissaoDiretoria(d.id, d.data() || {})
      );
    });

    const idsValidos = new Set([
      ...catalogSnap.docs.map((d) => d.id),
      ...IDS_PADRAO_PERMISSOES,
    ]);

    const existingPermissoes = sanitizePermissoesBooleanMap(userData.permissoes);
    const mergedPermissoes = {};

    // Preserva permissões de diretorias às quais o operador atual não tem acesso
    for (const [key, value] of Object.entries(existingPermissoes)) {
      const permDir =
        catalogDiretoriaMap.get(key) || resolvePermissaoDiretoria(key);
      if (!canAccessDiretoriaEscopo(permDir, dirAccess)) {
        mergedPermissoes[key] = value;
      }
    }

    // Aplica apenas alterações em permissões de diretorias acessíveis pelo operador atual
    for (const [key, value] of Object.entries(
      sanitizePermissoesBooleanMap(permissoes)
    )) {
      if (!idsValidos.has(key)) continue;
      const permDir =
        catalogDiretoriaMap.get(key) || resolvePermissaoDiretoria(key);
      if (canAccessDiretoriaEscopo(permDir, dirAccess)) {
        mergedPermissoes[key] = value;
      }
    }

    await snap.ref.update({
      permissoes: mergedPermissoes,
      atualizadoEm: Timestamp.now(),
    });

    invalidateAccessCache(uid);

    const visiblePermissoes = {};
    for (const [key, value] of Object.entries(mergedPermissoes)) {
      const permDir =
        catalogDiretoriaMap.get(key) || resolvePermissaoDiretoria(key);
      if (canAccessDiretoriaEscopo(permDir, dirAccess)) {
        visiblePermissoes[key] = value;
      }
    }

    const totalHabilitadas =
      Object.values(visiblePermissoes).filter(Boolean).length;

    await auditLog("usuario_permissoes_atualizadas", {
      ip,
      atualizadoPorUid: session.uid,
      alvoUid: uid,
      totalHabilitadas,
    });

    return NextResponse.json({
      success: true,
      uid,
      permissoes: visiblePermissoes,
      totalHabilitadas,
    });
  } catch (error) {
    console.error("[PERMISSOES_USUARIO_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao salvar permissões",
        error: "Não foi possível atualizar as permissões do usuário.",
      },
      { status: 500 }
    );
  }
}
