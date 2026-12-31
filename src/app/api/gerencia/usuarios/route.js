import { NextResponse } from "next/server";
import { adminAuth, adminDb, adminStorage, FieldValue, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { canAccessRoute, invalidateAccessCache } from "@/lib/access";
import {
  deleteStorageFileBestEffort,
  resolveStorageBucket,
  uploadAvatarBufferToStorage,
  validateAvatarUploadFile,
} from "@/lib/avatar-server";
import {
  USUARIOS_INTERNOS_COLLECTION,
  USUARIOS_CLIENTES_COLLECTION,
  getUsuarioDocSnapshot,
  resolveTipoUsuario,
} from "@/lib/usuarios-collections";
import { sanitizeClientGroupPermissoes } from "@/lib/client-access-routes";
import {
  EVENTO_TROCA_SENHA,
  dadosDoUsuario,
  registrarAcesso,
  temLocalizacao,
} from "@/lib/auditoria-auth";
import { getClientIp, isSameOrigin } from "@/lib/security";

const INTERNAL_ROLES = ["adm", "operador"];
const ALLOWED_TIPOS = ["interno", "cliente"];

function getDefaultPassword() {
  return `Odeen@${new Date().getFullYear()}`;
}

function getRouteIdForTipo(tipo) {
  if (tipo === "cliente") return "gerencia-usuarios-clientes";
  if (tipo === "prestador") return "gerencia-usuarios-prestadores";
  return "gerencia-usuarios-internos";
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

async function resolveClienteData(clienteId) {
  if (typeof clienteId !== "string" || !clienteId.trim()) return null;
  const cliSnap = await adminDb.collection("clientes").doc(clienteId.trim()).get();
  if (!cliSnap.exists) return null;
  const cliData = cliSnap.data() || {};
  return {
    clienteId: cliSnap.id,
    clienteNome: cliData.nome || null,
    clienteCor: cliData.corSistema || "#3b82f6",
  };
}

async function resolveUenData(uenId) {
  const empty = {
    uenId: null,
    uenNome: null,
    diretoriaId: null,
    diretoriaNome: null,
  };
  if (typeof uenId !== "string" || !uenId.trim()) return empty;

  const uenSnap = await adminDb.collection("uens").doc(uenId.trim()).get();
  if (!uenSnap.exists) return empty;

  const uenData = uenSnap.data() || {};
  const resolvedUenId = uenSnap.id;
  const resolvedUenNome = uenData.nome || null;
  let resolvedDiretoriaId = null;
  let resolvedDiretoriaNome = null;

  const rawDirId = uenData.diretoriaId || uenData.diretoriaID || "";
  if (rawDirId) {
    resolvedDiretoriaId = rawDirId;
    const dirSnap = await adminDb.collection("diretorias").doc(rawDirId).get();
    if (dirSnap.exists) {
      resolvedDiretoriaNome = dirSnap.data()?.nome || null;
    }
  }

  return {
    uenId: resolvedUenId,
    uenNome: resolvedUenNome,
    diretoriaId: resolvedDiretoriaId,
    diretoriaNome: resolvedDiretoriaNome,
  };
}

async function resolveGrupoAcessoCliente(grupoAcessoId) {
  if (typeof grupoAcessoId !== "string" || !grupoAcessoId.trim()) {
    return { valid: true, grupo: null };
  }
  const cleanId = grupoAcessoId.trim();
  const snap = await adminDb.collection("grupos_acesso").doc(cleanId).get();
  if (!snap.exists) {
    return {
      valid: false,
      status: 404,
      title: "Grupo de acesso não encontrado",
      error: "O grupo de acesso selecionado não foi encontrado no sistema.",
    };
  }
  const data = snap.data() || {};
  if (data.tipo !== "cliente") {
    return {
      valid: false,
      status: 400,
      title: "Grupo incompatível",
      error:
        "Usuários de clientes só podem ser vinculados a grupos de acesso do tipo Cliente.",
    };
  }
  return {
    valid: true,
    grupo: {
      id: snap.id,
      nome: data.nome || "Grupo sem nome",
      permissoes: sanitizeClientGroupPermissoes(data.permissoes || []),
    },
  };
}

async function syncUsuarioGrupoAcessoMembership({
  uid,
  previousGrupoId = null,
  nextGrupoId = null,
}) {
  const prevId =
    typeof previousGrupoId === "string" && previousGrupoId.trim()
      ? previousGrupoId.trim()
      : null;
  const nextId =
    typeof nextGrupoId === "string" && nextGrupoId.trim()
      ? nextGrupoId.trim()
      : null;

  if (prevId === nextId && !nextId) return;

  const ops = [];
  if (prevId && prevId !== nextId) {
    ops.push(
      adminDb
        .collection("grupos_acesso")
        .doc(prevId)
        .update({
          membros: FieldValue.arrayRemove(uid),
          atualizadoEm: Timestamp.now(),
        })
        .catch(() => {})
    );
  }
  if (nextId) {
    ops.push(
      adminDb
        .collection("grupos_acesso")
        .doc(nextId)
        .update({
          membros: FieldValue.arrayUnion(uid),
          atualizadoEm: Timestamp.now(),
        })
        .catch(() => {})
    );
  }
  if (ops.length > 0) {
    await Promise.all(ops);
  }
}

function sanitizeNotificacoes(raw, existing = {}) {
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...existing }
      : {};
  const input =
    raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};

  if (typeof input.octadesk === "boolean") {
    base.octadesk = input.octadesk;
  } else if (typeof base.octadesk !== "boolean") {
    base.octadesk = false;
  }

  if (typeof input.tickets === "boolean") {
    base.tickets = input.tickets;
  } else if (typeof base.tickets !== "boolean") {
    base.tickets = false;
  }

  return base;
}

