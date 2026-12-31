import React, { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { ChangelogListener } from "@/components/changelog/changelog-listener";
import { OctadeskNotificationListener } from "@/components/inteligencia/telecom/octadesk/octadesk-notification-listener";
import { TicketNotificationListener } from "@/components/tickets/ticket-notification-listener";
import { ApiAuthProvider } from "@/components/providers/api-auth-provider";
import { TourProvider } from "@/components/providers/tour-provider";
import { getSession } from "@/lib/session";
import { getCurrentAccess } from "@/lib/authorize";
import { canAccessRoute, getAllowedRouteIds } from "@/lib/access";
import { createApiAuthToken } from "@/lib/api-token";
import { readSessionCookieFromStore } from "@/lib/session-config";
import { adminDb } from "@/lib/firebase";

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function normalizeHexColor(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : null;
}

async function resolveUserClientTheme(profile) {
  const clienteId =
    typeof profile?.clienteId === "string" ? profile.clienteId.trim() : "";
  const fallbackCor = normalizeHexColor(profile?.clienteCor);
  const fallbackNome =
    typeof profile?.clienteNome === "string" ? profile.clienteNome.trim() : "";

  if (!clienteId || !adminDb) {
    return { corSistema: fallbackCor, clienteNome: fallbackNome };
  }

  try {
    const cliSnap = await adminDb.collection("clientes").doc(clienteId).get();
    if (!cliSnap.exists) {
      return { corSistema: fallbackCor, clienteNome: fallbackNome };
    }
    const cliData = cliSnap.data() || {};
    return {
      corSistema: normalizeHexColor(cliData.corSistema) || fallbackCor,
      clienteNome:
        typeof cliData.nome === "string" && cliData.nome.trim()
          ? cliData.nome.trim()
          : fallbackNome,
    };
  } catch (error) {
    console.error(
      "[LAYOUT] Erro ao buscar corSistema do cliente:",
      error?.code || error?.message
    );
    return { corSistema: fallbackCor, clienteNome: fallbackNome };
  }
}

// Valida a sessão no servidor a cada acesso; sem sessão válida volta para o login
async function AuthenticatedShell({ children }) {
  const session = await getSession();
  if (!session) {
    console.info("[AUDIT]", JSON.stringify({ event: "sistema_layout_sem_sessao" }));
    redirect("/");
  }

  const cookieStore = await cookies();
  const sessionCookie = readSessionCookieFromStore(cookieStore);
  const apiToken = createApiAuthToken({
    uid: session.uid,
    sessionCookie,
  });
  if (!apiToken) {
    console.info("[AUDIT]", JSON.stringify({ event: "sistema_layout_sem_api_token" }));
    redirect("/");
  }

  // Rotas liberadas só controlam o que o menu exibe; o bloqueio real é feito no proxy e nas APIs
  const [access, clientTheme] = await Promise.all([
    getCurrentAccess(),
    resolveUserClientTheme(session.profile),
  ]);
  const allowedRoutes = getAllowedRouteIds(access);
  const octadeskNotificationsEnabled = Boolean(
    access?.notificacoes?.octadesk &&
      canAccessRoute(access, "inteligencia-telecom-plantao-octadesk")
  );
  const canAccessTickets = canAccessRoute(access, "tickets-interno-tratativas");
  const initialNotificacoes = {
    octadesk: Boolean(access?.notificacoes?.octadesk),
    tickets: Boolean(access?.notificacoes?.tickets),
  };

  const user = {
    name: session.name,
    role: session.cargo || session.role,
    accessRole: session.role,
    email: session.email,
    avatarUrl: session.avatarUrl,
    corSistema: clientTheme.corSistema,
    clienteNome: clientTheme.clienteNome,
  };

  return (
    <ApiAuthProvider token={apiToken}>
      <TourProvider>
        <div
          suppressHydrationWarning
          // Abaixo de lg a sidebar vira barra no topo; --app-topbar desconta essa altura nas telas de altura cheia
          className="flex h-dvh w-full flex-col overflow-hidden bg-zinc-50 text-zinc-900 max-lg:[--app-topbar:3.5rem] lg:flex-row dark:bg-black dark:text-zinc-50 transition-colors duration-200"
        >
          <Sidebar
            user={user}
            allowedRoutes={allowedRoutes}
            initialNotificacoes={initialNotificacoes}
            canAccessTickets={canAccessTickets}
          />
          <main className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden">
            {children}
          </main>
          <ChangelogListener userUid={session.uid} />
          {octadeskNotificationsEnabled && (
            <OctadeskNotificationListener enabled />
          )}
          <TicketNotificationListener
            initialEnabled={initialNotificacoes.tickets}
            userUid={session.uid}
            canAccessTickets={canAccessTickets}
          />
        </div>
      </TourProvider>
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
