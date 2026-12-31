import { NextResponse } from "next/server";
import { adminAuth, adminDb, Timestamp } from "@/lib/firebase";
import { requireApiSession } from "@/lib/authorize";
import { invalidateAccessCache } from "@/lib/access";
import { createApiAuthToken } from "@/lib/api-token";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  getSessionCookieOptions,
} from "@/lib/session-config";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  evaluatePasswordPolicy,
} from "@/lib/conta";
import {
  EVENTO_TROCA_SENHA,
  registrarAcesso,
  temLocalizacao,
} from "@/lib/auditoria-auth";
import {
  checkRateLimit,
  clearFailures,
  getClientIp,
  isSameOrigin,
  registerFailure,
} from "@/lib/security";
import {
  USUARIOS_INTERNOS_COLLECTION,
  getUsuarioDocSnapshot,
} from "@/lib/usuarios-collections";

const fail = (status, code, title, error, extra = {}) =>
  NextResponse.json({ code, title, error, ...extra }, { status });

async function signInWithEmailPassword(apiKey, email, password) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
      cache: "no-store",
    }
  );
  const data = await res.json().catch(() => null);
  return { ok: res.ok, data };
}

async function createVerifiedSessionCookie(apiKey, email, password) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, 1100));
    }

    const signIn = await signInWithEmailPassword(apiKey, email, password);
    if (!signIn.ok || !signIn.data?.idToken) {
      return null;
    }

    const sessionCookie = await adminAuth.createSessionCookie(
      signIn.data.idToken,
      {
        expiresIn: SESSION_DURATION_SECONDS * 1000,
      }
    );

    try {
      await adminAuth.verifySessionCookie(sessionCookie, true);
      return sessionCookie;
    } catch (error) {
      if (error?.code === "auth/session-cookie-revoked" && attempt === 0) {
        continue;
      }
      throw error;
    }
  }
  return null;
}