function serializeUsuario(authUser, fsData = {}, clientGroupsMap = null) {
  const criadoEmDate = fsData.criadoEm?.toDate
    ? fsData.criadoEm.toDate().toISOString()
    : authUser.metadata?.creationTime || null;

  const tipoUsuario = resolveTipoUsuario(authUser, fsData);
  const clienteId = fsData.clienteId || null;
  const role =
    tipoUsuario === "cliente"
      ? "cliente"
      : authUser.customClaims?.role === "adm"
      ? "adm"
      : "operador";

  let grupoAcessoId =
    typeof fsData.grupoAcessoId === "string" && fsData.grupoAcessoId.trim()
      ? fsData.grupoAcessoId.trim()
      : null;
  let grupoAcessoNome = null;
  let grupoPermissoes = [];

  if (tipoUsuario === "cliente" && clientGroupsMap && grupoAcessoId) {
    const grp = clientGroupsMap.get(grupoAcessoId);
    if (grp && grp.membros.includes(authUser.uid)) {
      grupoAcessoNome = grp.nome;
      grupoPermissoes = grp.permissoes;
    } else {
      // Vínculo inconsistente ou grupo removido
      grupoAcessoId = null;
    }
  }

  return {
    uid: authUser.uid,
    tipoUsuario,
    nome: fsData.nome || authUser.displayName || "",
    email: fsData.email || authUser.email || "",
    cargo: fsData.cargo || "",
    role,
    clienteId,
    clienteNome: fsData.clienteNome || null,
    clienteCor: fsData.clienteCor || null,
    timeCliente:
      clienteId &&
      typeof fsData.timeCliente === "string" &&
      fsData.timeCliente.trim()
        ? fsData.timeCliente.trim()
        : null,
    grupoAcessoId,
    grupoAcessoNome,
    grupoPermissoes,
    uenId: fsData.uenId || null,
    uenNome: fsData.uenNome || null,
    diretoriaId: fsData.diretoriaId || null,
    diretoriaNome: fsData.diretoriaNome || null,
    notificacoes:
      tipoUsuario === "interno"
        ? sanitizeNotificacoes(fsData.notificacoes)
        : undefined,
    avatarUrl: fsData.avatarUrl || authUser.photoURL || "",
    disabled: Boolean(authUser.disabled),
    criadoEm: criadoEmDate,
    sincronizadoFirestore: Boolean(fsData && Object.keys(fsData).length > 0),
  };
}

