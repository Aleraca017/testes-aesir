import React, { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { ChangelogListener } from "@/components/changelog/changelog-listener";
import { ApiAuthProvider } from "@/components/providers/api-auth-provider";
import { getSession } from "@/lib/session";
import { getCurrentAccess } from "@/lib/authorize";
import { getAllowedRouteIds } from "@/lib/access";
import { createApiAuthToken } from "@/lib/api-token";
import { SESSION_COOKIE_NAME } from "@/lib/session-config";

// Valida a sessão no servidor a cada acesso; sem sessão válida volta para o login
async function AuthenticatedShell({ children }) {
  const session = await getSession();
  if (!session) {
    console.warn("[SISTEMA_LAYOUT] Sessão inválida ou ausente ao acessar rota protegida.");
    redirect("/");
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const apiToken = createApiAuthToken({
    uid: session.uid,
    sessionCookie,
  });
  if (!apiToken) {
    console.error("[SISTEMA_LAYOUT] Falha ao gerar apiToken (verifique API_AUTH_SECRET / FIREBASE_PRIVATE_KEY).");
    redirect("/");
  }

  // Rotas liberadas só controlam o que o menu exibe; o bloqueio real é feito no proxy e nas APIs
  const access = await getCurrentAccess();
  const allowedRoutes = getAllowedRouteIds(access);

  const user = {
    name: session.name,
    role: session.cargo || session.role,
    accessRole: session.role,
    email: session.email,
    avatarUrl: session.avatarUrl,
  };

  return (
    <ApiAuthProvider token={apiToken}>
      <div
        suppressHydrationWarning
        className="flex h-screen w-full overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-50 transition-colors duration-200"
      >
        <Sidebar user={user} allowedRoutes={allowedRoutes} />
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden">
          {children}
        </main>
        <ChangelogListener userUid={session.uid} />
      </div>
    </ApiAuthProvider>
  );
}

export default function SistemaLayout({ children }) {
  return (
    <Suspense fallback={null}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
