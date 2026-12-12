import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase";
import { getUserProfile } from "@/lib/user-profile";
import { USUARIOS_CLIENTES_COLLECTION } from "@/lib/usuarios-collections";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  getSessionCookieOptions,
} from "@/lib/session-config";
import {
  auditLog,
  checkRateLimit,
  clearFailures,
  getClientIp,
  isSameOrigin,
  maskEmail,
  registerFailure,
} from "@/lib/security";

const fail = (status, code, title, error, extra = {}) =>
  NextResponse.json({ code, title, error, ...extra }, { status });

export async function POST(request) {
  const ip = getClientIp(request);

  try {
    // Proteção CSRF
    if (!isSameOrigin(request)) {
      await auditLog("login_origem_invalida", { ip });
      return fail(403, "FORBIDDEN", "Requisição bloqueada", "Origem da requisição não autorizada.");
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return fail(400, "MISSING_CREDENTIALS", "Requisição inválida", "Corpo da requisição inválido.");
    }

    const { email, password } = body ?? {};

    // Validação de tipo e tamanho
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password ||
      email.length > 254 ||
      password.length > 1024
    ) {
      return fail(
        400,
        "MISSING_CREDENTIALS",
        "Campos obrigatórios",
        "Informe seu e-mail corporativo e sua senha para continuar."
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const rateKey = `${ip}:${normalizedEmail}`;

    // Falha fechado: sem Admin SDK ou sem chave da API, nenhum login é permitido
    const apiKey = process.env.FIREBASE_API_KEY?.trim()?.replace(/^["']|["']$/g, "");
    if (!adminAuth || !apiKey || apiKey === "sua_api_key_aqui") {
      console.error("[AUTH] Firebase Admin/API Key não configurados. Login bloqueado.");
      return fail(
        503,
        "SERVER_ERROR",
        "Serviço indisponível",
        "A autenticação não está configurada no servidor."
      );
    }

    // Rate limit por IP + e-mail
    const limit = checkRateLimit(rateKey);
    if (limit.limited) {
      await auditLog("login_bloqueado_rate_limit", { ip, email: maskEmail(normalizedEmail) });
      return NextResponse.json(
        {
          code: "TOO_MANY_REQUESTS",
          title: "Muitas tentativas de acesso",
          error: "Muitas tentativas falhas. Aguarde alguns minutos e tente novamente.",
          retryAfterMinutes: Math.ceil(limit.retryAfterSeconds / 60),
        },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    // Autenticação no servidor via Identity Toolkit (HTTPS)
    const authRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          returnSecureToken: true,
        }),
        cache: "no-store",
      }
    );

    const authData = await authRes.json();

    if (!authRes.ok) {
      const firebaseError = authData?.error?.message || "";
      registerFailure(rateKey);
      await auditLog("login_falha", {
        ip,
        email: maskEmail(normalizedEmail),
        motivo: firebaseError || "desconhecido",
      });

      if (
        firebaseError === "INVALID_LOGIN_CREDENTIALS" ||
        firebaseError === "EMAIL_NOT_FOUND" ||
        firebaseError === "INVALID_PASSWORD"
      ) {
        return fail(
          401,
          "INVALID_CREDENTIALS",
          "Credenciais inválidas",
          "O e-mail ou a senha informados estão incorretos. Verifique seus dados e tente novamente."
        );
      }

      if (firebaseError === "INVALID_EMAIL") {
        return fail(
          400,
          "INVALID_EMAIL",
          "Formato de e-mail inválido",
          "O endereço de e-mail digitado não possui um formato válido."
        );
      }

      if (firebaseError === "USER_DISABLED") {
        return fail(
          403,
          "USER_DISABLED",
          "Acesso suspenso",
          "Esta conta corporativa foi desativada. Entre em contato com a administração da Odeen company."
        );
      }

      if (firebaseError.includes("TOO_MANY_ATTEMPTS_TRY_LATER")) {
        return fail(
          429,
          "TOO_MANY_REQUESTS",
          "Muitas tentativas de acesso",
          "O acesso a esta conta foi temporariamente bloqueado por segurança. Aguarde alguns minutos.",
          { retryAfterMinutes: 15 }
        );
      }

      return fail(
        401,
        "AUTH_FAILED",
        "Falha na autenticação",
        "Não foi possível validar seu acesso neste momento."
      );
    }

    // Valida o idToken (assinatura/emissor) e bloqueia contas de cliente na plataforma interna
    const decoded = await adminAuth.verifyIdToken(authData.idToken, true);

    // Atalho sem consulta ao Firestore quando o claim já identifica conta de cliente
    let profile = null;
    let isClientAccount = decoded.role === "cliente";

    if (!isClientAccount) {
      profile = await getUserProfile(decoded.uid, { role: decoded.role });
      isClientAccount =
        decoded.role !== "adm" &&
        (profile?.collection === USUARIOS_CLIENTES_COLLECTION ||
          profile?.extra?.tipoUsuario === "cliente" ||
          (typeof profile?.extra?.clienteId === "string" &&
            profile.extra.clienteId.trim() !== ""));
    }

    if (isClientAccount) {
      await auditLog("login_cliente_bloqueado_interno", {
        ip,
        uid: decoded.uid,
        email: maskEmail(decoded.email),
      });
      const deniedResponse = fail(
        403,
        "INTERNAL_ACCESS_DENIED",
        "Acesso restrito a colaboradores internos",
        "Contas de cliente não têm acesso à plataforma interna do AESIR. Utilize o Portal do Cliente."
      );
      deniedResponse.headers.set("Cache-Control", "no-store");
      return deniedResponse;
    }

    const sessionCookie = await adminAuth.createSessionCookie(authData.idToken, {
      expiresIn: SESSION_DURATION_SECONDS * 1000,
    });

    clearFailures(rateKey);
    await auditLog("login_sucesso", {
      ip,
      uid: decoded.uid,
      email: maskEmail(decoded.email),
    });

    const response = NextResponse.json({
      success: true,
      user: {
        displayName: profile?.nome || decoded.email?.split("@")[0],
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
      ...getSessionCookieOptions(request),
      maxAge: SESSION_DURATION_SECONDS,
    });
    response.headers.set("Cache-Control", "no-store");

    return response;
  } catch (error) {
    console.error("[AUTH] Erro no login:", error?.code || error?.message);
    await auditLog("login_erro_interno", { ip, erro: error?.code || "desconhecido" });
    return fail(
      500,
      "SERVER_ERROR",
      "Erro interno no servidor",
      "Ocorreu uma falha inesperada ao processar sua solicitação no servidor AESIR."
    );
  }
}
