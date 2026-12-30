import { createHash } from "node:crypto";
import { adminAuth, adminDb } from "@/lib/firebase";
import {
  USUARIOS_CLIENTES_COLLECTION,
  getUsuarioDocSnapshot,
} from "@/lib/usuarios-collections";
import { SIDEBAR_MENU } from "@/constants/sidebar-menu";

const CACHE_TTL_MS = 30_000;
const CACHE_MAX_ENTRIES = 500;
const cache = new Map();

function flattenMenuRoutes(items = []) {
  return items.flatMap((item) => [
    ...(item?.href && item?.id ? [{ href: item.href, id: item.id }] : []),
    ...flattenMenuRoutes(item?.children || []),
  ]);
}

// Regras href -> id derivadas do SIDEBAR_MENU (mais específicas primeiro)
const ROUTE_RULES = flattenMenuRoutes(SIDEBAR_MENU).sort(
  (a, b) => b.href.length - a.href.length
);

// Retorna o id de permissão de rota exigido para o caminho (páginas e /api/*) ou null se livre
export function getRequiredRoutePermission(pathname) {
  if (typeof pathname !== "string") return null;
  const path = pathname.startsWith("/api/") ? pathname.slice(4) : pathname;
  const rule = ROUTE_RULES.find(
    (r) => path === r.href || path.startsWith(`${r.href}/`)
  );
  return rule ? rule.id : null;
}

export function canAccessRoute(access, routeId) {
  if (!routeId) return true;
  if (!access) return false;
  if (access.isAdmin) return true;
  return access.rotas.has(routeId);
}

export function hasPermission(access, acao, { strict = false } = {}) {
  if (!access || typeof acao !== "string" || !acao) return false;
  if (!strict && access.isAdmin) return true;
  return access.acoes[acao] === true;
}

// Ids de rotas liberadas para a UI (null = todas). Serve só para esconder menu; a barreira real é o servidor.
export function getAllowedRouteIds(access) {
  if (!access) return [];
  if (access.isAdmin) return null;
  return Array.from(access.rotas);
}

async function loadAccess(uid) {
  const authUser = await adminAuth.getUser(uid);
  if (authUser.disabled) return null;

  const role = authUser.customClaims?.role || "operador";
  // Bloqueia contas de cliente na plataforma interna (devem usar exclusivamente o portal clientes-aesir)
  if (role === "cliente") return null;

  const userSnap = await getUsuarioDocSnapshot(uid, { role });
  const userData = userSnap?.exists ? userSnap.data() : {};
  const isClientAccount =
    role !== "adm" &&
    (userSnap?.ref?.parent?.id === USUARIOS_CLIENTES_COLLECTION ||
      userData.tipoUsuario === "cliente" ||
      (typeof userData.clienteId === "string" &&
        userData.clienteId.trim() !== ""));

  if (isClientAccount) return null;

  const rotas = new Set();
  if (role !== "adm" && typeof userData.grupoAcessoId === "string" && userData.grupoAcessoId) {
    const groupSnap = await adminDb
      .collection("grupos_acesso")
      .doc(userData.grupoAcessoId)
      .get();

    if (groupSnap.exists) {
      const group = groupSnap.data();
      const isMember = Array.isArray(group.membros) && group.membros.includes(uid);
      if (isMember && group.tipo !== "cliente" && Array.isArray(group.permissoes)) {
        for (const id of group.permissoes) {
          if (typeof id === "string" && id) rotas.add(id);
        }
      }
    }
  }

  const acoes = {};
  if (userData.permissoes && typeof userData.permissoes === "object" && !Array.isArray(userData.permissoes)) {
    for (const [key, value] of Object.entries(userData.permissoes)) {
      if (value === true) acoes[key] = true;
    }
  }

  const email =
    (typeof userData.email === "string" && userData.email.trim()) ||
    (typeof authUser.email === "string" && authUser.email.trim()) ||
    "";

  const notificacoes = {
    octadesk: Boolean(userData?.notificacoes?.octadesk),
    tickets: Boolean(userData?.notificacoes?.tickets),
  };

  return { uid, email, role, isAdmin: role === "adm", rotas, acoes, notificacoes };
}

// Valida o session cookie (assinatura, expiração, revogação) e resolve o acesso efetivo.
// Retorna { status: "ok", access } | { status: "invalid" } | { status: "error" }
export async function resolveAccess(sessionCookie) {
  if (!adminAuth || !adminDb || !sessionCookie) return { status: "invalid" };

  const key = createHash("sha256").update(sessionCookie).digest("hex");
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) return { status: "ok", access: hit.access };
  if (hit) cache.delete(key);

  let decoded;
  try {
    decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch (error) {
    console.error(
      "[AUDIT]",
      JSON.stringify({
        event: "sessao_verificacao_falhou",
        code: error?.code || "desconhecido",
        message: error?.message || "",
      })
    );
    return { status: "invalid" };
  }

  try {
    const access = await loadAccess(decoded.uid);
    if (!access) {
      console.info("[AUDIT]", JSON.stringify({ event: "acesso_usuario_desabilitado", uid: decoded.uid }));
      return { status: "invalid" };
    }

    console.info(
      "[AUDIT]",
      JSON.stringify({
        event: "acesso_resolvido",
        uid: decoded.uid,
        role: access.role,
        totalRotas: access.rotas.size,
        totalAcoes: Object.keys(access.acoes).length,
      })
    );

    if (cache.size >= CACHE_MAX_ENTRIES) {
      for (const [k, v] of cache) {
        if (v.expiresAt <= now) cache.delete(k);
      }
      if (cache.size >= CACHE_MAX_ENTRIES) cache.clear();
    }
    cache.set(key, { access, expiresAt: now + CACHE_TTL_MS });

    return { status: "ok", access };
  } catch (error) {
    console.info(
      "[AUDIT]",
      JSON.stringify({
        event: "acesso_erro_firestore",
        uid: decoded.uid,
        code: error?.code || "desconhecido",
        message: error?.message || "",
        databaseId: process.env.FIREBASE_DATABASE_ID || "(nao definido)",
      })
    );
    return { status: "error" };
  }
}

export function invalidateAccessCache(uid) {
  if (!uid) {
    cache.clear();
    return;
  }
  for (const [key, value] of cache.entries()) {
    if (value?.access?.uid === uid) {
      cache.delete(key);
    }
  }
}

