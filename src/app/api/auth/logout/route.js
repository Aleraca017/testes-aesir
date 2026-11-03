import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase";
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/session-config";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

export async function POST(request) {
  const ip = getClientIp(request);

  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
      { status: 403 }
    );
  }

  // Revoga os refresh tokens do usuário para invalidar o cookie no servidor
  try {
    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (adminAuth && sessionCookie) {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie);
      await adminAuth.revokeRefreshTokens(decoded.uid);
      await auditLog("logout", { ip, uid: decoded.uid });
    }
  } catch (error) {
    console.error("[AUTH] Erro ao revogar sessão no logout:", error?.code || error?.message);
  }

  const response = NextResponse.json({
    success: true,
    message: "Sessão encerrada com sucesso.",
  });

  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...sessionCookieOptions,
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "no-store");

  return response;
}
