import "server-only";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase";
import { readSessionCookieFromStore } from "@/lib/session-config";
import { getUserProfile } from "@/lib/user-profile";
import { USUARIOS_CLIENTES_COLLECTION } from "@/lib/usuarios-collections";

function isClientSession(role, profile) {
  if (role === "adm") return false;
  if (role === "cliente") return true;
  if (profile?.collection === USUARIOS_CLIENTES_COLLECTION) return true;
  if (profile?.extra?.tipoUsuario === "cliente") return true;
  if (
    typeof profile?.extra?.clienteId === "string" &&
    profile.extra.clienteId.trim() !== ""
  ) {
    return true;
  }
  return false;
}

// Valida o session cookie no servidor (assinatura, expiração e revogação).
// Retorna null se não houver sessão válida ou se a conta for de cliente (restrita ao portal externo).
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

  // Bloqueia contas de cliente na plataforma interna
  if (decoded.role === "cliente") {
    console.info(
      "[AUDIT]",
      JSON.stringify({ event: "session_cliente_bloqueada_interno", uid: decoded.uid })
    );
    return null;
  }

  const profile = await getUserProfile(decoded.uid, { role: decoded.role });

  if (isClientSession(decoded.role, profile)) {
    console.info(
      "[AUDIT]",
      JSON.stringify({ event: "session_cliente_bloqueada_interno", uid: decoded.uid })
    );
    return null;
  }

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