// POST /api/conta/senha -> Altera a senha do usuário autenticado mediante sessão válida e senha atual
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return fail(
        403,
        "FORBIDDEN",
        "Requisição bloqueada",
        "Origem da requisição não autorizada."
      );
    }

    // Exige sessão válida no servidor (cookie assinado/não revogado + Bearer token válido)
    const auth = await requireApiSession(request);
    if (!auth.ok) return auth.response;

    const uid = auth.session.uid;

    const apiKey = process.env.FIREBASE_API_KEY
      ?.trim()
      ?.replace(/^["']|["']$/g, "");
    if (!adminAuth || !apiKey || apiKey === "sua_api_key_aqui") {
      return fail(
        503,
        "SERVER_ERROR",
        "Serviço indisponível",
        "A autenticação não está configurada no servidor."
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return fail(
        400,
        "INVALID_INPUT",
        "Requisição inválida",
        "Corpo da requisição inválido."
      );
    }

    const { currentPassword, newPassword, confirmPassword, localizacao } = body ?? {};

    if (
      typeof currentPassword !== "string" ||
      !currentPassword ||
      currentPassword.length > 1024 ||
      typeof newPassword !== "string" ||
      !newPassword ||
      typeof confirmPassword !== "string" ||
      !confirmPassword
    ) {
      return fail(
        400,
        "MISSING_FIELDS",
        "Campos obrigatórios",
        "Informe a senha atual, a nova senha e a confirmação da nova senha."
      );
    }

    if (
      newPassword.length < PASSWORD_MIN_LENGTH ||
      newPassword.length > PASSWORD_MAX_LENGTH
    ) {
      return fail(
        400,
        "WEAK_PASSWORD",
        "Senha fora do padrão",
        `A nova senha deve ter entre ${PASSWORD_MIN_LENGTH} e ${PASSWORD_MAX_LENGTH} caracteres.`
      );
    }

    if (newPassword !== confirmPassword) {
      return fail(
        400,
        "PASSWORD_MISMATCH",
        "Senhas não conferem",
        "A confirmação da nova senha não corresponde à senha digitada."
      );
    }

    if (newPassword === currentPassword) {
      return fail(
        400,
        "SAME_PASSWORD",
        "Senha idêntica à atual",
        "Escolha uma nova senha diferente da senha atual."
      );
    }

    const policy = evaluatePasswordPolicy(newPassword);
    if (!policy.valid) {
      return fail(
        400,
        "WEAK_PASSWORD",
        "Requisitos de senha não atendidos",
        "A nova senha deve ter ao menos 8 caracteres, letra maiúscula, letra minúscula e número."
      );
    }

    if (!temLocalizacao(localizacao)) {
      return fail(
        403,
        "LOCATION_REQUIRED",
        "Localização obrigatória",
        "Permita a localização no navegador para alterar a senha."
      );
    }

    const rateKey = `conta_senha:${ip}:${uid}`;
    const limit = checkRateLimit(rateKey);
    if (limit.limited) {
      return NextResponse.json(
        {
          code: "TOO_MANY_REQUESTS",
          title: "Muitas tentativas",
          error:
            "Muitas tentativas inválidas de senha atual. Aguarde alguns minutos antes de tentar novamente.",
          retryAfterMinutes: Math.ceil(limit.retryAfterSeconds / 60),
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const authUser = await adminAuth.getUser(uid);
    if (authUser.disabled) {
      return fail(
        403,
        "USER_DISABLED",
        "Conta desativada",
        "Esta conta está desativada e não pode alterar a senha."
      );
    }

    const userEmail =
      typeof authUser.email === "string" && authUser.email.trim()
        ? authUser.email.trim().toLowerCase()
        : auth.session.email;

    if (!userEmail) {
      return fail(
        400,
        "NO_EMAIL",
        "Conta sem e-mail",
        "Não foi possível localizar o e-mail vinculado a esta conta."
      );
    }

    // Valida a senha atual via Identity Toolkit antes de aplicar alteração
    const verify = await signInWithEmailPassword(
      apiKey,
      userEmail,
      currentPassword
    );

    if (!verify.ok || verify.data?.localId !== uid) {
      const firebaseError = verify.data?.error?.message || "";
      registerFailure(rateKey);

      if (firebaseError.includes("TOO_MANY_ATTEMPTS_TRY_LATER")) {
        return fail(
          429,
          "TOO_MANY_REQUESTS",
          "Muitas tentativas",
          "Conta temporariamente bloqueada por excesso de tentativas. Aguarde alguns minutos."
        );
      }

      return fail(
        401,
        "INVALID_CURRENT_PASSWORD",
        "Senha atual incorreta",
        "A senha atual informada está incorreta. Verifique e tente novamente."
      );
    }

    clearFailures(rateKey);

    // Atualiza a senha no Firebase Auth (isso revoga refresh tokens e sessões antigas)
    await adminAuth.updateUser(uid, { password: newPassword });

    const nowTimestamp = Timestamp.now();
    const senhaAtualizadaEm = nowTimestamp.toDate().toISOString();
    let perfil = {};

    if (adminDb) {
      try {
        const existingSnap = await getUsuarioDocSnapshot(uid, {
          role: auth.session.role,
        });
        perfil = existingSnap?.data() || {};
        const targetRef = existingSnap?.exists
          ? existingSnap.ref
          : adminDb.collection(USUARIOS_INTERNOS_COLLECTION).doc(uid);
        await targetRef.set(
          {
            senhaAtualizadaEm: nowTimestamp,
            atualizadoEm: nowTimestamp,
          },
          { merge: true }
        );
      } catch (fsError) {
        console.warn(
          "[CONTA_SENHA] Falha ao atualizar metadata de senha no Firestore:",
          fsError?.code || fsError?.message
        );
      }
    }

    // Rotaciona a sessão atual com a nova senha para manter o usuário conectado neste navegador
    // enquanto todas as sessões anteriores permanecem revogadas.
    let newSessionCookie = null;
    try {
      newSessionCookie = await createVerifiedSessionCookie(
        apiKey,
        userEmail,
        newPassword
      );
    } catch (reauthError) {
      console.warn(
        "[CONTA_SENHA] Falha ao rotacionar cookie após troca de senha:",
        reauthError?.code || reauthError?.message
      );
    }

    invalidateAccessCache(uid);
    await registrarAcesso(EVENTO_TROCA_SENHA, {
      usuario: {
        uid,
        nome: perfil.nome || authUser.displayName,
        email: userEmail,
        cargo: perfil.cargo,
        role: authUser.customClaims?.role,
      },
      ip,
      localizacao,
    });

    if (!newSessionCookie) {
      const response = NextResponse.json({
        success: true,
        sessionRotated: false,
        requireRelogin: true,
        senhaAtualizadaEm,
        message: "Senha alterada com sucesso. Faça login novamente com a nova senha.",
      });
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        ...getSessionCookieOptions(request),
        maxAge: 0,
      });
      response.headers.set("Cache-Control", "no-store");
      return response;
    }

    const newApiToken = createApiAuthToken({
      uid,
      sessionCookie: newSessionCookie,
    });

    const response = NextResponse.json({
      success: true,
      sessionRotated: true,
      apiToken: newApiToken,
      senhaAtualizadaEm,
      message: "Senha alterada com sucesso.",
    });

    response.cookies.set(SESSION_COOKIE_NAME, newSessionCookie, {
      ...getSessionCookieOptions(request),
      maxAge: SESSION_DURATION_SECONDS,
    });
    response.headers.set("Cache-Control", "no-store");

    return response;
  } catch (error) {
    console.error("[CONTA_SENHA_POST]", error?.code || error?.message);
    return fail(
      500,
      "SERVER_ERROR",
      "Erro ao alterar senha",
      "Não foi possível concluir a alteração da senha neste momento."
    );
  }
}
