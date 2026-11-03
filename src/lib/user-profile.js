import "server-only";
import { adminDb } from "@/lib/firebase";

// Busca o perfil do usuário na coleção "usuarios" dentro do banco "interno" (doc id = uid).
// Campos esperados: nome, email, cargo, avatarUrl, criadoEm
export async function getUserProfile(uid) {
  if (!adminDb || !uid) return null;

  try {
    const snap = await adminDb.collection("usuarios").doc(uid).get();
    if (!snap.exists) return null;
    const { nome, email, cargo, avatarUrl, criadoEm, ...extra } = snap.data();
    return {
      nome: nome || "",
      email: email || "",
      cargo: cargo || "",
      avatarUrl: avatarUrl || "",
      criadoEm: criadoEm?.toDate ? criadoEm.toDate().toISOString() : null,
      extra,
    };
  } catch (error) {
    console.error(
      "[PERFIL] Erro ao buscar usuário no Firestore (db: interno):",
      error?.code || error?.message
    );
    return null;
  }
}
