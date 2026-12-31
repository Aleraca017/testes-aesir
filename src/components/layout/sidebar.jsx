"use client";

import React, { useState, useRef, useEffect, useMemo, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Pin,
  PinOff,
  User,
  Users,
  Info,
  LogOut,
  ChevronsUpDown,
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  Compass,
  Bell,
  BellOff,
  Ticket,
  Loader2,
  Menu,
  X,
} from "lucide-react";
import { SIDEBAR_MENU } from "@/constants/sidebar-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";
import { usePageTour } from "@/components/providers/tour-provider";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  emitNotificacoesUpdated,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  subscribeNotificacoesUpdated,
} from "@/lib/ticket-notifications";
import { cn } from "@/lib/utils";

const SIDEBAR_PINNED_CACHE_KEY = "aesir_sidebar_pinned";

// Abaixo do lg do Tailwind (celular e tablet) a sidebar vira uma gaveta sobre a página
const DRAWER_MEDIA_QUERY = "(max-width: 1023.98px)";

const emptySubscribe = () => () => {};

function subscribeStorage(callback) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getPinnedSnapshot() {
  try {
    const cached = localStorage.getItem(SIDEBAR_PINNED_CACHE_KEY);
    return cached !== null ? cached === "true" : true;
  } catch {
    return true;
  }
}

function getPinnedServerSnapshot() {
  return true;
}

const DEFAULT_USER = {
  name: "Operador AESIR",
  role: "Analista de Operações",
  email: "operador@odeen.com",
  avatarUrl: "",
  corSistema: null,
  clienteNome: "",
};

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function buildClientTheme(hex) {
  if (typeof hex !== "string") return null;
  const trimmed = hex.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;

  let raw = trimmed.slice(1);
  if (raw.length === 3) {
    raw = raw
      .split("")
      .map((ch) => ch + ch)
      .join("");
  }

  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  const yiq = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const isLight = yiq > 0.55;

  return {
    hex: `#${raw.toLowerCase()}`,
    isLight,
    fg: isLight ? "#09090b" : "#fafafa",
    mutedFg: isLight ? "rgba(9, 9, 11, 0.68)" : "rgba(250, 250, 250, 0.72)",
    border: isLight ? "rgba(9, 9, 11, 0.14)" : "rgba(255, 255, 255, 0.16)",
    borderStrong: isLight ? "rgba(9, 9, 11, 0.28)" : "rgba(255, 255, 255, 0.3)",
    hoverBg: isLight ? "rgba(9, 9, 11, 0.08)" : "rgba(255, 255, 255, 0.12)",
    activeBg: isLight ? "rgba(9, 9, 11, 0.14)" : "rgba(255, 255, 255, 0.18)",
    surfaceBg: isLight ? "rgba(9, 9, 11, 0.06)" : "rgba(255, 255, 255, 0.1)",
    solidActiveBg: isLight ? "#09090b" : "#ffffff",
    solidActiveFg: isLight ? "#fafafa" : "#09090b",
  };
}

function filterMenuItems(items, allowedRoutes) {
  if (allowedRoutes === null) return items;
  return items
    .map((item) => {
      if (Array.isArray(item.children)) {
        const children = filterMenuItems(item.children, allowedRoutes);
        return children.length > 0 ? { ...item, children } : null;
      }
      return allowedRoutes.includes(item.id) ? item : null;
    })
    .filter(Boolean);
}

function matchesRoute(href, pathname, exact = false) {
  if (!href || !pathname) return false;
  const cleanHref = href.endsWith("/") && href.length > 1 ? href.slice(0, -1) : href;
  if (exact) return pathname === cleanHref;
  return pathname === cleanHref || pathname.startsWith(`${cleanHref}/`);
}

function isItemActive(item, pathname) {
  if (matchesRoute(item.href, pathname, item.exactMatch)) return true;
  if (Array.isArray(item.children)) {
    return item.children.some((child) => isItemActive(child, pathname));
  }
  return false;
}

function collectActiveAncestorIds(items, pathname) {
  const ids = [];
  for (const item of items) {
    if (Array.isArray(item.children) && item.children.length > 0) {
      const childMatches = item.children.some((child) => isItemActive(child, pathname));
      if (childMatches) {
        ids.push(item.id, ...collectActiveAncestorIds(item.children, pathname));
      }
    }
  }
  return ids;
}

function findActiveCategoryId(items, pathname) {
  const match = items.find(
    (item) =>
      Array.isArray(item.children) &&
      item.children.length > 0 &&
      isItemActive(item, pathname)
  );
  return match ? match.id : null;
}

