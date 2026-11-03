// Constantes de sessão seguras para Edge (usadas pelo middleware) e Node.
const isProd = process.env.NODE_ENV === "production";

// Prefixo __Host- exige Secure, Path=/ e ausência de Domain (protege contra injeção de cookie por subdomínios)
export const SESSION_COOKIE_NAME = isProd ? "__Host-aesir_session" : "aesir_session";

// Duração da sessão: 12 horas
export const SESSION_DURATION_SECONDS = 60 * 60 * 12;

export const sessionCookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: "lax",
  path: "/",
};