// GET /api/gerencia/usuarios -> Lista usuários filtrados por tipo ('interno' | 'cliente')
// ?scope=clientes -> lista clientes sob demanda (exclusivo para rota de usuários clientes)
// ?scope=uens -> lista UENs e diretorias sob demanda (exclusivo para rota de usuários internos)
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia", request });
    if (!auth.ok) return auth.response;

    if (!adminAuth || !adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Firebase Admin ou Firestore (db 'interno') não configurado.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");

    // Busca sob demanda exclusiva de Clientes (rota de usuários Clientes)
    if (scope === "clientes") {
      if (!canAccessRoute(auth.access, "gerencia-usuarios-clientes")) {
        return NextResponse.json(
          { code: "FORBIDDEN", error: "Você não tem acesso a este módulo." },
          { status: 403 }
        );
      }

      const clientesSnap = await adminDb.collection("clientes").get();
      const clientes = [];
      clientesSnap.forEach((doc) => {
        const data = doc.data();
        clientes.push({
          id: doc.id,
          nome: data.nome || "Cliente sem nome",
          corSistema: data.corSistema || "#3b82f6",
          times: Array.isArray(data.times) ? data.times : [],
        });
      });
      clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ clientes });
    }

    // Busca sob demanda exclusiva de Grupos de Acesso do tipo Cliente (rota de usuários Clientes)
    if (scope === "grupos_cliente") {
      if (!canAccessRoute(auth.access, "gerencia-usuarios-clientes")) {
        return NextResponse.json(
          { code: "FORBIDDEN", error: "Você não tem acesso a este módulo." },
          { status: 403 }
        );
      }

      const gruposSnap = await adminDb
        .collection("grupos_acesso")
        .where("tipo", "==", "cliente")
        .get();
      const gruposCliente = [];
      gruposSnap.forEach((doc) => {
        const data = doc.data() || {};
        gruposCliente.push({
          id: doc.id,
          nome: data.nome || "Grupo sem nome",
          descricao: data.descricao || "",
          permissoes: sanitizeClientGroupPermissoes(data.permissoes || []),
        });
      });
      gruposCliente.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ gruposCliente });
    }

    // Busca sob demanda exclusiva de UENs e Diretorias (rota de usuários Internos)
    if (scope === "uens") {
      if (!canAccessRoute(auth.access, "gerencia-usuarios-internos")) {
        return NextResponse.json(
          { code: "FORBIDDEN", error: "Você não tem acesso a este módulo." },
          { status: 403 }
        );
      }

      const [uensSnap, diretoriasSnap] = await Promise.all([
        adminDb.collection("uens").get(),
        adminDb.collection("diretorias").get(),
      ]);

      const diretoriasMap = new Map();
      const diretorias = [];
      diretoriasSnap.forEach((doc) => {
        const data = doc.data();
        const item = {
          id: doc.id,
          nome: data.nome || "Diretoria sem nome",
        };
        diretorias.push(item);
        diretoriasMap.set(doc.id, item);
      });
      diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      const uens = [];
      uensSnap.forEach((doc) => {
        const data = doc.data();
        const rawDirId = data.diretoriaId || data.diretoriaID || "";
        const dirObj = rawDirId ? diretoriasMap.get(rawDirId) : null;
        uens.push({
          id: doc.id,
          nome: data.nome || "UEN sem nome",
          diretoriaId: rawDirId || null,
          diretoriaNome: dirObj ? dirObj.nome : null,
        });
      });
      uens.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return NextResponse.json({ uens, diretorias });
    }

    const rawTipo = (searchParams.get("tipo") || "interno").trim().toLowerCase();
    if (!ALLOWED_TIPOS.includes(rawTipo)) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Tipo de usuário inválido." },
        { status: 400 }
      );
    }

    if (!canAccessRoute(auth.access, getRouteIdForTipo(rawTipo))) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Você não tem acesso a este módulo." },
        { status: 403 }
      );
    }

    let authUsers;
    const firestoreMap = new Map();
    let clientGroupsMap = null;

    if (rawTipo === "cliente") {
      const [
        usersResult,
        clientUsersSnap,
        legacyClientSnap,
        clientGroupsSnap,
      ] = await Promise.all([
        listAllAuthUsers(),
        adminDb.collection(USUARIOS_CLIENTES_COLLECTION).get(),
        adminDb
          .collection(USUARIOS_INTERNOS_COLLECTION)
          .where("clienteId", "!=", null)
          .get(),
        adminDb
          .collection("grupos_acesso")
          .where("tipo", "==", "cliente")
          .get(),
      ]);
      authUsers = usersResult;

      clientGroupsMap = new Map();
      clientGroupsSnap.forEach((doc) => {
        const gData = doc.data() || {};
        clientGroupsMap.set(doc.id, {
          id: doc.id,
          nome: gData.nome || "Grupo sem nome",
          permissoes: sanitizeClientGroupPermissoes(gData.permissoes || []),
          membros: Array.isArray(gData.membros) ? gData.membros : [],
        });
      });

      legacyClientSnap.forEach((doc) => {
        firestoreMap.set(doc.id, doc.data());
      });
      clientUsersSnap.forEach((doc) => {
        firestoreMap.set(doc.id, doc.data());
      });

      const missingClientRefs = authUsers
        .filter(
          (u) =>
            u.customClaims?.role === "cliente" && !firestoreMap.has(u.uid)
        )
        .map((u) =>
          adminDb.collection(USUARIOS_INTERNOS_COLLECTION).doc(u.uid)
        );

      if (missingClientRefs.length > 0) {
        const legacySnaps = await adminDb.getAll(...missingClientRefs);
        legacySnaps.forEach((snap) => {
          if (snap.exists) {
            firestoreMap.set(snap.id, snap.data());
          }
        });
      }
    } else {
      const [usersResult, firestoreSnap] = await Promise.all([
        listAllAuthUsers(),
        adminDb.collection(USUARIOS_INTERNOS_COLLECTION).get(),
      ]);
      authUsers = usersResult;

      firestoreSnap.forEach((doc) => {
        firestoreMap.set(doc.id, doc.data());
      });
    }

    const usuarios = authUsers
      .map((authUser) => {
        const fsData = firestoreMap.get(authUser.uid) || {};
        return serializeUsuario(authUser, fsData, clientGroupsMap);
      })
      .filter((u) => u.tipoUsuario === rawTipo);

    usuarios.sort((a, b) => {
      const dateA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const dateB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return dateB - dateA;
    });

    return NextResponse.json({
      usuarios,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[GERENCIA_USUARIOS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao listar os usuários cadastrados.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/usuarios -> Cria novo usuário interno ou usuário de cliente
export async function POST(request) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia",
      acao: "criar_usuario",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminAuth || !adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Firebase Admin não está inicializado no servidor.",
        },
        { status: 503 }
      );
    }

    let body = null;
    let avatarFile = null;
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const rawPayload = formData.get("payload");
      if (typeof rawPayload === "string" && rawPayload.trim()) {
        try {
          body = JSON.parse(rawPayload);
        } catch {
          return NextResponse.json(
            {
              code: "INVALID_INPUT",
              title: "Dados inválidos",
              error: "Formato inválido para os dados do usuário.",
            },
            { status: 400 }
          );
        }
      } else {
        body = {};
      }
      const candidateFile = formData.get("avatar") || formData.get("file");
      if (candidateFile && typeof candidateFile.arrayBuffer === "function") {
        avatarFile = candidateFile;
      }
    } else {
      body = await request.json();
    }

    const {
      tipo,
      nome,
      email,
      cargo,
      role,
      clienteId,
      timeCliente,
      grupoAcessoId,
      uenId,
      notificacoes,
    } = body ?? {};

    const targetTipo =
      typeof tipo === "string" ? tipo.trim().toLowerCase() : "interno";

    if (!ALLOWED_TIPOS.includes(targetTipo)) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Tipo de usuário inválido",
          error: "Selecione um tipo de usuário válido para cadastro.",
        },
        { status: 400 }
      );
    }

    if (!canAccessRoute(auth.access, getRouteIdForTipo(targetTipo))) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Você não tem acesso a este módulo." },
        { status: 403 }
      );
    }

    let pendingAvatar = null;
    if (avatarFile) {
      if (targetTipo !== "interno") {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Tipo incompatível",
            error:
              "O envio de foto no cadastro é permitido apenas para usuários internos.",
          },
          { status: 400 }
        );
      }

      if (!adminStorage) {
        return NextResponse.json(
          {
            code: "SERVER_ERROR",
            error: "Serviço de Storage indisponível no momento.",
          },
          { status: 503 }
        );
      }

      const bucket = resolveStorageBucket();
      if (!bucket) {
        return NextResponse.json(
          {
            code: "SERVER_ERROR",
            error: "Bucket de Storage não configurado no servidor.",
          },
          { status: 503 }
        );
      }

      const validation = await validateAvatarUploadFile(avatarFile);
      if (!validation.ok) {
        return NextResponse.json(
          {
            code: validation.code,
            title: "Foto inválida",
            error: validation.error,
          },
          { status: validation.status }
        );
      }

      pendingAvatar = {
        bucket,
        buffer: validation.buffer,
        detected: validation.detected,
      };
    }

    if (
      typeof nome !== "string" ||
      !nome.trim() ||
      typeof email !== "string" ||
      !email.trim()
    ) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Dados incompletos",
          error: "Preencha nome e e-mail para cadastrar o usuário.",
        },
        { status: 400 }
      );
    }

    const defaultPassword = getDefaultPassword();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedNome = nome.trim();
    const normalizedCargo = typeof cargo === "string" ? cargo.trim() : "";

    let normalizedRole = "operador";
    let clienteFields = {
      clienteId: null,
      clienteNome: null,
      clienteCor: null,
      timeCliente: null,
      grupoAcessoId: null,
    };
    let resolvedGrupoCliente = null;
    let uenFields = {
      uenId: null,
      uenNome: null,
      diretoriaId: null,
      diretoriaNome: null,
    };

    if (targetTipo === "interno") {
      if (!normalizedCargo) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Dados incompletos",
            error: "Preencha nome, e-mail e cargo para cadastrar o usuário.",
          },
          { status: 400 }
        );
      }

      normalizedRole = INTERNAL_ROLES.includes(role) ? role : "operador";
      uenFields = await resolveUenData(uenId);
    } else {
      // Cadastro de usuário de cliente
      const normalizedClienteId =
        typeof clienteId === "string" && clienteId.trim()
          ? clienteId.trim()
          : null;

      if (!normalizedClienteId) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Cliente obrigatório",
            error: "Selecione o cliente vinculado para cadastrar este usuário.",
          },
          { status: 400 }
        );
      }

      const resolvedCliente = await resolveClienteData(normalizedClienteId);
      if (!resolvedCliente) {
        return NextResponse.json(
          {
            code: "NOT_FOUND",
            title: "Cliente não encontrado",
            error: "O cliente selecionado não foi encontrado no sistema.",
          },
          { status: 404 }
        );
      }

      const grupoCheck = await resolveGrupoAcessoCliente(grupoAcessoId);
      if (!grupoCheck.valid) {
        return NextResponse.json(
          {
            code: grupoCheck.status === 404 ? "NOT_FOUND" : "INVALID_INPUT",
            title: grupoCheck.title,
            error: grupoCheck.error,
          },
          { status: grupoCheck.status }
        );
      }
      resolvedGrupoCliente = grupoCheck.grupo;

      normalizedRole = "cliente";
      clienteFields = {
        ...resolvedCliente,
        timeCliente:
          typeof timeCliente === "string" && timeCliente.trim()
            ? timeCliente.trim()
            : null,
        grupoAcessoId: resolvedGrupoCliente ? resolvedGrupoCliente.id : null,
      };
    }

    const userRecord = await adminAuth.createUser({
      email: normalizedEmail,
      password: defaultPassword,
      displayName: normalizedNome,
    });

    await adminAuth.setCustomUserClaims(userRecord.uid, {
      role: normalizedRole,
    });

    let avatarFields = {};
    let avatarWarning = null;
    if (pendingAvatar) {
      let uploaded = null;
      try {
        uploaded = await uploadAvatarBufferToStorage({
          bucket: pendingAvatar.bucket,
          uid: userRecord.uid,
          buffer: pendingAvatar.buffer,
          detected: pendingAvatar.detected,
          updatedByUid: auth.access.uid,
        });
        await adminAuth.updateUser(userRecord.uid, { photoURL: uploaded.url });
        avatarFields = {
          avatarUrl: uploaded.url,
          avatarStoragePath: uploaded.storagePath,
        };
      } catch (avatarErr) {
        if (uploaded?.storagePath) {
          await deleteStorageFileBestEffort(
            pendingAvatar.bucket,
            uploaded.storagePath
          );
        }
        console.error(
          "[GERENCIA_USUARIOS_POST_AVATAR]",
          avatarErr?.code || avatarErr?.message
        );
        avatarWarning =
          "O usuário foi cadastrado, mas não foi possível salvar a foto no Storage.";
      }
    }

    const targetCollection =
      targetTipo === "cliente"
        ? USUARIOS_CLIENTES_COLLECTION
        : USUARIOS_INTERNOS_COLLECTION;

    const criadoEmTimestamp = Timestamp.now();
    const notificacoesMap =
      targetTipo === "interno" ? sanitizeNotificacoes(notificacoes) : undefined;
    const firestoreDoc = {
      tipoUsuario: targetTipo,
      nome: normalizedNome,
      email: normalizedEmail,
      cargo: normalizedCargo,
      ...clienteFields,
      ...uenFields,
      ...avatarFields,
      ...(targetTipo === "interno" ? { notificacoes: notificacoesMap } : {}),
      criadoEm: criadoEmTimestamp,
    };

    await adminDb
      .collection(targetCollection)
      .doc(userRecord.uid)
      .set(firestoreDoc);

    if (targetTipo === "cliente" && resolvedGrupoCliente) {
      await syncUsuarioGrupoAcessoMembership({
        uid: userRecord.uid,
        previousGrupoId: null,
        nextGrupoId: resolvedGrupoCliente.id,
      });
    }

    return NextResponse.json(
      {
        success: true,
        defaultPassword,
        ...(avatarWarning ? { avatarWarning } : {}),
        usuario: {
          uid: userRecord.uid,
          tipoUsuario: targetTipo,
          nome: normalizedNome,
          email: normalizedEmail,
          cargo: normalizedCargo,
          role: normalizedRole,
          ...clienteFields,
          grupoAcessoNome: resolvedGrupoCliente?.nome || null,
          grupoPermissoes: resolvedGrupoCliente?.permissoes || [],
          ...uenFields,
          avatarUrl: avatarFields.avatarUrl || "",
          ...(targetTipo === "interno" ? { notificacoes: notificacoesMap } : {}),
          disabled: false,
          criadoEm: criadoEmTimestamp.toDate().toISOString(),
          sincronizadoFirestore: true,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[GERENCIA_USUARIOS_POST]", error?.code || error?.message);

    if (error?.code === "auth/email-already-exists") {
      return NextResponse.json(
        {
          code: "EMAIL_ALREADY_EXISTS",
          title: "E-mail já cadastrado",
          error: "Já existe um usuário registrado com este endereço de e-mail.",
        },
        { status: 409 }
      );
    }

    if (error?.code === "auth/invalid-email") {
      return NextResponse.json(
        {
          code: "INVALID_EMAIL",
          title: "E-mail inválido",
          error: "O endereço de e-mail informado não é válido.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao criar usuário",
        error: "Não foi possível concluir o cadastro no Auth/Firestore.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/usuarios -> Edita usuário, bloqueia/desbloqueia no Auth ou reseta senha
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const baseAuth = await authorize({ rota: "gerencia", request });
    if (!baseAuth.ok) return baseAuth.response;

    if (!adminAuth || !adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Firebase Admin não está inicializado no servidor.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const {
      uid,
      tipo,
      nome,
      email,
      cargo,
      role,
      clienteId,
      timeCliente,
      grupoAcessoId,
      uenId,
      notificacoes,
      disabled,
      resetPassword,
      localizacao,
    } = body ?? {};

    if (!uid || typeof uid !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "UID do usuário é obrigatório." },
        { status: 400 }
      );
    }

    const isTogglingBlock = typeof disabled === "boolean";
    const isEditingUser =
      typeof nome === "string" ||
      typeof email === "string" ||
      typeof cargo === "string" ||
      typeof role === "string" ||
      clienteId !== undefined ||
      timeCliente !== undefined ||
      grupoAcessoId !== undefined ||
      uenId !== undefined ||
      notificacoes !== undefined ||
      resetPassword === true;

    if (!isTogglingBlock && !isEditingUser) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Nenhuma alteração informada." },
        { status: 400 }
      );
    }

    if (isTogglingBlock) {
      const blockAuth = await authorize({
        rota: "gerencia",
        acao: "bloquear_usuarios",
        strict: true,
        request,
      });
      if (!blockAuth.ok) return blockAuth.response;
    }

    if (isEditingUser) {
      const editAuth = await authorize({
        rota: "gerencia",
        acao: "editar_usuario",
        strict: true,
        request,
      });
      if (!editAuth.ok) return editAuth.response;
    }

    if (resetPassword === true && !temLocalizacao(localizacao)) {
      return NextResponse.json(
        {
          code: "LOCATION_REQUIRED",
          title: "Localização obrigatória",
          error: "Permita a localização no navegador para redefinir a senha.",
        },
        { status: 403 }
      );
    }

    const existingAuthUser = await adminAuth.getUser(uid);
    const existingSnap = await getUsuarioDocSnapshot(uid, {
      role: existingAuthUser.customClaims?.role,
    });
    const existingFsData = existingSnap?.exists ? existingSnap.data() || {} : {};
    const targetTipo = resolveTipoUsuario(existingAuthUser, existingFsData);

    if (typeof tipo === "string" && tipo.trim().toLowerCase() !== targetTipo) {
      return NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Tipo de usuário incompatível com o módulo solicitado.",
        },
        { status: 403 }
      );
    }

    if (!canAccessRoute(baseAuth.access, getRouteIdForTipo(targetTipo))) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Você não tem acesso a este módulo." },
        { status: 403 }
      );
    }

    const defaultPassword = getDefaultPassword();
    const authUpdate = {};

    if (typeof email === "string") {
      if (!email.trim()) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "E-mail é obrigatório." },
          { status: 400 }
        );
      }
      authUpdate.email = email.trim().toLowerCase();
    }
    if (typeof nome === "string") {
      if (!nome.trim()) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Nome é obrigatório." },
          { status: 400 }
        );
      }
      authUpdate.displayName = nome.trim();
    }
    if (resetPassword === true) {
      authUpdate.password = defaultPassword;
    }
    if (typeof disabled === "boolean") {
      authUpdate.disabled = disabled;
    }

    let nextRole;
    let clienteFieldsUpdate = {};
    let uenFieldsUpdate = {};
    let cargoUpdate = {};
    let notificacoesUpdate = {};

    if (targetTipo === "interno") {
      if (typeof cargo === "string") {
        if (!cargo.trim()) {
          return NextResponse.json(
            { code: "INVALID_INPUT", error: "Cargo é obrigatório." },
            { status: 400 }
          );
        }
        cargoUpdate = { cargo: cargo.trim() };
      }

      if (typeof role === "string" && INTERNAL_ROLES.includes(role)) {
        nextRole = role;
      }

      if (uenId !== undefined) {
        uenFieldsUpdate = await resolveUenData(uenId);
      }

      if (notificacoes !== undefined) {
        notificacoesUpdate = {
          notificacoes: sanitizeNotificacoes(
            notificacoes,
            existingFsData.notificacoes
          ),
        };
      }

      // Garante que usuário interno não mantenha vínculo de cliente
      if (isEditingUser && !resetPassword) {
        clienteFieldsUpdate = {
          tipoUsuario: "interno",
          clienteId: null,
          clienteNome: null,
          clienteCor: null,
          timeCliente: null,
        };
      }
    } else if (targetTipo === "cliente") {
      if (typeof cargo === "string") {
        cargoUpdate = { cargo: cargo.trim() };
      }

      if (clienteId !== undefined) {
        if (typeof clienteId !== "string" || !clienteId.trim()) {
          return NextResponse.json(
            {
              code: "INVALID_INPUT",
              title: "Cliente obrigatório",
              error: "Usuário de cliente precisa estar vinculado a um cliente.",
            },
            { status: 400 }
          );
        }
        const resolvedCliente = await resolveClienteData(clienteId);
        if (!resolvedCliente) {
          return NextResponse.json(
            {
              code: "NOT_FOUND",
              title: "Cliente não encontrado",
              error: "O cliente selecionado não foi encontrado no sistema.",
            },
            { status: 404 }
          );
        }
        clienteFieldsUpdate = {
          tipoUsuario: "cliente",
          ...resolvedCliente,
        };
      }

      if (timeCliente !== undefined) {
        clienteFieldsUpdate.timeCliente =
          typeof timeCliente === "string" && timeCliente.trim()
            ? timeCliente.trim()
            : null;
      }

      if (grupoAcessoId !== undefined) {
        const grupoCheck = await resolveGrupoAcessoCliente(grupoAcessoId);
        if (!grupoCheck.valid) {
          return NextResponse.json(
            {
              code: grupoCheck.status === 404 ? "NOT_FOUND" : "INVALID_INPUT",
              title: grupoCheck.title,
              error: grupoCheck.error,
            },
            { status: grupoCheck.status }
          );
        }
        clienteFieldsUpdate.grupoAcessoId = grupoCheck.grupo
          ? grupoCheck.grupo.id
          : null;
      }

      if (isEditingUser && !resetPassword) {
        uenFieldsUpdate = {
          uenId: null,
          uenNome: null,
          diretoriaId: null,
          diretoriaNome: null,
        };
        if (existingAuthUser.customClaims?.role !== "cliente") {
          nextRole = "cliente";
        }
      }
    }

    if (Object.keys(authUpdate).length > 0) {
      await adminAuth.updateUser(uid, authUpdate);
    }

    if (disabled === true || resetPassword === true) {
      await adminAuth.revokeRefreshTokens(uid);
    }

    if (resetPassword === true) {
      const autorSnap = await getUsuarioDocSnapshot(baseAuth.access.uid).catch(() => null);
      const autor = autorSnap?.data() || {};
      await registrarAcesso(EVENTO_TROCA_SENHA, {
        usuario: {
          uid,
          nome: existingFsData.nome || existingAuthUser.displayName,
          email: existingAuthUser.email,
          cargo: existingFsData.cargo,
          role: existingAuthUser.customClaims?.role,
        },
        ip,
        localizacao,
        detalhes: {
          redefinidaPor: dadosDoUsuario({
            uid: baseAuth.access.uid,
            nome: autor.nome,
            email: baseAuth.access.email,
            cargo: autor.cargo,
            role: baseAuth.access.role,
          }),
        },
      });
    }

    if (nextRole) {
      await adminAuth.setCustomUserClaims(uid, { role: nextRole });
    }

    const firestorePayload = {
      ...(typeof nome === "string" ? { nome: nome.trim() } : {}),
      ...(typeof email === "string" ? { email: email.trim().toLowerCase() } : {}),
      ...cargoUpdate,
      ...clienteFieldsUpdate,
      ...uenFieldsUpdate,
      ...notificacoesUpdate,
    };

    const targetCollection =
      targetTipo === "cliente"
        ? USUARIOS_CLIENTES_COLLECTION
        : USUARIOS_INTERNOS_COLLECTION;
    const targetDocRef = adminDb.collection(targetCollection).doc(uid);

    if (Object.keys(firestorePayload).length > 0) {
      const existingInOtherCollection =
        existingSnap?.exists &&
        existingSnap.ref.parent.id !== targetCollection;

      if (existingInOtherCollection) {
        const mergedPayload = {
          ...existingFsData,
          ...firestorePayload,
          criadoEm: existingFsData.criadoEm || Timestamp.now(),
        };
        await targetDocRef.set(mergedPayload, { merge: true });
        await existingSnap.ref.delete();
      } else if (!existingSnap?.exists) {
        firestorePayload.criadoEm = Timestamp.now();
        await targetDocRef.set(firestorePayload);
      } else {
        await targetDocRef.update(firestorePayload);
      }
    }

    if (targetTipo === "cliente" && grupoAcessoId !== undefined) {
      await syncUsuarioGrupoAcessoMembership({
        uid,
        previousGrupoId: existingFsData.grupoAcessoId || null,
        nextGrupoId: clienteFieldsUpdate.grupoAcessoId ?? null,
      });
    }

    if (
      disabled !== undefined ||
      nextRole ||
      grupoAcessoId !== undefined ||
      notificacoes !== undefined
    ) {
      invalidateAccessCache(uid);
    }

    return NextResponse.json({
      success: true,
      ...(resetPassword ? { defaultPassword } : {}),
    });
  } catch (error) {
    console.error("[GERENCIA_USUARIOS_PATCH]", error?.code || error?.message);

    if (error?.code === "auth/user-not-found") {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          title: "Usuário não encontrado",
          error: "O usuário informado não existe no sistema de autenticação.",
        },
        { status: 404 }
      );
    }

    if (error?.code === "auth/email-already-exists") {
      return NextResponse.json(
        {
          code: "EMAIL_ALREADY_EXISTS",
          title: "E-mail já cadastrado",
          error: "Já existe outro usuário utilizando este endereço de e-mail.",
        },
        { status: 409 }
      );
    }

    if (error?.code === "auth/invalid-email") {
      return NextResponse.json(
        {
          code: "INVALID_EMAIL",
          title: "E-mail inválido",
          error: "O endereço de e-mail informado não é válido.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar usuário",
        error: "Não foi possível salvar as alterações do usuário.",
      },
      { status: 500 }
    );
  }
}
