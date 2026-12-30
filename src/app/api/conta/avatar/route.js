import { NextResponse } from "next/server";
import { adminAuth, adminDb, adminStorage } from "@/lib/firebase";
import { requireApiSession } from "@/lib/authorize";
import {
  removeUserAvatar,
  resolveStorageBucket,
  saveUserAvatar,
  validateAvatarUploadFile,
} from "@/lib/avatar-server";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

// POST /api/conta/avatar -> Faz upload da foto de avatar recortada para Storage (pasta avatares/)
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await requireApiSession(request);
    if (!auth.ok) return auth.response;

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
    const file = formData.get("avatar") || formData.get("file");
    const validation = await validateAvatarUploadFile(file);
    if (!validation.ok) {
      return NextResponse.json(
        { code: validation.code, error: validation.error },
        { status: validation.status }
      );
    }

    const uid = auth.session.uid;
    const { avatarUrl, storagePath } = await saveUserAvatar({
      uid,
      role: auth.session.role,
      buffer: validation.buffer,
      detected: validation.detected,
      updatedByUid: uid,
      bucket,
    });

    await auditLog("conta_avatar_atualizado", { ip, uid, storagePath });

    const response = NextResponse.json({
      success: true,
      avatarUrl,
      storagePath,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[CONTA_AVATAR_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar a foto do avatar no Storage.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/conta/avatar -> Remove o avatar atual do usuário e limpa arquivo antigo em avatares/
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await requireApiSession(request);
    if (!auth.ok) return auth.response;

    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Serviço indisponível no momento." },
        { status: 503 }
      );
    }

    const uid = auth.session.uid;
    const bucket = resolveStorageBucket();
    await removeUserAvatar({
      uid,
      role: auth.session.role,
      bucket,
    });

    await auditLog("conta_avatar_removido", { ip, uid });

    const response = NextResponse.json({
      success: true,
      avatarUrl: "",
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[CONTA_AVATAR_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível remover a foto do avatar.",
      },
      { status: 500 }
    );
  }
}
