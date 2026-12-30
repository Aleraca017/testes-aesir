import "server-only";
import { randomUUID } from "node:crypto";
import { adminAuth, adminDb, adminStorage, Timestamp } from "@/lib/firebase";
import { invalidateAccessCache } from "@/lib/access";
import { AVATAR_MAX_UPLOAD_BYTES } from "@/lib/conta";
import {
  USUARIOS_INTERNOS_COLLECTION,
  getUsuarioDocSnapshot,
} from "@/lib/usuarios-collections";

export function resolveStorageBucket() {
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

export function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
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

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", contentType: "image/jpeg" };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", contentType: "image/webp" };
  }

  return null;
}

export async function validateAvatarUploadFile(file) {
  if (!file || typeof file.arrayBuffer !== "function" || file.size <= 0) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      error: "Selecione uma imagem válida para o avatar.",
    };
  }

  if (file.size > AVATAR_MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 400,
      code: "FILE_TOO_LARGE",
      error: "A imagem recortada excede o limite máximo de 5 MB.",
    };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectImageFormat(buffer);
  if (!detected) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_FILE_TYPE",
      error: "Formato de imagem inválido. Envie PNG, JPEG ou WebP.",
    };
  }

  return { ok: true, buffer, detected };
}

export function extractOwnAvatarStoragePath(existingData = {}, uid, bucketName) {
  const prefix = `avatares/${uid}/`;

  if (
    typeof existingData.avatarStoragePath === "string" &&
    existingData.avatarStoragePath.startsWith(prefix)
  ) {
    return existingData.avatarStoragePath;
  }

  if (typeof existingData.avatarUrl === "string" && bucketName) {
    const marker = `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/`;
    if (existingData.avatarUrl.startsWith(marker)) {
      const rest = existingData.avatarUrl.slice(marker.length);
      const encodedPath = rest.split("?")[0];
      try {
        const decoded = decodeURIComponent(encodedPath);
        if (decoded.startsWith(prefix)) {
          return decoded;
        }
      } catch {
        return null;
      }
    }
  }

  return null;
}

export async function deleteStorageFileBestEffort(bucket, storagePath) {
  if (!bucket || !storagePath) return;
  try {
    await bucket.file(storagePath).delete({ ignoreNotFound: true });
  } catch (error) {
    console.warn(
      "[AVATAR_STORAGE] Falha ao remover avatar anterior do Storage:",
      error?.code || error?.message
    );
  }
}

export async function uploadAvatarBufferToStorage({
  bucket,
  uid,
  buffer,
  detected,
  updatedByUid,
}) {
  const storagePath = `avatares/${uid}/avatar_${Date.now()}_${randomUUID().slice(0, 8)}.${detected.ext}`;
  const downloadToken = randomUUID();

  await bucket.file(storagePath).save(buffer, {
    resumable: false,
    contentType: detected.contentType,
    metadata: {
      contentType: detected.contentType,
      cacheControl: "public, max-age=31536000, immutable",
      metadata: {
        firebaseStorageDownloadTokens: downloadToken,
        uid,
        ...(updatedByUid ? { updatedByUid } : {}),
        updatedAt: new Date().toISOString(),
      },
    },
  });

  const encodedPath = encodeURIComponent(storagePath);
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;
  return { url, storagePath };
}

export async function saveUserAvatar({
  uid,
  role,
  buffer,
  detected,
  updatedByUid,
  bucket,
}) {
  const { url, storagePath } = await uploadAvatarBufferToStorage({
    bucket,
    uid,
    buffer,
    detected,
    updatedByUid,
  });

  const existingSnap = await getUsuarioDocSnapshot(uid, { role });
  const existingData = existingSnap?.exists ? existingSnap.data() || {} : {};
  const previousStoragePath = extractOwnAvatarStoragePath(
    existingData,
    uid,
    bucket.name
  );

  const targetRef = existingSnap?.exists
    ? existingSnap.ref
    : adminDb.collection(USUARIOS_INTERNOS_COLLECTION).doc(uid);

  await targetRef.set(
    {
      avatarUrl: url,
      avatarStoragePath: storagePath,
      atualizadoEm: Timestamp.now(),
    },
    { merge: true }
  );

  await adminAuth.updateUser(uid, { photoURL: url });

  if (previousStoragePath && previousStoragePath !== storagePath) {
    await deleteStorageFileBestEffort(bucket, previousStoragePath);
  }

  invalidateAccessCache(uid);

  return { avatarUrl: url, storagePath };
}

export async function removeUserAvatar({ uid, role, bucket }) {
  const existingSnap = await getUsuarioDocSnapshot(uid, { role });
  const existingData = existingSnap?.exists ? existingSnap.data() || {} : {};
  const previousStoragePath = extractOwnAvatarStoragePath(
    existingData,
    uid,
    bucket?.name || ""
  );

  const targetRef = existingSnap?.exists
    ? existingSnap.ref
    : adminDb.collection(USUARIOS_INTERNOS_COLLECTION).doc(uid);

  await targetRef.set(
    {
      avatarUrl: "",
      avatarStoragePath: null,
      atualizadoEm: Timestamp.now(),
    },
    { merge: true }
  );

  await adminAuth.updateUser(uid, { photoURL: null });

  if (bucket && previousStoragePath) {
    await deleteStorageFileBestEffort(bucket, previousStoragePath);
  }

  invalidateAccessCache(uid);

  return { avatarUrl: "" };
}
