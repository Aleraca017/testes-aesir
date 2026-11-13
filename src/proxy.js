import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/session-config";
import {
  canAccessRoute,
  getRequiredRoutePermission,
  resolveAccess,
} from "@/lib/access";
import { extractBearerToken, verifyApiAuthToken } from "@/lib/api-token";


function withSecurityHeaders(response) {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function denyApi(status, code, error) {
  return withSecurityHeaders(NextResponse.json({ code, error }, { status }));
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isPublic = pathname === "/" || pathname.startsWith("/api/auth/");

  if (!isPublic) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;

    if (!sessionCookie) {
      if (isApi) {
        return denyApi(401, "UNAUTHORIZED", "Sessão ausente ou expirada.");
      }
      return withSecurityHeaders(NextResponse.redirect(new URL("/", request.url)));
    }

    let apiTokenUid = null;
    if (isApi) {
      const token = extractBearerToken(request);
      const tokenCheck = verifyApiAuthToken(token, sessionCookie);
      if (!tokenCheck.ok) {
        return denyApi(
          401,
          "UNAUTHORIZED",
          "Token de autenticação ausente ou inválido."
        );
      }
      apiTokenUid = tokenCheck.uid;
    }

    const requiredRoute = getRequiredRoutePermission(pathname);

    if (requiredRoute) {
      const result = await resolveAccess(sessionCookie);

      if (result.status === "invalid") {
        if (isApi) {
          return denyApi(401, "UNAUTHORIZED", "Sessão inválida ou expirada.");
        }
        const response = NextResponse.redirect(new URL("/", request.url));
        response.cookies.delete(SESSION_COOKIE_NAME);
        return withSecurityHeaders(response);
      }

      if (result.status === "error") {
        if (isApi) {
          return denyApi(503, "SERVER_ERROR", "Não foi possível validar suas permissões.");
        }
        return withSecurityHeaders(
          NextResponse.redirect(new URL("/home?acesso=indisponivel", request.url))
        );
      }

      if (isApi && apiTokenUid && result.access.uid !== apiTokenUid) {
        return denyApi(
          401,
          "UNAUTHORIZED",
          "Token de autenticação incompatível com a sessão."
        );
      }

      if (!canAccessRoute(result.access, requiredRoute)) {
        if (isApi) {
          return denyApi(403, "FORBIDDEN", "Você não tem acesso a este módulo.");
        }
        return withSecurityHeaders(
          NextResponse.redirect(new URL("/home?acesso=negado", request.url))
        );
      }
    }
  }

  return withSecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logos|background|team|relatorios|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
  ],
};

