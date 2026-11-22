import { NextResponse } from "next/server";
import { adminAuth, adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { invalidateAccessCache } from "@/lib/access";
import { auditLog, getClientIp, isSameOrigin, maskEmail } from "@/lib/security";

const ALLOWED_ROLES = ["adm", "operador", "cliente"];

function getDefaultPassword() {
  return `Odeen@${new Date().getFullYear()}`;
}

// GET /api/gerencia/usuarios -> Lista usuários do Auth mesclados com o Firestore (db 'interno')
// Se ?scope=auxiliares, busca apenas clientes, uens e diretorias sob demanda (ao abrir a Sheet de criação/edição)
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-usuarios", request });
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

    // Busca sob demanda exclusiva de Clientes (ao clicar no select de Cliente Vinculado)
    if (scope === "clientes") {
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

    // Busca sob demanda exclusiva de UENs e Diretorias (ao clicar no select de UEN)
    if (scope === "uens") {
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

    // Listagem padrão da página: consulta apenas Auth e a coleção 'usuarios' (evita leituras desnecessárias de clientes, uens e diretorias)
    const [listUsersResult, firestoreSnap] = await Promise.all([
      adminAuth.listUsers(200),
      adminDb.collection("usuarios").get(),
    ]);

    const firestoreMap = new Map();
    firestoreSnap.forEach((doc) => {
      firestoreMap.set(doc.id, doc.data());
    });

    const usuarios = listUsersResult.users.map((authUser) => {
      const fsData = firestoreMap.get(authUser.uid) || {};
      const criadoEmDate = fsData.criadoEm?.toDate
        ? fsData.criadoEm.toDate().toISOString()
        : authUser.metadata?.creationTime || null;

      const clienteId = fsData.clienteId || null;
      const uenId = fsData.uenId || null;
      const diretoriaId = fsData.diretoriaId || null;

      return {
        uid: authUser.uid,
        nome: fsData.nome || authUser.displayName || "",
        email: fsData.email || authUser.email || "",
        cargo: fsData.cargo || "",
        role: authUser.customClaims?.role || "operador",
        clienteId,
        clienteNome: fsData.clienteNome || null,
        clienteCor: fsData.clienteCor || null,
        timeCliente:
          clienteId &&
          typeof fsData.timeCliente === "string" &&
          fsData.timeCliente.trim()
            ? fsData.timeCliente.trim()
            : null,
        uenId,
        uenNome: fsData.uenNome || null,
        diretoriaId,
        diretoriaNome: fsData.diretoriaNome || null,
        avatarUrl: fsData.avatarUrl || authUser.photoURL || "",
        disabled: Boolean(authUser.disabled),
        criadoEm: criadoEmDate,
        sincronizadoFirestore: firestoreMap.has(authUser.uid),
      };
    });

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

// POST /api/gerencia/usuarios -> Cria novo usuário no Firebase Auth (senha padrão 'Odeen@' + anoAtual + claim role) e Firestore (db 'interno')
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    // Exige estritamente a permissão 'criar_usuario = true' (inclusive para administradores)
    const auth = await authorize({
      rota: "gerencia-usuarios",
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

    const body = await request.json();
    const { nome, email, cargo, role, clienteId, timeCliente, uenId } = body ?? {};

    if (
      typeof nome !== "string" ||
      !nome.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof cargo !== "string" ||
      !cargo.trim()
    ) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Dados incompletos",
          error: "Preencha nome, e-mail e cargo para cadastrar o usuário.",
        },
        { status: 400 }
      );
    }

    const defaultPassword = getDefaultPassword();
    const normalizedRole = ALLOWED_ROLES.includes(role) ? role : "operador";
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedNome = nome.trim();
    const normalizedCargo = cargo.trim();
    const normalizedClienteId =
      typeof clienteId === "string" && clienteId.trim()
        ? clienteId.trim()
        : null;
    const normalizedTimeCliente =
      normalizedClienteId &&
      typeof timeCliente === "string" &&
      timeCliente.trim()
        ? timeCliente.trim()
        : null;

    let resolvedClienteId = null;
    let resolvedClienteNome = null;
    let resolvedClienteCor = null;

    if (normalizedClienteId) {
      const cliSnap = await adminDb
        .collection("clientes")
        .doc(normalizedClienteId)
        .get();
      if (cliSnap.exists) {
        const cliData = cliSnap.data() || {};
        resolvedClienteId = cliSnap.id;
        resolvedClienteNome = cliData.nome || null;
        resolvedClienteCor = cliData.corSistema || "#3b82f6";
      }
    }

    let resolvedUenId = null;
    let resolvedUenNome = null;
    let resolvedDiretoriaId = null;
    let resolvedDiretoriaNome = null;

    if (typeof uenId === "string" && uenId.trim()) {
      const uenSnap = await adminDb.collection("uens").doc(uenId.trim()).get();
      if (uenSnap.exists) {
        const uenData = uenSnap.data() || {};
        resolvedUenId = uenSnap.id;
        resolvedUenNome = uenData.nome || null;

        const rawDirId = uenData.diretoriaId || uenData.diretoriaID || "";
        if (rawDirId) {
          resolvedDiretoriaId = rawDirId;
          const dirSnap = await adminDb
            .collection("diretorias")
            .doc(rawDirId)
            .get();
          if (dirSnap.exists) {
            resolvedDiretoriaNome = dirSnap.data()?.nome || null;
          }
        }
      }
    }

    // 1. Cria o usuário no Firebase Authentication com a senha padrão 'Odeen@' + anoAtual
    const userRecord = await adminAuth.createUser({
      email: normalizedEmail,
      password: defaultPassword,
      displayName: normalizedNome,
    });

    // 2. Configura exclusivamente a custom claim 'role' (adm | operador | cliente)
    await adminAuth.setCustomUserClaims(userRecord.uid, {
      role: normalizedRole,
    });

    // 3. Registra no Firestore dentro do db 'interno', coleção 'usuarios', doc = uid
    const criadoEmTimestamp = Timestamp.now();
    const firestoreDoc = {
      nome: normalizedNome,
      email: normalizedEmail,
      cargo: normalizedCargo,
      clienteId: resolvedClienteId,
      clienteNome: resolvedClienteNome,
      clienteCor: resolvedClienteCor,
      timeCliente: resolvedClienteId ? normalizedTimeCliente : null,
      uenId: resolvedUenId,
      uenNome: resolvedUenNome,
      diretoriaId: resolvedDiretoriaId,
      diretoriaNome: resolvedDiretoriaNome,
      criadoEm: criadoEmTimestamp,
    };

    await adminDb.collection("usuarios").doc(userRecord.uid).set(firestoreDoc);

    await auditLog("usuario_criado", {
      ip,
      criadoPorUid: auth.access.uid,
      novoUid: userRecord.uid,
      email: maskEmail(normalizedEmail),
      role: normalizedRole,
      cargo: normalizedCargo,
      clienteId: resolvedClienteId,
      clienteNome: resolvedClienteNome,
      timeCliente: resolvedClienteId ? normalizedTimeCliente : null,
      uenId: resolvedUenId,
      uenNome: resolvedUenNome,
      diretoriaId: resolvedDiretoriaId,
      diretoriaNome: resolvedDiretoriaNome,
    });

    return NextResponse.json(
      {
        success: true,
        defaultPassword,
        usuario: {
          uid: userRecord.uid,
          nome: normalizedNome,
          email: normalizedEmail,
          cargo: normalizedCargo,
          role: normalizedRole,
          clienteId: resolvedClienteId,
          clienteNome: resolvedClienteNome,
          clienteCor: resolvedClienteCor,
          timeCliente: resolvedClienteId ? normalizedTimeCliente : null,
          uenId: resolvedUenId,
          uenNome: resolvedUenNome,
          diretoriaId: resolvedDiretoriaId,
          diretoriaNome: resolvedDiretoriaNome,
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

// PATCH /api/gerencia/usuarios -> Edita usuário, bloqueia/desbloqueia no Auth ou reseta senha para 'Odeen@' + anoAtual
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const baseAuth = await authorize({ rota: "gerencia-usuarios", request });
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
      nome,
      email,
      cargo,
      role,
      clienteId,
      timeCliente,
      uenId,
      disabled,
      resetPassword,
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
      uenId !== undefined ||
      resetPassword === true;

    if (!isTogglingBlock && !isEditingUser) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Nenhuma alteração informada." },
        { status: 400 }
      );
    }

    // Exige estritamente a permissão 'bloquear_usuarios = true' se for bloquear/desbloquear
    if (isTogglingBlock) {
      const blockAuth = await authorize({
        rota: "gerencia-usuarios",
        acao: "bloquear_usuarios",
        strict: true,
        request,
      });
      if (!blockAuth.ok) return blockAuth.response;
    }

    // Exige estritamente a permissão 'editar_usuario = true' se for editar dados ou redefinir senha
    if (isEditingUser) {
      const editAuth = await authorize({
        rota: "gerencia-usuarios",
        acao: "editar_usuario",
        strict: true,
        request,
      });
      if (!editAuth.ok) return editAuth.response;
    }

    const defaultPassword = getDefaultPassword();
    const authUpdate = {};

    if (typeof email === "string" && email.trim()) {
      authUpdate.email = email.trim().toLowerCase();
    }
    if (typeof nome === "string" && nome.trim()) {
      authUpdate.displayName = nome.trim();
    }
    if (resetPassword === true) {
      authUpdate.password = defaultPassword;
    }
    if (typeof disabled === "boolean") {
      authUpdate.disabled = disabled;
    }

    if (Object.keys(authUpdate).length > 0) {
      await adminAuth.updateUser(uid, authUpdate);
    }

    // Se o usuário foi bloqueado ou teve a senha resetada, revoga tokens ativos por segurança
    if (disabled === true || resetPassword === true) {
      await adminAuth.revokeRefreshTokens(uid);
    }

    // Atualiza a custom claim 'role'
    if (role && ALLOWED_ROLES.includes(role)) {
      await adminAuth.setCustomUserClaims(uid, { role });
    }

    let clienteFieldsUpdate = {};
    if (clienteId !== undefined) {
      if (typeof clienteId === "string" && clienteId.trim()) {
        const cliSnap = await adminDb
          .collection("clientes")
          .doc(clienteId.trim())
          .get();
        if (cliSnap.exists) {
          const cliData = cliSnap.data() || {};
          clienteFieldsUpdate = {
            clienteId: cliSnap.id,
            clienteNome: cliData.nome || null,
            clienteCor: cliData.corSistema || "#3b82f6",
          };
        } else {
          clienteFieldsUpdate = {
            clienteId: null,
            clienteNome: null,
            clienteCor: null,
            timeCliente: null,
          };
        }
      } else {
        clienteFieldsUpdate = {
          clienteId: null,
          clienteNome: null,
          clienteCor: null,
          timeCliente: null,
        };
      }
    }

    let uenFieldsUpdate = {};
    if (uenId !== undefined) {
      if (typeof uenId === "string" && uenId.trim()) {
        const uenSnap = await adminDb
          .collection("uens")
          .doc(uenId.trim())
          .get();
        if (uenSnap.exists) {
          const uenData = uenSnap.data() || {};
          const resolvedUenId = uenSnap.id;
          const resolvedUenNome = uenData.nome || null;
          let resolvedDiretoriaId = null;
          let resolvedDiretoriaNome = null;

          const rawDirId = uenData.diretoriaId || uenData.diretoriaID || "";
          if (rawDirId) {
            resolvedDiretoriaId = rawDirId;
            const dirSnap = await adminDb
              .collection("diretorias")
              .doc(rawDirId)
              .get();
            if (dirSnap.exists) {
              resolvedDiretoriaNome = dirSnap.data()?.nome || null;
            }
          }

          uenFieldsUpdate = {
            uenId: resolvedUenId,
            uenNome: resolvedUenNome,
            diretoriaId: resolvedDiretoriaId,
            diretoriaNome: resolvedDiretoriaNome,
          };
        } else {
          uenFieldsUpdate = {
            uenId: null,
            uenNome: null,
            diretoriaId: null,
            diretoriaNome: null,
          };
        }
      } else {
        uenFieldsUpdate = {
          uenId: null,
          uenNome: null,
          diretoriaId: null,
          diretoriaNome: null,
        };
      }
    }

    // Atualiza ou cria o documento correspondente no Firestore (db 'interno')
    const docRef = adminDb.collection("usuarios").doc(uid);
    const firestorePayload = {
      ...(typeof nome === "string" && nome.trim() ? { nome: nome.trim() } : {}),
      ...(typeof email === "string" && email.trim()
        ? { email: email.trim().toLowerCase() }
        : {}),
      ...(typeof cargo === "string" && cargo.trim()
        ? { cargo: cargo.trim() }
        : {}),
      ...clienteFieldsUpdate,
      ...(timeCliente !== undefined && clienteFieldsUpdate.clienteId !== null
        ? {
            timeCliente:
              typeof timeCliente === "string" && timeCliente.trim()
                ? timeCliente.trim()
                : null,
          }
        : {}),
      ...uenFieldsUpdate,
    };

    if (Object.keys(firestorePayload).length > 0) {
      const snap = await docRef.get();
      if (!snap.exists) {
        firestorePayload.criadoEm = Timestamp.now();
        await docRef.set(firestorePayload);
      } else {
        await docRef.update(firestorePayload);
      }
    }

    if (disabled !== undefined) {
      invalidateAccessCache(uid);
    }

    await auditLog("usuario_atualizado", {
      ip,
      atualizadoPorUid: baseAuth.access.uid,
      alvoUid: uid,
      resetPassword: Boolean(resetPassword),
      disabled: typeof disabled === "boolean" ? disabled : undefined,
      role: role || undefined,
      clienteId: clienteId !== undefined ? clienteId : undefined,
      timeCliente: timeCliente !== undefined ? timeCliente : undefined,
      ...(uenId !== undefined ? uenFieldsUpdate : {}),
    });

    return NextResponse.json({
      success: true,
      ...(resetPassword ? { defaultPassword } : {}),
    });
  } catch (error) {
    console.error("[GERENCIA_USUARIOS_PATCH]", error?.code || error?.message);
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
