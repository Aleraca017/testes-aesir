import { adminDb } from "@/lib/firebase";

export const USUARIOS_INTERNOS_COLLECTION = "usuarios";
export const USUARIOS_CLIENTES_COLLECTION = "usuarios_clientes";

export function getUsuarioCollectionByRole(role) {
  return role === "cliente"
    ? USUARIOS_CLIENTES_COLLECTION
    : USUARIOS_INTERNOS_COLLECTION;
}

/**
 * Busca o snapshot do usuário no Firestore respeitando a separação de coleções:
 * - 'usuarios' para usuários internos (adm / operador)
 * - 'usuarios_clientes' para usuários de clientes (role === 'cliente')
 *
 * Consulta primeiro a coleção primária inferida por `role`, fazendo fallback
 * apenas se o documento ainda não tiver sido migrado.
 */
export async function getUsuarioDocSnapshot(uid, { role } = {}) {
  if (!adminDb || !uid) return null;

  const primary = getUsuarioCollectionByRole(role);
  const secondary =
    primary === USUARIOS_CLIENTES_COLLECTION
      ? USUARIOS_INTERNOS_COLLECTION
      : USUARIOS_CLIENTES_COLLECTION;

  const primarySnap = await adminDb.collection(primary).doc(uid).get();
  if (primarySnap.exists) return primarySnap;

  const secondarySnap = await adminDb.collection(secondary).doc(uid).get();
  return secondarySnap.exists ? secondarySnap : primarySnap;
}

export function resolveTipoUsuario(authUser, fsData = {}) {
  const claimRole = authUser?.customClaims?.role;
  if (fsData?.tipoUsuario === "prestador" || claimRole === "prestador") {
    return "prestador";
  }
  if (
    Boolean(fsData?.clienteId) ||
    claimRole === "cliente" ||
    fsData?.tipoUsuario === "cliente"
  ) {
    return "cliente";
  }
  return "interno";
}
