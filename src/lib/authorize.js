import "server-only";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/session-config";
import { canAccessRoute, hasPermission, resolveAccess } from "@/lib/access";
import { extractBearerToken, verifyApiAuthToken } from "@/lib/api-token";
import { getSession } from "@/lib/session";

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

async function validateApiToken(sessionCookie, request) {
  const reqHeaders = request?.headers ?? (await headers());
  const token = extractBearerToken(reqHeaders);
  return verifyApiAuthToken(token, sessionCookie);
}

// Exige sessão válida + Bearer token no header Authorization para rotas de API sem regra de rota/ação.
export async function requireApiSession(request) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return {
      ok: false,
      response: deny(401, "UNAUTHORIZED", "Sessão inválida ou expirada."),
    };
  }

  const tokenCheck = await validateApiToken(sessionCookie, request);
  if (!tokenCheck.ok) {
    return {
      ok: false,
      response: deny(
        401,
        "UNAUTHORIZED",
        "Token de autenticação ausente ou inválido."
      ),
    };
  }

  const session = await getSession();
  if (!session || session.uid !== tokenCheck.uid) {
    return {
      ok: false,
      response: deny(401, "UNAUTHORIZED", "Sessão inválida ou expirada."),
    };
  }

  return { ok: true, session };
}

export async function authorize({ rota, acao, strict = false, request } = {}) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return { ok: false, response: deny(401, "UNAUTHORIZED", "Sessão inválida ou expirada.") };
  }

  const tokenCheck = await validateApiToken(sessionCookie, request);
  if (!tokenCheck.ok) {
    return {
      ok: false,
      response: deny(
        401,
        "UNAUTHORIZED",
        "Token de autenticação ausente ou inválido."
      ),
    };
  }

  const result = await resolveAccess(sessionCookie);
  if (result.status === "invalid") {
    return { ok: false, response: deny(401, "UNAUTHORIZED", "Sessão inválida ou expirada.") };
  }
  if (result.status === "error") {
    return { ok: false, response: deny(503, "SERVER_ERROR", "Não foi possível validar suas permissões.") };
  }

  const { access } = result;
  if (access.uid !== tokenCheck.uid) {
    return {
      ok: false,
      response: deny(
        401,
        "UNAUTHORIZED",
        "Token de autenticação incompatível com a sessão."
      ),
    };
  }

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

