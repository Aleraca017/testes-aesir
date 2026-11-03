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
} from "lucide-react";
import { SIDEBAR_MENU } from "@/constants/sidebar-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const SIDEBAR_PINNED_CACHE_KEY = "aesir_sidebar_pinned";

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
};

export function Sidebar({ user = DEFAULT_USER, allowedRoutes = null }) {
  const pathname = usePathname();
  const router = useRouter();

  // Esconde itens sem permissão (apenas UX; o bloqueio real é feito no servidor). null = tudo liberado
  const menuItems = useMemo(
    () =>
      SIDEBAR_MENU.map((item) => {
        if (allowedRoutes === null) return item;
        const children = (item.children || []).filter((sub) =>
          allowedRoutes.includes(sub.id)
        );
        if (item.children) {
          return children.length > 0 ? { ...item, children } : null;
        }
        return allowedRoutes.includes(item.id) ? item : null;
      }).filter(Boolean),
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
  const isPinned = localPinned !== null ? localPinned : isPinnedStored;
  const [isHovered, setIsHovered] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState(() => ({
    gerencia: Boolean(pathname?.startsWith?.("/gerencia")),
  }));
  const userMenuRef = useRef(null);

  // Mantém submenus abertos se a rota atual pertencer a eles
  useEffect(() => {
    menuItems.forEach((item) => {
      if (item.children?.some((sub) => pathname?.startsWith?.(sub.href))) {
        setOpenGroups((prev) => ({ ...prev, [item.id]: true }));
      }
    });
  }, [pathname, menuItems]);

  // Durante a hidratação inicial do SSR, preserva o estado estável do servidor
  const effectivePinned = isMounted ? isPinned : true;
  const isExpanded = effectivePinned || isHovered;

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

  // Fecha o tooltip/menu do usuário ao clicar fora ou pressionar ESC
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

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

  return (
    <motion.div
      initial={false}
      animate={{ width: effectivePinned ? 268 : 76 }}
      transition={{ duration: 0.25, ease: "easeInOut" }}
      className="relative h-screen shrink-0 select-none z-40"
      suppressHydrationWarning
    >
      <motion.aside
        initial={false}
        animate={{ width: isExpanded ? 268 : 76 }}
        transition={{ duration: 0.25, ease: "easeInOut" }}
        suppressHydrationWarning
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          if (!isPinned) {
            setUserMenuOpen(false);
          }
        }}
        className={cn(
          "absolute inset-y-0 left-0 flex h-screen flex-col justify-between border-r border-zinc-200 bg-white/95 text-zinc-900 dark:border-zinc-800/80 dark:bg-zinc-950/95 backdrop-blur-xl dark:text-zinc-50 transition-shadow duration-200",
          !isPinned &&
            isHovered &&
            "shadow-2xl shadow-black/25 dark:shadow-black/70 ring-1 ring-zinc-200/60 dark:ring-zinc-800/80"
        )}
      >
        {/* TOPO: Logo (AESIR.png retraído / AESIR_complete.png expandido) + Botão de Fixar */}
        <div suppressHydrationWarning className="flex h-16 items-center justify-between border-b border-zinc-200/80 px-3.5 dark:border-zinc-800/80">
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
                  className="h-8 w-auto object-contain invert dark:invert-0 transition-all"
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
                  className="h-8 w-8 object-contain invert dark:invert-0 transition-all"
                />
              </motion.div>
            )}
          </Link>

          {/* Botão de fixar a sidebar exibido apenas quando a sidebar estiver aberta */}
          <AnimatePresence initial={false}>
            {isExpanded && (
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
                    ? "border-zinc-300 bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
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
        <div suppressHydrationWarning className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-1.5">
          {isExpanded && (
            <div suppressHydrationWarning className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 whitespace-nowrap">
              Módulos do Sistema
            </div>
          )}

          <nav className="space-y-1" aria-label="Menu principal">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const hasChildren = Array.isArray(item.children) && item.children.length > 0;
              const isActive =
                pathname === item.href ||
                pathname.startsWith(`${item.href}/`) ||
                (hasChildren && item.children.some((sub) => pathname.startsWith(sub.href)));

              const isGroupOpen = Boolean(openGroups[item.id]);

              if (hasChildren) {
                return (
                  <div key={item.id} className="space-y-1 pt-2 border-t border-zinc-200/60 dark:border-zinc-800/60 mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isExpanded) {
                          router.push(item.children[0].href);
                        } else {
                          toggleGroup(item.id);
                        }
                      }}
                      title={!isExpanded ? `${item.label} > ${item.children[0].label}` : undefined}
                      className={cn(
                        "group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 cursor-pointer",
                        !isExpanded && "justify-center px-0",
                        isActive
                          ? "bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800/80 dark:text-zinc-50"
                          : cn(
                              "text-zinc-600 dark:text-zinc-400 border border-transparent",
                              item.hoverClass
                            )
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-5 w-5 shrink-0 transition-transform duration-150 group-hover:scale-105",
                          item.iconColorClass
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
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200",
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
                          className="ml-4 border-l border-zinc-200 pl-2.5 space-y-1 overflow-hidden dark:border-zinc-800"
                        >
                          {item.children.map((sub) => {
                            const SubIcon = sub.icon;
                            const isSubActive =
                              pathname === sub.href || pathname.startsWith(`${sub.href}/`);

                            return (
                              <Link
                                key={sub.id}
                                href={sub.href}
                                className={cn(
                                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                                  isSubActive
                                    ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
                                )}
                              >
                                {SubIcon && <SubIcon className="h-4 w-4 shrink-0" />}
                                <span className="truncate">{sub.label}</span>
                              </Link>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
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
                      ? item.activeClass
                      : cn(
                          "text-zinc-600 dark:text-zinc-400 border border-transparent",
                          item.hoverClass
                        )
                  )}
                >
                  <Icon
                    className={cn(
                      "h-5 w-5 shrink-0 transition-transform duration-150 group-hover:scale-105",
                      isActive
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
                        item.dotClass,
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
        </div>

        {/* RODAPÉ: Alterador de tema + Card do Usuário com Tooltip para cima */}
        <div
          ref={userMenuRef}
          suppressHydrationWarning
          className="relative border-t border-zinc-200/80 p-3 dark:border-zinc-800/80 space-y-2"
        >
          {/* Alterador de Tema rápido */}
          <div
            className={cn(
              "flex items-center justify-between rounded-lg px-2 py-1",
              !isExpanded && "justify-center px-0"
            )}
          >
            {isExpanded && (
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                Aparência
              </span>
            )}
            <ThemeToggle className="h-8 w-8" />
          </div>

          {/* Tooltip / Popover aberto para cima quando clicamos no Card Completo */}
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
                  !isExpanded ? "left-3 w-56" : "left-3 right-3"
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
                </div>

                {/* Opções: Minha Conta, Meu Time, Sobre o Sistema */}
                <div className="py-1 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      toast.info("Minha Conta", {
                        description: "Configurações de perfil em breve.",
                      });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
                  >
                    <User className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                    Minha Conta
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      toast.info("Meu Time", {
                        description: "Gestão de equipe e permissões em breve.",
                      });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
                  >
                    <Users className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                    Meu Time
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      toast.info("Sobre o Sistema AESIR", {
                        description:
                          "AESIR v0.1 • Desenvolvido por Odeen company.",
                      });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
                  >
                    <Info className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                    Sobre o Sistema
                  </button>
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
            onClick={() => setUserMenuOpen((prev) => !prev)}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-2 text-left transition-all hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-900 cursor-pointer",
              !isExpanded && "justify-center p-1.5",
              userMenuOpen &&
                "border-zinc-400 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900"
            )}
          >
            {/* Foto / Avatar do Usuário */}
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-300 bg-zinc-200 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
              {user.avatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatarUrl}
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
                    <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {user.name}
                    </span>
                    <span className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                      {user.role}
                    </span>
                  </div>
                  <ChevronsUpDown className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
                </motion.div>
              )}
            </AnimatePresence>
          </button>
        </div>
      </motion.aside>
    </motion.div>
  );
}
