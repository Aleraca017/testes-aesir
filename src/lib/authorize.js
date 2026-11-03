import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/session-config";
import { canAccessRoute, hasPermission, resolveAccess } from "@/lib/access";

// Acesso efetivo do usuário logado (ou null). Use em layouts/páginas de servidor.
export async function getCurrentAccess() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) return null;

  const result = await resolveAccess(sessionCookie);
  return result.status === "ok" ? result.access : null;
}

const deny = (status, code, error) =>
  NextResponse.json({ code, error }, { status });


export async function authorize({ rota, acao, strict = false } = {}) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return { ok: false, response: deny(401, "UNAUTHORIZED", "Sessão inválida ou expirada.") };
  }

  const result = await resolveAccess(sessionCookie);
  if (result.status === "invalid") {
    return { ok: false, response: deny(401, "UNAUTHORIZED", "Sessão inválida ou expirada.") };
  }
  if (result.status === "error") {
    return { ok: false, response: deny(503, "SERVER_ERROR", "Não foi possível validar suas permissões.") };
  }

  const { access } = result;

  if (rota && !canAccessRoute(access, rota)) {
    return { ok: false, response: deny(403, "FORBIDDEN", "Você não tem acesso a este módulo.") };
  }
  if (acao && !hasPermission(access, acao, { strict })) {
    return {
      ok: false,
      response: deny(403, "FORBIDDEN", "Você não tem permissão para executar esta ação."),
    };
  }

  return { ok: true, access };
}

