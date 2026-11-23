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
// Considera x-forwarded-host, host e referer para funcionar atrás de Load Balancers / Cloud Run
export function isSameOrigin(request) {
  const originHeader =
    request.headers.get("origin") || request.headers.get("referer");
  if (!originHeader || originHeader === "null") {
    // Em navegadores modernos, fetch same-origin envia Sec-Fetch-Site: same-origin
    const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
    return fetchSite === "same-origin";
  }

  try {
    const originUrl = new URL(originHeader);
    const originHost = originUrl.host.toLowerCase();
    const originHostname = originUrl.hostname.toLowerCase();
    const protocol = originUrl.protocol;

    const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((item) => item.trim().toLowerCase().replace(/\/+$/, ""))
      .filter(Boolean);
    if (
      allowedOrigins.includes("*") ||
      allowedOrigins.includes(originUrl.origin.toLowerCase()) ||
      allowedOrigins.includes(originHost) ||
      allowedOrigins.includes(originHostname)
    ) {
      return true;
    }

    const candidates = [
      normalizeHost(request.headers.get("x-forwarded-host"), protocol),
      normalizeHost(request.headers.get("host"), protocol),
      request.nextUrl?.host?.toLowerCase() || null,
    ].filter(Boolean);

    if (candidates.includes(originHost)) {
      return true;
    }

    const candidateHostnames = candidates.map((h) => h.split(":")[0]);
    if (candidateHostnames.includes(originHostname)) {
      return true;
    }

    const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
    if (fetchSite === "same-origin") {
      return true;
    }

    return false;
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

