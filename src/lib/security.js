// Utilitários de segurança para rotas de API (servidor)

export function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "desconhecido";
}

function normalizeHost(rawHost, protocol = "https:") {
  if (!rawHost || typeof rawHost !== "string") return null;
  const first = rawHost.split(",")[0].trim().toLowerCase();
  if (!first) return null;
  try {
    return new URL(`${protocol}//${first}`).host;
  } catch {
    return null;
  }
}

// Proteção CSRF: aceita apenas requisições originadas do próprio domínio
// Considera x-forwarded-host e host para funcionar atrás de proxies reversos (ex: Cloud Run)
export function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const originUrl = new URL(origin);
    const originHost = originUrl.host.toLowerCase();
    const protocol = originUrl.protocol;

    const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    if (allowedOrigins.includes(originUrl.origin.toLowerCase())) {
      return true;
    }

    const forwardedHost = normalizeHost(request.headers.get("x-forwarded-host"), protocol);
    const headerHost = normalizeHost(request.headers.get("host"), protocol);
    const nextHost = request.nextUrl?.host?.toLowerCase() || null;

    const expectedHost = forwardedHost || headerHost || nextHost;
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

export function maskEmail(email) {
  if (typeof email !== "string" || !email.includes("@")) return "invalido";
  const [user, domain] = email.split("@");
  return `${user.slice(0, 2)}***@${domain}`;
}

// Rate limit em memória (por instância do servidor)
const attempts = new Map();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export function checkRateLimit(key) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) return { limited: false };
  if (entry.count >= MAX_ATTEMPTS) {
    return { limited: true, retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { limited: false };
}

export function registerFailure(key) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearFailures(key) {
  attempts.delete(key);
}

// Registro de auditoria: console + Firestore (best effort, nunca registra senha/token)
export async function auditLog(event, data = {}) {
  const entry = { event, at: new Date().toISOString(), ...data };
  console.info("[AUDIT]", JSON.stringify(entry));
  try {
    const { adminDb } = await import("@/lib/firebase");
    if (adminDb) await adminDb.collection("auditoria_auth").add(entry);
  } catch (error) {
    console.error("[AUDIT] Falha ao gravar no Firestore:", error?.message);
  }
}

