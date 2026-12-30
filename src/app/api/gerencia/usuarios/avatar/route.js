import { NextResponse } from "next/server";
import { adminAuth, adminDb, adminStorage } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { canAccessRoute } from "@/lib/access";
import {
  removeUserAvatar,
  resolveStorageBucket,
  saveUserAvatar,
  validateAvatarUploadFile,
} from "@/lib/avatar-server";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  getUsuarioDocSnapshot,
  resolveTipoUsuario,
} from "@/lib/usuarios-collections";

function normalizeUid(rawUid) {
  if (typeof rawUid !== "string") return "";
  const trimmed = rawUid.trim();
  if (!trimmed || trimmed.includes("/") || trimmed.includes("..")) return "";
  return trimmed;
}

async function resolveInternalTargetUser(uid) {
  let authUser;
  try {
    authUser = await adminAuth.getUser(uid);
  } catch (error) {
    if (error?.code === "auth/user-not-found") {
      return {
        ok: false,
        response: NextResponse.json(
          { code: "NOT_FOUND", error: "Usuário não encontrado." },
          { status: 404 }
        ),
      };
    }
    throw error;
  }

  const snap = await getUsuarioDocSnapshot(uid, {
    role: authUser.customClaims?.role,
  });
  const fsData = snap?.exists ? snap.data() || {} : {};
  if (resolveTipoUsuario(authUser, fsData) !== "interno") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          code: "FORBIDDEN",
          error: "Configuração de foto disponível apenas para usuários internos.",
        },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    role: authUser.customClaims?.role || "operador",
  };
}

// POST /api/gerencia/usuarios/avatar -> Atualiza a foto do avatar de um usuário interno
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
      rota: "gerencia-usuarios-internos",
      acao: "editar_usuario",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!canAccessRoute(auth.access, "gerencia-usuarios-internos")) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Você não tem acesso a este módulo." },
        { status: 403 }
      );
    }

    if (!adminStorage || !adminDb || !adminAuth) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço de Storage indisponível no momento." },
        { status: 503 }
      );
    }

    const bucket = resolveStorageBucket();
    if (!bucket) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Bucket de Storage não configurado no servidor." },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const uid = normalizeUid(formData.get("uid"));
    if (!uid) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "UID do usuário é obrigatório." },
        { status: 400 }
      );
    }

    const file = formData.get("avatar") || formData.get("file");
    const validation = await validateAvatarUploadFile(file);
    if (!validation.ok) {
      return NextResponse.json(
        { code: validation.code, error: validation.error },
        { status: validation.status }
      );
    }

    const target = await resolveInternalTargetUser(uid);
    if (!target.ok) return target.response;

    const { avatarUrl, storagePath } = await saveUserAvatar({
      uid,
      role: target.role,
      buffer: validation.buffer,
      detected: validation.detected,
      updatedByUid: auth.access.uid,
      bucket,
    });

    await auditLog("usuario_avatar_atualizado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      alvoUid: uid,
      storagePath,
    });

    const response = NextResponse.json({
      success: true,
      uid,
      avatarUrl,
      storagePath,
      isSelf: uid === auth.access.uid,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[GERENCIA_USUARIOS_AVATAR_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar a foto do usuário no Storage.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/usuarios/avatar -> Remove a foto do avatar de um usuário interno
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
      rota: "gerencia-usuarios-internos",
      acao: "editar_usuario",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!canAccessRoute(auth.access, "gerencia-usuarios-internos")) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Você não tem acesso a este módulo." },
        { status: 403 }
      );
    }

    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço indisponível no momento." },
        { status: 503 }
      );
    }

    let uid = "";
    try {
      const body = await request.json();
      uid = normalizeUid(body?.uid);
    } catch {
      const { searchParams } = new URL(request.url);
      uid = normalizeUid(searchParams.get("uid"));
    }

    if (!uid) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "UID do usuário é obrigatório." },
        { status: 400 }
      );
    }

    const target = await resolveInternalTargetUser(uid);
    if (!target.ok) return target.response;

    const bucket = resolveStorageBucket();
    await removeUserAvatar({
      uid,
      role: target.role,
      bucket,
    });

    await auditLog("usuario_avatar_removido", {
      ip,
      removidoPorUid: auth.access.uid,
      alvoUid: uid,
    });

    const response = NextResponse.json({
      success: true,
      uid,
      avatarUrl: "",
      isSelf: uid === auth.access.uid,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[GERENCIA_USUARIOS_AVATAR_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível remover a foto do usuário.",
      },
      { status: 500 }
    );
  }
}
