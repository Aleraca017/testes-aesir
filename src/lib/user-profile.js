import "server-only";
import { adminDb } from "@/lib/firebase";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";

// Busca o perfil do usuário na coleção correspondente ('usuarios' para internos
// ou 'usuarios_clientes' para usuários de cliente) dentro do banco 'interno'.
// Campos esperados: nome, email, cargo, avatarUrl, criadoEm
export async function getUserProfile(uid, { role } = {}) {
  if (!adminDb || !uid) return null;

  try {
    const snap = await getUsuarioDocSnapshot(uid, { role });
    if (!snap || !snap.exists) return null;
    const { nome, email, cargo, avatarUrl, criadoEm, ...extra } = snap.data();
    return {
      nome: nome || "",
      email: email || "",
      cargo: cargo || "",
      avatarUrl: avatarUrl || "",
      collection: snap.ref?.parent?.id || null,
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
