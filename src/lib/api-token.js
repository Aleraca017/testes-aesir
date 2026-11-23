import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SESSION_DURATION_SECONDS } from "@/lib/session-config";

const TOKEN_VERSION = 1;
const KEY_DOMAIN = "aesir-api-auth-token-v1";
const MAX_TOKEN_LENGTH = 2048;

function getSigningKey() {
  const customSecret = process.env.API_AUTH_SECRET?.trim();
  if (customSecret) {
    return createHmac("sha256", KEY_DOMAIN).update(customSecret).digest();
  }

  const privateKey = process.env.FIREBASE_PRIVATE_KEY
    ?.trim()
    ?.replace(/^["']|["']$/g, "")
    ?.replace(/\\n/g, "\n");
  if (!privateKey || privateKey.includes("SUA_CHAVE_PRIVADA_AQUI")) {
    return null;
  }

  return createHmac("sha256", KEY_DOMAIN).update(privateKey).digest();
}

function hashSessionCookie(sessionCookie) {
  return createHash("sha256")
    .update(sessionCookie)
    .digest("base64url")
    .slice(0, 32);
}

function safeEqualStrings(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Emite um token HMAC assinado no servidor e vinculado ao session cookie e UID do usuário.
 * Nunca expõe o valor bruto do cookie HttpOnly nem segredos do servidor.
 */
export function createApiAuthToken({
  uid,
  sessionCookie,
  ttlSeconds = SESSION_DURATION_SECONDS,
}) {
  const signingKey = getSigningKey();
  if (
    !signingKey ||
    typeof uid !== "string" ||
    !uid ||
    typeof sessionCookie !== "string" ||
    !sessionCookie
  ) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const payload = {
    v: TOKEN_VERSION,
    uid,
    sid: hashSessionCookie(sessionCookie),
    iat: now,
    exp: now + ttlSeconds,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", signingKey)
    .update(encodedPayload)
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

/**
 * Extrai o Bearer token do header Authorization (aceita Request/NextRequest ou Headers).
 */
export function extractBearerToken(requestOrHeaders) {
  const headerMap =
    requestOrHeaders && typeof requestOrHeaders.get === "function"
      ? requestOrHeaders
      : requestOrHeaders?.headers;

  if (!headerMap || typeof headerMap.get !== "function") return null;

  const authHeader = headerMap.get("authorization");
  if (typeof authHeader !== "string") return null;

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const token = match[1].trim();
  return token.length > 0 && token.length <= MAX_TOKEN_LENGTH ? token : null;
}

/**
 * Valida assinatura, expiração e vínculo com o session cookie ativo (e opcionalmente UID).
 */
export function verifyApiAuthToken(token, sessionCookie, expectedUid = null) {
  const signingKey = getSigningKey();
  if (!signingKey) {
    return { ok: false, reason: "server_misconfigured" };
  }

  if (typeof token !== "string" || !token || token.length > MAX_TOKEN_LENGTH) {
    return { ok: false, reason: "missing_token" };
  }

  if (typeof sessionCookie !== "string" || !sessionCookie) {
    return { ok: false, reason: "missing_session" };
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "malformed_token" };
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = createHmac("sha256", signingKey)
    .update(encodedPayload)
    .digest("base64url");

  if (!safeEqualStrings(providedSig, expectedSig)) {
    return { ok: false, reason: "invalid_signature" };
  }

  let payload;
  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    );
  } catch {
    return { ok: false, reason: "invalid_payload" };
  }

  if (
    !payload ||
    payload.v !== TOKEN_VERSION ||
    typeof payload.uid !== "string" ||
    !payload.uid ||
    typeof payload.sid !== "string" ||
    typeof payload.exp !== "number" ||
    !Number.isFinite(payload.exp)
  ) {
    return { ok: false, reason: "invalid_claims" };
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    return { ok: false, reason: "expired_token" };
  }

  const expectedSid = hashSessionCookie(sessionCookie);
  if (!safeEqualStrings(payload.sid, expectedSid)) {
    return { ok: false, reason: "session_mismatch" };
  }

  if (expectedUid && !safeEqualStrings(payload.uid, expectedUid)) {
    return { ok: false, reason: "uid_mismatch" };
  }

  return { ok: true, uid: payload.uid, exp: payload.exp };
}