function SidebarSubmenuItem({
  item,
  pathname,
  isExpanded,
  openGroups,
  toggleGroup,
  clientTheme = null,
  depth = 1,
}) {
  const Icon = item.icon;
  const hasChildren = Array.isArray(item.children) && item.children.length > 0;
  const isActive = isItemActive(item, pathname);
  const isLeafActive = matchesRoute(item.href, pathname, item.exactMatch);
  const isGroupOpen = Boolean(openGroups[item.id]);

  if (hasChildren) {
    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => toggleGroup(item.id)}
          title={!isExpanded ? item.label : undefined}
          className={cn(
            "group flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
            !isExpanded && "justify-center px-0",
            isActive
              ? clientTheme
                ? "bg-[var(--sb-active-bg)] text-[var(--sb-fg)]"
                : "bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800/80 dark:text-zinc-50"
              : clientTheme
                ? "text-[var(--sb-muted-fg)] hover:bg-[var(--sb-hover-bg)] hover:text-[var(--sb-fg)]"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
          )}
        >
          {Icon && <Icon className="h-4 w-4 shrink-0" />}
          {isExpanded && <span className="flex-1 text-left truncate">{item.label}</span>}
          {isExpanded && (
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
                clientTheme ? "text-[var(--sb-muted-fg)]" : "text-zinc-400",
                isGroupOpen && "rotate-180"
              )}
            />
          )}
        </button>

        <AnimatePresence initial={false}>
          {isExpanded && isGroupOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className={cn(
                "ml-3.5 border-l pl-2.5 space-y-1 overflow-hidden",
                clientTheme
                  ? "border-[var(--sb-border)]"
                  : "border-zinc-200 dark:border-zinc-800"
              )}
            >
              {item.children.map((sub) => (
                <SidebarSubmenuItem
                  key={sub.id}
                  item={sub}
                  pathname={pathname}
                  isExpanded={isExpanded}
                  openGroups={openGroups}
                  toggleGroup={toggleGroup}
                  clientTheme={clientTheme}
                  depth={depth + 1}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      title={!isExpanded ? item.label : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
        !isExpanded && "justify-center px-0",
        isLeafActive
          ? clientTheme
            ? "bg-[var(--sb-solid-bg)] text-[var(--sb-solid-fg)] shadow-xs"
            : "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
          : clientTheme
            ? "text-[var(--sb-muted-fg)] hover:bg-[var(--sb-hover-bg)] hover:text-[var(--sb-fg)]"
            : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
      )}
    >
      {Icon && <Icon className="h-4 w-4 shrink-0" />}
      {isExpanded && <span className="flex-1 truncate">{item.label}</span>}
      {isExpanded && item.badge && (
        <span
          className={cn(
            "shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide",
            isLeafActive
              ? clientTheme
                ? "border-current/25 bg-current/15 text-current"
                : "border-zinc-700 bg-zinc-800 text-zinc-200 dark:border-zinc-300 dark:bg-zinc-200 dark:text-zinc-800"
              : clientTheme
                ? "border-[var(--sb-border)] bg-[var(--sb-surface-bg)] text-[var(--sb-muted-fg)]"
                : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300"
          )}
        >
          {item.badge}
        </span>
      )}
    </Link>
  );
}

// Moldura da sidebar: gaveta no celular/tablet, coluna que fixa ou recolhe no desktop
function SidebarFrame({
  isDrawer,
  drawerOpen,
  onDrawerOpenChange,
  pinned,
  expanded,
  style,
  className,
  onMouseEnter,
  onMouseLeave,
  children,
}) {
  if (isDrawer) {
    return (
      <Sheet open={drawerOpen} onOpenChange={onDrawerOpenChange}>
        <SheetContent
          side="left"
          aria-label="Menu de navegação"
          className="w-[268px] max-w-[85vw] overflow-hidden border-0 p-0 sm:p-0 lg:w-[268px]"
        >
          <aside
            style={style}
            // Qualquer link fecha a gaveta, inclusive o da página em que já se está
            onClick={(event) => {
              if (event.target.closest("a[href]")) onDrawerOpenChange(false);
            }}
            className={cn(
              "flex h-full w-full select-none flex-col justify-between border-r",
              className
            )}
          >
            {children}
          </aside>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <motion.div
      initial={false}
      animate={{ width: pinned ? 268 : 76 }}
      transition={{ duration: 0.25, ease: "easeInOut" }}
      // Antes da hidratação a tela pequena ainda não é conhecida: o CSS esconde a coluna
      className="relative h-full shrink-0 select-none z-40 max-lg:hidden"
      suppressHydrationWarning
    >
      <motion.aside
        initial={false}
        animate={{ width: expanded ? 268 : 76 }}
        transition={{ duration: 0.25, ease: "easeInOut" }}
        suppressHydrationWarning
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        style={style}
        className={cn(
          "absolute inset-y-0 left-0 flex h-full flex-col justify-between border-r transition-colors transition-shadow duration-200",
          className
        )}
      >
        {children}
      </motion.aside>
    </motion.div>
  );
}

export function Sidebar({
  user = DEFAULT_USER,
  allowedRoutes = null,
  corSistema = null,
  initialNotificacoes = { octadesk: false, tickets: false },
  canAccessTickets = false,
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { apiFetch } = useApiAuth();
  const { startTour, destroyTour, isTourActive } = usePageTour();
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [ticketsNotifEnabled, setTicketsNotifEnabled] = useState(
    Boolean(initialNotificacoes?.tickets)
  );
  const [savingNotif, setSavingNotif] = useState(false);
  const notifMenuRef = useRef(null);
  const clientTheme = useMemo(
    () => buildClientTheme(corSistema || user?.corSistema),
    [corSistema, user?.corSistema]
  );

  // Esconde itens sem permissão (apenas UX; o bloqueio real é feito no servidor). null = tudo liberado
  const menuItems = useMemo(
    () => filterMenuItems(SIDEBAR_MENU, allowedRoutes),
    [allowedRoutes]
  );

  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isPinnedStored = useSyncExternalStore(
    subscribeStorage,
    getPinnedSnapshot,
    getPinnedServerSnapshot
  );

  const [localPinned, setLocalPinned] = useState(null);
  const [avatarOverride, setAvatarOverride] = useState(null);
  const [prevUserAvatarUrl, setPrevUserAvatarUrl] = useState(user.avatarUrl);
  if (prevUserAvatarUrl !== user.avatarUrl) {
    setPrevUserAvatarUrl(user.avatarUrl);
    setAvatarOverride(null);
  }
  const effectiveAvatarUrl =
    avatarOverride !== null ? avatarOverride : user.avatarUrl;
  const isPinned = localPinned !== null ? localPinned : isPinnedStored;
  const [isHovered, setIsHovered] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState(() =>
    findActiveCategoryId(menuItems, pathname)
  );
  const [openGroups, setOpenGroups] = useState(() => {
    const initial = {};
    const catId = findActiveCategoryId(menuItems, pathname);
    const cat = menuItems.find((item) => item.id === catId);
    if (cat?.children) {
      for (const id of collectActiveAncestorIds(cat.children, pathname)) {
        initial[id] = true;
      }
    }
    return initial;
  });
  const userMenuRef = useRef(null);
  const isDrawer = useMediaQuery(DRAWER_MEDIA_QUERY);
  const [drawerOpen, setDrawerOpen] = useState(false);
  if (!isDrawer && drawerOpen) {
    setDrawerOpen(false);
  }

  // Sincroniza categoria ativa e submenus abertos quando a rota muda
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setDrawerOpen(false);
    const catId = findActiveCategoryId(menuItems, pathname);
    setActiveCategoryId(catId);
    if (catId) {
      const cat = menuItems.find((item) => item.id === catId);
      if (cat?.children) {
        const ancestorIds = collectActiveAncestorIds(cat.children, pathname);
        if (ancestorIds.length > 0) {
          setOpenGroups((prev) => {
            const next = { ...prev };
            for (const id of ancestorIds) {
              next[id] = true;
            }
            return next;
          });
        }
      }
    }
  }

  const activeCategory = useMemo(
    () => menuItems.find((item) => item.id === activeCategoryId) || null,
    [menuItems, activeCategoryId]
  );

  // Durante a hidratação inicial do SSR, preserva o estado estável do servidor
  const effectivePinned = isMounted ? isPinned : true;
  const isExpanded = isDrawer || effectivePinned || isHovered;

  const openDrawer = () => {
    setUserMenuOpen(false);
    setNotifMenuOpen(false);
    setDrawerOpen(true);
  };

  const togglePin = () => {
    const nextPinned = !isPinned;
    setLocalPinned(nextPinned);
    try {
      localStorage.setItem(SIDEBAR_PINNED_CACHE_KEY, String(nextPinned));
    } catch {
      // Ignora erro de escrita no storage
    }
  };

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Fecha os popovers do usuário e de notificações ao clicar fora ou pressionar ESC
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
      if (
        notifMenuRef.current &&
        !notifMenuRef.current.contains(event.target)
      ) {
        setNotifMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setUserMenuOpen(false);
        setNotifMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Sincroniza preferência de notificações entre abas/componentes
  useEffect(() => {
    return subscribeNotificacoesUpdated((notificacoes) => {
      if (typeof notificacoes?.tickets === "boolean") {
        setTicketsNotifEnabled(notificacoes.tickets);
      }
    });
  }, []);

  const handleToggleTicketsNotif = async () => {
    if (savingNotif) return;
    const nextValue = !ticketsNotifEnabled;
    setSavingNotif(true);

    try {
      let browserPerm = getBrowserNotificationPermission();
      if (nextValue && browserPerm === "default") {
        browserPerm = await requestBrowserNotificationPermission();
      }

      const res = await apiFetch("/api/conta/notificacoes", {
        method: "PATCH",
        body: JSON.stringify({ tickets: nextValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Erro ao atualizar notificações", {
          description:
            data?.error || "Não foi possível salvar sua preferência.",
        });
        return;
      }

      const savedTickets = Boolean(data?.notificacoes?.tickets ?? nextValue);
      setTicketsNotifEnabled(savedTickets);
      emitNotificacoesUpdated(data?.notificacoes || { tickets: savedTickets });

      if (savedTickets) {
        toast.success("Notificações de tickets ativadas", {
          description:
            browserPerm === "denied"
              ? "As notificações do navegador estão bloqueadas; você receberá os alertas dentro do AESIR."
              : "Você será notificado quando um cliente responder nos tickets que estiver tratando.",
        });
      } else {
        toast.info("Notificações de tickets desativadas", {
          description:
            "Você não receberá alertas de novas mensagens em tickets.",
        });
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível salvar sua preferência agora.",
      });
    } finally {
      setSavingNotif(false);
    }
  };

  // Atualiza avatar na sidebar imediatamente quando alterado em /conta
  useEffect(() => {
    const handleAvatarUpdated = (event) => {
      if (typeof event?.detail?.avatarUrl === "string") {
        setAvatarOverride(event.detail.avatarUrl);
      }
    };
    window.addEventListener("aesir:avatar-updated", handleAvatarUpdated);
    return () =>
      window.removeEventListener("aesir:avatar-updated", handleAvatarUpdated);
  }, []);

  const handleToggleTour = () => {
    setUserMenuOpen(false);
    setDrawerOpen(false);
    if (!isPinned) {
      setIsHovered(false);
    }
    if (isTourActive) {
      destroyTour();
    } else {
      startTour();
    }
  };

  const handleLogout = async () => {
    setUserMenuOpen(false);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.info("Sessão encerrada", {
        description: "Você saiu do sistema AESIR com segurança.",
      });
      router.push("/");
    } catch {
      toast.error("Erro ao sair", {
        description: "Não foi possível encerrar a sessão no momento.",
      });
    }
  };

  const getInitials = (name) => {
    if (!name) return "AE";
    return name
      .split(" ")
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  };

  const themeStyle = clientTheme
    ? {
        backgroundColor: clientTheme.hex,
        color: clientTheme.fg,
        borderRightColor: clientTheme.border,
        "--sb-fg": clientTheme.fg,
        "--sb-muted-fg": clientTheme.mutedFg,
        "--sb-border": clientTheme.border,
        "--sb-border-strong": clientTheme.borderStrong,
        "--sb-hover-bg": clientTheme.hoverBg,
        "--sb-active-bg": clientTheme.activeBg,
        "--sb-surface-bg": clientTheme.surfaceBg,
        "--sb-solid-bg": clientTheme.solidActiveBg,
        "--sb-solid-fg": clientTheme.solidActiveFg,
      }
    : undefined;
  const themeClass = clientTheme
    ? "border-[var(--sb-border)] text-[var(--sb-fg)]"
    : "border-zinc-200 bg-white/95 text-zinc-900 dark:border-zinc-800/80 dark:bg-zinc-950/95 backdrop-blur-xl dark:text-zinc-50";
  const logoToneClass = clientTheme
    ? clientTheme.isLight
      ? "invert"
      : "invert-0"
    : "invert dark:invert-0";

  return (
    <>
      {/* Barra do topo no celular/tablet: ocupa o próprio espaço, sem cobrir a página */}
      <header
        style={themeStyle}
        className={cn(
          "flex h-14 shrink-0 items-center gap-3 border-b px-3 lg:hidden",
          themeClass
        )}
      >
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={openDrawer}
          aria-label="Abrir menu"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          className={cn(
            "h-9 w-9",
            clientTheme &&
              "border-[var(--sb-border)] bg-[var(--sb-surface-bg)] hover:bg-[var(--sb-hover-bg)] hover:text-[var(--sb-fg)] dark:border-[var(--sb-border)] dark:bg-[var(--sb-surface-bg)] dark:hover:bg-[var(--sb-hover-bg)] dark:hover:text-[var(--sb-fg)]"
          )}
        >
          <Menu className="h-5 w-5" />
        </Button>
        <Link href="/home" className="flex items-center rounded-lg py-1">
          <Image
            src="/logos/AESIR_complete.png"
            alt="AESIR"
            width={154}
            height={38}
            className={cn("h-7 w-auto object-contain", logoToneClass)}
          />
        </Link>
      </header>

      <SidebarFrame
        isDrawer={isDrawer}
        drawerOpen={drawerOpen}
        onDrawerOpenChange={setDrawerOpen}
        pinned={effectivePinned}
        expanded={isExpanded}
        style={themeStyle}
        className={cn(
          themeClass,
          !isDrawer &&
            !isPinned &&
            isHovered &&
            "shadow-2xl shadow-black/25 dark:shadow-black/70 ring-1 ring-black/10 dark:ring-white/10"
        )}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          if (!isPinned) {
            setUserMenuOpen(false);
            setNotifMenuOpen(false);
          }
        }}
      >
        {/* TOPO: Logo (AESIR.png retraído / AESIR_complete.png expandido) + Botão de Fixar */}
        <div
          suppressHydrationWarning
          className={cn(
            "flex h-16 items-center justify-between border-b px-3.5",
            clientTheme
              ? "border-[var(--sb-border)]"
              : "border-zinc-200/80 dark:border-zinc-800/80"
          )}
        >
          <Link
            href="/home"
            className={cn(
              "flex items-center overflow-hidden rounded-lg py-1 transition-all",
              !isExpanded && "mx-auto justify-center"
            )}
          >
            {isExpanded ? (
              <motion.div
                key="logo-complete"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2 }}
                className="flex items-center"
              >
                <Image
                  src="/logos/AESIR_complete.png"
                  alt="AESIR"
                  width={154}
                  height={38}
                  priority
                  className={cn("h-8 w-auto object-contain transition-all", logoToneClass)}
                />
              </motion.div>
            ) : (
              <motion.div
                key="logo-compact"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
                className="flex items-center justify-center"
              >
                <Image
                  src="/logos/AESIR.png"
                  alt="AESIR"
                  width={36}
                  height={36}
                  priority
                  className={cn("h-8 w-8 object-contain transition-all", logoToneClass)}
                />
              </motion.div>
            )}
          </Link>

          {/* Na gaveta não há o que fixar: o botão do canto fecha o menu */}
          {isDrawer && (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              title="Fechar menu"
              aria-label="Fechar menu"
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer",
                clientTheme
                  ? "border-[var(--sb-border)] bg-[var(--sb-surface-bg)] text-[var(--sb-fg)] hover:bg-[var(--sb-hover-bg)]"
                  : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
              )}
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {/* Botão de fixar a sidebar exibido apenas quando a sidebar estiver aberta */}
          <AnimatePresence initial={false}>
            {isExpanded && !isDrawer && (
              <motion.button
                key="pin-button"
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.15 }}
                onClick={togglePin}
                title={
                  isPinned
                    ? "Desafixar barra lateral (modo sobreposição)"
                    : "Fixar barra lateral na tela"
                }
                aria-label={
                  isPinned ? "Desafixar barra lateral" : "Fixar barra lateral"
                }
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer",
                  isPinned
                    ? clientTheme
                      ? "border-[var(--sb-border-strong)] bg-[var(--sb-active-bg)] text-[var(--sb-fg)] hover:bg-[var(--sb-hover-bg)]"
                      : "border-zinc-300 bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    : clientTheme
                      ? "border-transparent text-[var(--sb-muted-fg)] hover:bg-[var(--sb-hover-bg)] hover:text-[var(--sb-fg)]"
                      : "border-transparent text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-500 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-200"
                )}
              >
                {isPinned ? (
                  <Pin className="h-4 w-4" />
                ) : (
                  <PinOff className="h-4 w-4" />
                )}
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {/* MEIO: Itens de Navegação vindos de src/constants/sidebar-menu.jsx */}
        <div suppressHydrationWarning className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-4">
          <AnimatePresence mode="wait" initial={false}>
            {!activeCategory ? (
              <motion.div
                key="sidebar-level-0"
                initial={{ opacity: 0, x: -24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18, ease: "easeInOut" }}
                className="space-y-1.5"
              >
                {isExpanded && (
                  <div
                    suppressHydrationWarning
                    className={cn(
                      "px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap",
                      clientTheme
                        ? "text-[var(--sb-muted-fg)]"
                        : "text-zinc-400 dark:text-zinc-500"
                    )}
                  >
                    Módulos do Sistema
                  </div>
                )}

                <nav className="space-y-1" aria-label="Menu principal">
                  {menuItems.map((item) => {
                    const Icon = item.icon;
                    const hasChildren = Array.isArray(item.children) && item.children.length > 0;
                    const isActive = isItemActive(item, pathname);

                    if (hasChildren) {
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveCategoryId(item.id)}
                          title={!isExpanded ? item.label : undefined}
                          className={cn(
                            "group relative flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-sm font-medium transition-all duration-150 cursor-pointer",
                            !isExpanded && "justify-center px-0",
                            isActive
                              ? clientTheme
                                ? "bg-[var(--sb-active-bg)] border-[var(--sb-border)] text-[var(--sb-fg)]"
                                : "bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800/80 dark:text-zinc-50"
                              : clientTheme
                                ? "text-[var(--sb-muted-fg)] hover:bg-[var(--sb-hover-bg)] hover:text-[var(--sb-fg)]"
                                : cn(
                                    "text-zinc-600 dark:text-zinc-400",
                                    item.hoverClass
                                  )
                          )}
                        >
                          <Icon
                            className={cn(
                              "h-5 w-5 shrink-0 transition-transform duration-150 group-hover:scale-105",
                              clientTheme ? "text-current" : item.iconColorClass
                            )}
                          />

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.span
                                initial={{ opacity: 0, width: 0 }}
                                animate={{ opacity: 1, width: "auto" }}
                                exit={{ opacity: 0, width: 0 }}
                                transition={{ duration: 0.18 }}
                                className="flex-1 text-left whitespace-nowrap overflow-hidden truncate"
                              >
                                {item.label}
                              </motion.span>
                            )}
                          </AnimatePresence>

                          {isExpanded && (
                            <ChevronRight
                              className={cn(
                                "h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5",
                                clientTheme
                                  ? "text-[var(--sb-muted-fg)]"
                                  : "text-zinc-400"
                              )}
                            />
                          )}
                        </button>
                      );
                    }

                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        title={!isExpanded ? item.label : undefined}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                          !isExpanded && "justify-center px-0",
                          isActive
                            ? clientTheme
                              ? "bg-[var(--sb-solid-bg)] text-[var(--sb-solid-fg)] shadow-xs"
                              : item.activeClass
                            : clientTheme
                              ? "text-[var(--sb-muted-fg)] border border-transparent hover:bg-[var(--sb-hover-bg)] hover:text-[var(--sb-fg)]"
                              : cn(
                                  "text-zinc-600 dark:text-zinc-400 border border-transparent",
                                  item.hoverClass
                                )
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-5 w-5 shrink-0 transition-transform duration-150 group-hover:scale-105",
                            clientTheme
                              ? "text-current"
                              : isActive
                                ? item.id === "home"
                                  ? "text-current"
                                  : item.iconColorClass
                                : item.iconColorClass
                          )}
                        />

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.span
                              initial={{ opacity: 0, width: 0 }}
                              animate={{ opacity: 1, width: "auto" }}
                              exit={{ opacity: 0, width: 0 }}
                              transition={{ duration: 0.18 }}
                              className="flex-1 whitespace-nowrap overflow-hidden truncate"
                            >
                              {item.label}
                            </motion.span>
                          )}
                        </AnimatePresence>

                        {isExpanded && item.id !== "home" && (
                          <span
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full transition-opacity",
                              clientTheme ? "bg-current" : item.dotClass,
                              isActive
                                ? "opacity-100"
                                : "opacity-40 group-hover:opacity-90"
                            )}
                          />
                        )}
                      </Link>
                    );
                  })}
                </nav>
              </motion.div>
            ) : (
              <motion.div
                key={`sidebar-category-${activeCategory.id}`}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                transition={{ duration: 0.18, ease: "easeInOut" }}
                className="space-y-2"
              >
                <button
                  type="button"
                  onClick={() => setActiveCategoryId(null)}
                  title={!isExpanded ? "Voltar aos módulos" : undefined}
                  className={cn(
                    "group flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer",
                    clientTheme
                      ? "border-[var(--sb-border)] bg-[var(--sb-surface-bg)] text-[var(--sb-fg)] hover:bg-[var(--sb-hover-bg)]"
                      : "border-zinc-200/80 bg-zinc-100/70 text-zinc-700 hover:bg-zinc-200/80 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50",
                    !isExpanded && "justify-center px-0"
                  )}
                >
                  <ArrowLeft className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5" />
                  {isExpanded && (
                    <span className="truncate">Voltar aos módulos</span>
                  )}
                </button>

                {isExpanded && (
                  <div className="flex items-center gap-2 px-2.5 pt-1 pb-0.5">
                    {activeCategory.icon && (
                      <activeCategory.icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          clientTheme
                            ? "text-[var(--sb-fg)]"
                            : activeCategory.iconColorClass
                        )}
                      />
                    )}
                    <span
                      className={cn(
                        "text-[11px] font-semibold uppercase tracking-wider truncate",
                        clientTheme
                          ? "text-[var(--sb-muted-fg)]"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    >
                      {activeCategory.label}
                    </span>
                  </div>
                )}

                <hr
                  className={cn(
                    "mb-4",
                    clientTheme && "border-[var(--sb-border)]"
                  )}
                />

                <nav className="space-y-1" aria-label={`Submenu ${activeCategory.label}`}>
                  {activeCategory.children.map((sub) => (
                    <SidebarSubmenuItem
                      key={sub.id}
                      item={sub}
                      pathname={pathname}
                      isExpanded={isExpanded}
                      openGroups={openGroups}
                      toggleGroup={toggleGroup}
                      clientTheme={clientTheme}
                      depth={1}
                    />
                  ))}
                </nav>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* RODAPÉ: Guia da página + Alterador de tema + Card do Usuário com Tooltip para cima */}
        <div
          suppressHydrationWarning
          className={cn(
            "border-t p-3 space-y-2",
            clientTheme
              ? "border-[var(--sb-border)]"
              : "border-zinc-200/80 dark:border-zinc-800/80"
          )}
        >
          {/* Botão fixo de Tour Guiado (driver.js) + Botão de Notificações ao lado */}
          <div
            ref={notifMenuRef}
            className={cn(
              "relative flex items-center gap-1.5",
              !isExpanded && "flex-col gap-1.5"
            )}
          >
            <button
              type="button"
              onClick={handleToggleTour}
              title={
                isTourActive
                  ? "Fechar guia desta página"
                  : "Iniciar tour guiado desta página"
              }
              aria-label={
                isTourActive
                  ? "Fechar guia desta página"
                  : "Iniciar tour guiado desta página"
              }
              className={cn(
                "group flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                isExpanded ? "flex-1 min-w-0" : "mx-auto h-8 w-8 justify-center px-0 py-0",
                isTourActive
                  ? clientTheme
                    ? "border-[var(--sb-border-strong)] bg-[var(--sb-solid-bg)] text-[var(--sb-solid-fg)] shadow-xs"
                    : "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                  : clientTheme
                    ? "border-[var(--sb-border)] bg-[var(--sb-surface-bg)] text-[var(--sb-fg)] hover:border-[var(--sb-border-strong)] hover:bg-[var(--sb-hover-bg)]"
                    : "border-zinc-200/90 bg-zinc-50/90 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
              )}
            >
              <Compass
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform duration-200 group-hover:rotate-12",
                  !isTourActive &&
                    !clientTheme &&
                    "text-emerald-600 dark:text-emerald-400"
                )}
              />
              {isExpanded && (
                <span className="flex-1 text-left truncate">
                  {isTourActive ? "Fechar guia" : "Guia da página"}
                </span>
              )}
            </button>

            {canAccessTickets && (
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  setNotifMenuOpen((prev) => !prev);
                }}
                aria-expanded={notifMenuOpen}
                aria-haspopup="menu"
                title={
                  ticketsNotifEnabled
                    ? "Notificações (Tickets: ativadas)"
                    : "Notificações (Tickets: desativadas)"
                }
                aria-label="Configurar notificações"
                className={cn(
                  "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer",
                  !isExpanded && "mx-auto",
                  notifMenuOpen
                    ? clientTheme
                      ? "border-[var(--sb-border-strong)] bg-[var(--sb-solid-bg)] text-[var(--sb-solid-fg)] shadow-xs"
                      : "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                    : clientTheme
                      ? "border-[var(--sb-border)] bg-[var(--sb-surface-bg)] text-[var(--sb-fg)] hover:border-[var(--sb-border-strong)] hover:bg-[var(--sb-hover-bg)]"
                      : "border-zinc-200/90 bg-zinc-50/90 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
                )}
              >
                {ticketsNotifEnabled ? (
                  <Bell
                    className={cn(
                      "h-4 w-4",
                      clientTheme || notifMenuOpen
                        ? "text-current"
                        : "text-emerald-600 dark:text-emerald-400"
                    )}
                  />
                ) : (
                  <BellOff
                    className={cn(
                      "h-4 w-4",
                      notifMenuOpen
                        ? "text-current"
                        : clientTheme
                          ? "text-[var(--sb-muted-fg)]"
                          : "text-zinc-400 dark:text-zinc-500"
                    )}
                  />
                )}
                {ticketsNotifEnabled && !notifMenuOpen && (
                  <span
                    className={cn(
                      "absolute h-1.5 w-1.5 rounded-full",
                      clientTheme
                        ? "top-1.5 right-1.5 bg-current"
                        : "top-1 right-1 bg-emerald-500 ring-1 ring-white dark:ring-zinc-950"
                    )}
                  />
                )}
              </button>
            )}

            <AnimatePresence>
              {canAccessTickets && notifMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  role="menu"
                  aria-label="Notificações"
                  className={cn(
                    "absolute bottom-full mb-2 z-50 rounded-xl border border-zinc-200 bg-white p-2 text-zinc-900 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50",
                    !isExpanded ? "left-0 w-56" : "left-0 right-0"
                  )}
                >
                  <div className="border-b border-zinc-200/70 px-2 pb-1.5 mb-1.5 dark:border-zinc-800/70">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Notificações
                    </p>
                  </div>

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={ticketsNotifEnabled}
                    disabled={savingNotif}
                    onClick={handleToggleTicketsNotif}
                    className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2 py-2 text-left text-xs font-medium transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Ticket
                        className={cn(
                          "h-4 w-4 shrink-0",
                          ticketsNotifEnabled
                            ? "text-emerald-500"
                            : "text-zinc-400"
                        )}
                      />
                      <div className="min-w-0">
                        <span className="block font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          Tickets
                        </span>
                        <span className="block text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                          {ticketsNotifEnabled
                            ? "Alertas ativados"
                            : "Alertas desativados"}
                        </span>
                      </div>
                    </div>

                    {savingNotif ? (
                      <Loader2 className="h-4 w-4 animate-spin text-zinc-400 shrink-0" />
                    ) : (
                      <span
                        className={cn(
                          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors",
                          ticketsNotifEnabled
                            ? "border-emerald-500 bg-emerald-500"
                            : "border-zinc-300 bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800"
                        )}
                      >
                        <span
                          className={cn(
                            "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform",
                            ticketsNotifEnabled
                              ? "translate-x-4"
                              : "translate-x-0.5"
                          )}
                        />
                      </span>
                    )}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Alterador de Tema rápido */}
          <div
            className={cn(
              "flex items-center justify-between rounded-lg px-2 py-1",
              !isExpanded && "justify-center px-0"
            )}
          >
            {isExpanded && (
              <span
                className={cn(
                  "text-xs font-medium whitespace-nowrap",
                  clientTheme
                    ? "text-[var(--sb-muted-fg)]"
                    : "text-zinc-500 dark:text-zinc-400"
                )}
              >
                Aparência
              </span>
            )}
            <ThemeToggle
              className={cn(
                "h-8 w-8",
                clientTheme &&
                  "border-[var(--sb-border)] bg-[var(--sb-surface-bg)] hover:bg-[var(--sb-hover-bg)]"
              )}
            />
          </div>

          {/* Tooltip / Popover aberto para cima diretamente acima do Card do Usuário */}
          <div ref={userMenuRef} className="relative">
          <AnimatePresence>
            {userMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                role="menu"
                aria-orientation="vertical"
                className={cn(
                  "absolute bottom-full mb-2 z-50 rounded-xl border border-zinc-200 bg-white p-1.5 text-zinc-900 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50",
                  !isExpanded ? "left-0 w-56" : "left-0 right-0"
                )}
              >
                {/* Cabeçalho interno do tooltip */}
                <div className="border-b border-zinc-200/70 px-3 py-2 dark:border-zinc-800/70">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {user.name}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {user.role}
                  </p>
                  {user.clienteNome && (
                    <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-100/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-300">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor: clientTheme?.hex || "#3b82f6",
                        }}
                      />
                      <span className="truncate">{user.clienteNome}</span>
                    </div>
                  )}
                </div>

                {/* Opções: Minha Conta, Meu Time, Sobre o Sistema */}
                <div className="py-1 space-y-0.5">
                  <Link
                    href="/conta"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                      pathname === "/conta"
                        ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
                    )}
                  >
                    <User
                      className={cn(
                        "h-4 w-4",
                        pathname === "/conta"
                          ? "text-current"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    />
                    Minha Conta
                  </Link>

                  <Link
                    href="/time"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                      pathname === "/time"
                        ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
                    )}
                  >
                    <Users
                      className={cn(
                        "h-4 w-4",
                        pathname === "/time"
                          ? "text-current"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    />
                    Meu Time
                  </Link>

                  <Link
                    href="/sobre"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                      pathname === "/sobre"
                        ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
                    )}
                  >
                    <Info
                      className={cn(
                        "h-4 w-4",
                        pathname === "/sobre"
                          ? "text-current"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    />
                    Sobre o Sistema
                  </Link>
                </div>

                {/* Separador e Botão de Logout */}
                <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800/70">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sair da Conta
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Card Completo do Usuário (Clicável) */}
          <button
            type="button"
            onClick={() => {
              setNotifMenuOpen(false);
              setUserMenuOpen((prev) => !prev);
            }}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-all cursor-pointer",
              clientTheme
                ? "border-[var(--sb-border)] bg-[var(--sb-surface-bg)] hover:border-[var(--sb-border-strong)] hover:bg-[var(--sb-hover-bg)]"
                : "border-zinc-200/80 bg-zinc-50/80 hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-900",
              !isExpanded && "justify-center p-1.5",
              userMenuOpen &&
                (clientTheme
                  ? "border-[var(--sb-border-strong)] bg-[var(--sb-active-bg)]"
                  : "border-zinc-400 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900")
            )}
          >
            {/* Foto / Avatar do Usuário */}
            <div
              className={cn(
                "relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border text-xs font-bold",
                clientTheme
                  ? "border-[var(--sb-border-strong)] bg-[var(--sb-active-bg)] text-[var(--sb-fg)]"
                  : "border-zinc-300 bg-zinc-200 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              )}
            >
              {effectiveAvatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={effectiveAvatarUrl}
                  alt={user.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{getInitials(user.name)}</span>
              )}
              <span className="absolute right-0.5 bottom-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-1 ring-white dark:ring-zinc-900" />
            </div>

            {/* Nome e Cargo */}
            <AnimatePresence initial={false}>
              {isExpanded && (
                <motion.div
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: "auto" }}
                  exit={{ opacity: 0, width: 0 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-1 items-center justify-between overflow-hidden"
                >
                  <div className="flex flex-col truncate pr-1">
                    <span
                      className={cn(
                        "truncate text-xs font-semibold",
                        clientTheme
                          ? "text-[var(--sb-fg)]"
                          : "text-zinc-900 dark:text-zinc-100"
                      )}
                    >
                      {user.name}
                    </span>
                    <span
                      className={cn(
                        "truncate text-[11px]",
                        clientTheme
                          ? "text-[var(--sb-muted-fg)]"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    >
                      {user.role}
                    </span>
                  </div>
                  <ChevronsUpDown
                    className={cn(
                      "h-4 w-4 shrink-0",
                      clientTheme
                        ? "text-[var(--sb-muted-fg)]"
                        : "text-zinc-400 dark:text-zinc-500"
                    )}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </button>
          </div>
        </div>
      </SidebarFrame>
    </>
  );
}
