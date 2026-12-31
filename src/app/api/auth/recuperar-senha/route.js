import { NextResponse } from "next/server";
import { extractBearerToken, verifyFormToken } from "@/lib/api-token";
import {
  checkRateLimit,
  isSameOrigin,
  registerFailure,
} from "@/lib/security";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Erros que revelariam se a conta existe: a resposta continua sendo a de sucesso
const ACCOUNT_ERRORS = ["EMAIL_NOT_FOUND", "USER_DISABLED"];

const reply = (status, body, headers = {}) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const fail = (status, code, title, error, headers) =>
  reply(status, { code, title, error }, headers);

// POST /api/auth/recuperar-senha -> envia o e-mail de redefinição de senha
export async function POST(request) {
  try {
    if (!isSameOrigin(request)) {
      return fail(403, "FORBIDDEN", "Requisição bloqueada", "Origem da requisição não autorizada.");
    }

    if (!verifyFormToken(extractBearerToken(request), "recuperar-senha")) {
      return fail(
        401,
        "FORM_TOKEN_INVALID",
        "Página expirada",
        "Atualize a página e peça o link novamente."
      );
    }

    const body = await request.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (email.length > 254 || !EMAIL_RE.test(email)) {
      return fail(400, "INVALID_EMAIL", "E-mail inválido", "Verifique o endereço digitado.");
    }

    const apiKey = process.env.FIREBASE_API_KEY?.trim()?.replace(/^["']|["']$/g, "");
    if (!apiKey || apiKey === "sua_api_key_aqui") {
      console.error("[AUTH] API Key não configurada. Recuperação de senha indisponível.");
      return fail(
        503,
        "SERVER_ERROR",
        "Serviço indisponível",
        "A recuperação de senha não está configurada no servidor."
      );
    }

    // Limite por e-mail: impede encher a caixa de alguém trocando de IP
    const rateKey = `recuperar-senha:${email}`;
    const limit = checkRateLimit(rateKey);
    if (limit.limited) {
      return fail(
        429,
        "TOO_MANY_REQUESTS",
        "Muitos pedidos",
        "Aguarde alguns minutos antes de pedir outro link.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }
    registerFailure(rateKey); // aqui todo pedido conta, não só os que falham

    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Firebase-Locale": "pt-BR" },
        body: JSON.stringify({ requestType: "PASSWORD_RESET", email }),
        cache: "no-store",
      }
    );

    let motivo;
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      motivo = data?.error?.message || `HTTP ${response.status}`;

      if (!ACCOUNT_ERRORS.some((code) => motivo.startsWith(code))) {
        if (motivo.includes("TOO_MANY_ATTEMPTS") || motivo.includes("EXCEED_LIMIT")) {
          return fail(
            429,
            "TOO_MANY_REQUESTS",
            "Muitos pedidos",
            "Aguarde alguns minutos antes de pedir outro link."
          );
        }
        return fail(
          502,
          "SERVER_ERROR",
          "Não foi possível enviar",
          "O serviço de e-mail recusou o pedido. Tente novamente ou acione o suporte de TI."
        );
      }
    }

    return reply(200, { success: true });
  } catch (error) {
    console.error("[AUTH] Erro na recuperação de senha:", error?.code || error?.message);
    return fail(
      500,
      "SERVER_ERROR",
      "Erro interno no servidor",
      "Não foi possível processar o pedido. Tente novamente em instantes."
    );
  }
}
