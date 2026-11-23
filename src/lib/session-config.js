// Constantes de sessão seguras para Edge (usadas pelo middleware) e Node.
const isProd = process.env.NODE_ENV === "production";

// Prefixo __Host- exige HTTPS (Secure), Path=/ e ausência de Domain.
// Como acessos por IP/HTTP (ex: http://136.81.243.209/) rejeitam cookies __Host- e Secure no navegador,
// usamos um nome universal e definimos `secure` dinamicamente de acordo com o protocolo da requisição.
export const SESSION_COOKIE_NAME = "aesir_session";
export const LEGACY_SESSION_COOKIE_NAME = "__Host-aesir_session";

// Duração da sessão: 12 horas
export const SESSION_DURATION_SECONDS = 60 * 60 * 12;

export const sessionCookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: "lax",
  path: "/",
};

export function isHttpsRequest(request) {
  if (process.env.FORCE_INSECURE_COOKIE === "true") return false;
  const forwardedProto = request?.headers
    ?.get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    ?.toLowerCase();
  if (forwardedProto) return forwardedProto === "https";

  const origin = request?.headers?.get("origin")?.toLowerCase();
  if (origin) return origin.startsWith("https://");

  const nextProto = request?.nextUrl?.protocol?.toLowerCase();
  if (nextProto) return nextProto === "https:";

  return isProd;
}

export function getSessionCookieOptions(request) {
  return {
    ...sessionCookieOptions,
    secure: isHttpsRequest(request),
  };
}

export function readSessionCookieFromStore(cookieStore) {
  if (!cookieStore || typeof cookieStore.get !== "function") return undefined;
  return (
    cookieStore.get(SESSION_COOKIE_NAME)?.value ||
    cookieStore.get(LEGACY_SESSION_COOKIE_NAME)?.value
  );
}


