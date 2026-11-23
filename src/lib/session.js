import "server-only";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase";
import { readSessionCookieFromStore } from "@/lib/session-config";
import { getUserProfile } from "@/lib/user-profile";

// Valida o session cookie no servidor (assinatura, expiração e revogação).
// Retorna null se não houver sessão válida.
export async function getSession() {
  // Ler cookies() ANTES de qualquer retorno antecipado: marca a renderização como dinâmica.
  // Sem isso, no build (sem env do Firebase) o resultado "sem sessão" é pré-renderizado e cacheado.
  const cookieStore = await cookies();

  if (!adminAuth) {
    console.info("[AUDIT]", JSON.stringify({ event: "session_sem_admin_auth" }));
    return null;
  }

  const sessionCookie = readSessionCookieFromStore(cookieStore);
  if (!sessionCookie) return null;

  let decoded;
  try {
    decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch (error) {
    console.info(
      "[AUDIT]",
      JSON.stringify({
        event: "session_cookie_invalido",
        code: error?.code || "desconhecido",
        message: error?.message || "erro desconhecido",
      })
    );
    return null;
  }

  // Custom claim 'role' (adm | operador | cliente) vem do Auth;
  // nome, cargo, avatarUrl e demais dados vêm do Firestore (db 'interno', coleção 'usuarios')
  const profile = await getUserProfile(decoded.uid);

  return {
    uid: decoded.uid,
    email: profile?.email || decoded.email,
    role: decoded.role || "operador",
    cargo: profile?.cargo || decoded.role || "Colaborador",
    name: profile?.nome || decoded.name || decoded.email?.split("@")[0] || "Usuário",
    avatarUrl: profile?.avatarUrl || "",
    profile: profile?.extra || {},
  };
}
