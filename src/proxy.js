import { NextResponse } from "next/server";
import {
  LEGACY_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  isHttpsRequest,
  readSessionCookieFromStore,
} from "@/lib/session-config";
import {
  canAccessRoute,
  getRequiredRoutePermission,
  resolveAccess,
} from "@/lib/access";
import { extractBearerToken, verifyApiAuthToken } from "@/lib/api-token";


function buildPublicUrl(path, request) {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();

  if (host) {
    const proto = forwardedProto || request.nextUrl.protocol.replace(":", "") || "https";
    return new URL(path, `${proto}://${host}`);
  }
  return new URL(path, request.url);
}

function withSecurityHeaders(response, request) {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (!request || isHttpsRequest(request)) {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function denyApi(status, code, error, request) {
  return withSecurityHeaders(NextResponse.json({ code, error }, { status }), request);
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isPublic =
    pathname === "/" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/public/telecom/relatorios/preencher" ||
    pathname === "/api/public/telecom/relatorios/preencher" ||
    pathname === "/api/webhooks/forum";

  if (!isPublic) {
    const sessionCookie = readSessionCookieFromStore(request.cookies);

    if (!sessionCookie) {
      if (isApi) {
        return denyApi(401, "UNAUTHORIZED", "Sessão ausente ou expirada.", request);
      }
      console.info(
        "[AUDIT]",
        JSON.stringify({
          event: "proxy_sem_cookie",
          pathname,
          expectedCookie: SESSION_COOKIE_NAME,
          receivedCookies: request.cookies.getAll().map((c) => c.name),
        })
      );
      return withSecurityHeaders(NextResponse.redirect(buildPublicUrl("/", request)), request);
    }

    let apiTokenUid = null;
    if (isApi) {
      const token = extractBearerToken(request);
      const tokenCheck = verifyApiAuthToken(token, sessionCookie);
      if (!tokenCheck.ok) {
        console.info(
          "[AUDIT]",
          JSON.stringify({ event: "proxy_token_api_invalido", pathname, reason: tokenCheck.reason })
        );
        return denyApi(
          401,
          "UNAUTHORIZED",
          "Token de autenticação ausente ou inválido.",
          request
        );
      }
      apiTokenUid = tokenCheck.uid;
    }

    const requiredRoute = getRequiredRoutePermission(pathname);

    // Valida sessão e tipo de conta em todas as rotas protegidas (incluindo /home),
    // impedindo que contas de cliente entrem na plataforma interna mesmo com cookie antigo.
    const result = await resolveAccess(sessionCookie);

    if (result.status === "invalid") {
      if (isApi) {
        return denyApi(401, "UNAUTHORIZED", "Sessão inválida ou expirada.", request);
      }
      console.info(
        "[AUDIT]",
        JSON.stringify({ event: "proxy_sessao_invalida", pathname })
      );
      const response = NextResponse.redirect(buildPublicUrl("/", request));
      const cookieOpts = getSessionCookieOptions(request);
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        ...cookieOpts,
        maxAge: 0,
      });
      if (request.cookies.get(LEGACY_SESSION_COOKIE_NAME)) {
        response.cookies.set(LEGACY_SESSION_COOKIE_NAME, "", {
          ...cookieOpts,
          secure: true,
          maxAge: 0,
        });
      }
      return withSecurityHeaders(response, request);
    }

    if (result.status === "error") {
      if (isApi) {
        return denyApi(503, "SERVER_ERROR", "Não foi possível validar suas permissões.", request);
      }
      if (pathname !== "/home") {
        return withSecurityHeaders(
          NextResponse.redirect(buildPublicUrl("/home?acesso=indisponivel", request)),
          request
        );
      }
    }

    if (isApi && apiTokenUid && result.access && result.access.uid !== apiTokenUid) {
      return denyApi(
        401,
        "UNAUTHORIZED",
        "Token de autenticação incompatível com a sessão.",
        request
      );
    }

    if (requiredRoute && result.access && !canAccessRoute(result.access, requiredRoute)) {
      if (isApi) {
        return denyApi(403, "FORBIDDEN", "Você não tem acesso a este módulo.", request);
      }
      return withSecurityHeaders(
        NextResponse.redirect(buildPublicUrl("/home?acesso=negado", request)),
        request
      );
    }
  }

  return withSecurityHeaders(NextResponse.next(), request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logos|background|team|relatorios|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
  ],
};

