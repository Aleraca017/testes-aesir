import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminStorage } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { AVATAR_MAX_UPLOAD_BYTES } from "@/lib/conta";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

function resolveBucket() {
  if (!adminStorage) return null;
  const rawBucket = process.env.FIREBASE_STORAGE_BUCKET || "";
  const bucketName = rawBucket
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^gs:\/\//i, "")
    .replace(/\/+$/, "");
  const bucket = bucketName
    ? adminStorage.bucket(bucketName)
    : adminStorage.bucket();
  return bucket?.name ? bucket : null;
}

function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: "png", contentType: "image/png" };
  }

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", contentType: "image/jpeg" };
  }

  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", contentType: "image/webp" };
  }

  return null;
}

// POST /api/gerencia/meu-time/alter-ego-foto -> Envia foto recortada do Alter Ego para o Storage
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

    if (!adminStorage) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de armazenamento indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const bucket = resolveBucket();
    if (!bucket) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Bucket de armazenamento não configurado no servidor.",
        },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("foto") || formData.get("file");
    const rawTargetUid = formData.get("targetUid");
    const targetUid =
      typeof rawTargetUid === "string"
        ? rawTargetUid.trim().replace(/[^a-zA-Z0-9_-]/g, "")
        : "";

    if (!targetUid) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Colaborador inválido." },
        { status: 400 }
      );
    }

    if (!file || typeof file.arrayBuffer !== "function" || file.size <= 0) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione uma imagem válida." },
        { status: 400 }
      );
    }

    if (file.size > AVATAR_MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          code: "FILE_TOO_LARGE",
          error: "A imagem recortada excede o limite máximo de 5 MB.",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageFormat(buffer);
    if (!detected) {
      return NextResponse.json(
        {
          code: "INVALID_FILE_TYPE",
          error: "Formato de imagem inválido. Envie PNG, JPEG ou WebP.",
        },
        { status: 400 }
      );
    }

    const storagePath = `alter_ego/${targetUid}/card_${Date.now()}_${randomUUID().slice(0, 8)}.${detected.ext}`;
    const downloadToken = randomUUID();

    await bucket.file(storagePath).save(buffer, {
      resumable: false,
      contentType: detected.contentType,
      metadata: {
        contentType: detected.contentType,
        cacheControl: "public, max-age=31536000, immutable",
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
          targetUid,
          enviadoPorUid: auth.access.uid,
          updatedAt: new Date().toISOString(),
        },
      },
    });

    const encodedPath = encodeURIComponent(storagePath);
    const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;

    await auditLog("organograma_alter_ego_foto_enviada", {
      ip,
      enviadoPorUid: auth.access.uid,
      targetUid,
      storagePath,
    });

    return NextResponse.json({
      success: true,
      fotoUrl: url,
    });
  } catch (error) {
    console.error("[MEU_TIME_ALTER_EGO_FOTO_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível enviar a foto do Alter Ego.",
      },
      { status: 500 }
    );
  }
}
