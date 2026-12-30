import "server-only";
import { adminAuth, adminDb } from "@/lib/firebase";
import { getUserProfile } from "@/lib/user-profile";

function normalizeTimestampIso(value) {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value?.toDate === "function") {
    return value.toDate().toISOString();
  }
  return null;
}

/**
 * Monta o resumo seguro da conta autenticada a partir da sessão ativa,
 * Firebase Auth e documento do usuário no Firestore.
 */
export async function getAuthenticatedAccountSummary(session) {
  if (!session?.uid) return null;

  let authUser = null;
  if (adminAuth) {
    try {
      authUser = await adminAuth.getUser(session.uid);
    } catch (error) {
      console.error(
        "[CONTA] Erro ao consultar usuário no Firebase Auth:",
        error?.code || error?.message
      );
    }
  }

  const profile = await getUserProfile(session.uid, { role: session.role });
  const extra = profile?.extra || session.profile || {};

  let grupoAcessoNome = null;
  const grupoAcessoId =
    typeof extra.grupoAcessoId === "string" && extra.grupoAcessoId.trim()
      ? extra.grupoAcessoId.trim()
      : null;

  if (grupoAcessoId && adminDb) {
    try {
      const groupSnap = await adminDb
        .collection("grupos_acesso")
        .doc(grupoAcessoId)
        .get();
      if (groupSnap.exists) {
        grupoAcessoNome = groupSnap.data()?.nome || null;
      }
    } catch (error) {
      console.error(
        "[CONTA] Erro ao buscar grupo de acesso:",
        error?.code || error?.message
      );
    }
  }

  const role =
    authUser?.customClaims?.role || session.role || "operador";

  return {
    uid: session.uid,
    nome:
      profile?.nome ||
      authUser?.displayName ||
      session.name ||
      "Colaborador",
    email: profile?.email || authUser?.email || session.email || "",
    cargo: profile?.cargo || session.cargo || "Colaborador",
    role,
    avatarUrl: profile?.avatarUrl || authUser?.photoURL || session.avatarUrl || "",
    uenNome:
      typeof extra.uenNome === "string" && extra.uenNome.trim()
        ? extra.uenNome.trim()
        : null,
    diretoriaNome:
      typeof extra.diretoriaNome === "string" && extra.diretoriaNome.trim()
        ? extra.diretoriaNome.trim()
        : null,
    grupoAcessoNome,
    criadoEm:
      profile?.criadoEm ||
      normalizeTimestampIso(authUser?.metadata?.creationTime) ||
      null,
    ultimoLogin:
      normalizeTimestampIso(authUser?.metadata?.lastSignInTime) || null,
    senhaAtualizadaEm: normalizeTimestampIso(extra.senhaAtualizadaEm) || null,
  };
}
