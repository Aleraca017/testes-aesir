"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import {
  Check,
  CheckCheck,
  Headset,
  Inbox,
  Phone,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  formatChatListTime,
  formatPhoneDisplay,
  getInitials,
  getStatusMeta,
} from "./octadesk-utils";

const FILTER_TABS = [
  { id: "active", label: "Ativas" },
  { id: "closed", label: "Encerradas" },
  { id: "all", label: "Todas" },
];

function ChatRowSkeleton() {
  return (
    <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 dark:border-zinc-800/70 dark:bg-zinc-900/40 animate-pulse space-y-2.5">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />
        <div className="flex-1 space-y-1.5 min-w-0">
          <div className="h-3.5 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-3 w-1/2 rounded bg-zinc-200/80 dark:bg-zinc-800/80" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-5 w-24 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-5 w-20 rounded-full bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}

export function ChatListPanel({
  chats,
  loading,
  selectedChatId,
  onSelectChat,
  searchQuery,
  onSearchChange,
  filterTab,
  onFilterTabChange,
  updatedChatIds,
  lastMessageByChatId,
}) {
  const counts = useMemo(() => {
    let active = 0;
    let closed = 0;

    for (const chat of chats) {
      const meta = getStatusMeta(chat.status);
      if (meta.category === "closed") {
        closed += 1;
      } else {
        // Novas (sem agente) e em atendimento aparecem juntas em "Ativas"
        active += 1;
      }
    }

    return {
      active,
      closed,
      all: chats.length,
    };
  }, [chats]);

  const filteredChats = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("pt-BR");
    const digitsQuery = query.replace(/\D/g, "");

    return chats.filter((chat) => {
      if (filterTab === "active") {
        const meta = getStatusMeta(chat.status);
        if (meta.category === "closed") return false;
      }
      if (filterTab === "closed") {
        const meta = getStatusMeta(chat.status);
        if (meta.category !== "closed") return false;
      }

      if (!query) return true;

      const name = String(chat.contact?.name || "").toLocaleLowerCase("pt-BR");
      const phone = String(chat.contact?.number || "").toLocaleLowerCase("pt-BR");
      const phoneDigits = phone.replace(/\D/g, "");
      const agent = String(chat.agent?.nome || "nova mensagem").toLocaleLowerCase(
        "pt-BR"
      );
      const statusMeta = getStatusMeta(chat.status);
      const statusText = `${chat.status || ""} ${statusMeta.label}`.toLocaleLowerCase(
        "pt-BR"
      );

      if (name.includes(query)) return true;
      if (phone.includes(query)) return true;
      if (digitsQuery && phoneDigits.includes(digitsQuery)) return true;
      if (agent.includes(query)) return true;
      if (statusText.includes(query)) return true;

      return false;
    });
  }, [chats, filterTab, searchQuery]);

  return (
    <aside
      aria-label="Lista de conversas do Octadesk"
      className="flex h-full min-h-0 flex-col bg-zinc-50/70 dark:bg-zinc-950/80"
    >
      {/* Busca e filtros */}
      <div className="space-y-2.5 border-b border-zinc-200 p-3 dark:border-zinc-800/90">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar nome, telefone ou agente..."
            aria-label="Buscar conversas"
            className="h-9 pl-9 pr-8 text-xs bg-white dark:bg-zinc-900/80 border-zinc-200 dark:border-zinc-800 focus-visible:ring-blue-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Filtrar conversas"
          className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900"
        >
          {FILTER_TABS.map((tab) => {
            const active = filterTab === tab.id;
            const count = counts[tab.id] || 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterTabChange(tab.id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-blue-600 text-white shadow-xs dark:bg-blue-600"
                    : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                )}
              >
                <span className="truncate">{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-zinc-300/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista rolável */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
        {loading && chats.length === 0 ? (
          <div className="space-y-2">
            <ChatRowSkeleton />
            <ChatRowSkeleton />
            <ChatRowSkeleton />
            <ChatRowSkeleton />
            <ChatRowSkeleton />
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Inbox className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {chats.length === 0
                ? "Nenhuma conversa encontrada"
                : "Nenhum resultado para o filtro"}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 max-w-[240px]">
              {chats.length === 0
                ? "As conversas ativas do Octadesk aparecerão aqui automaticamente."
                : "Tente limpar a busca ou alternar a aba de status acima."}
            </p>
          </div>
        ) : (
          filteredChats.map((chat) => {
            const isSelected = chat.id === selectedChatId;
            const hasAgent = Boolean(chat.agent?.nome);
            const statusMeta = getStatusMeta(chat.status);
            const hasNewActivity =
              !isSelected && updatedChatIds?.has(chat.id);
            const formattedPhone = formatPhoneDisplay(chat.contact?.number);
            const cachedLast = lastMessageByChatId?.[chat.id] || null;
            const timeLabel = formatChatListTime(
              cachedLast?.time || chat.updatedAt
            );
            const lastPreview =
              chat.lastMessagePreview || cachedLast?.preview || "";
            const lastSenderType =
              chat.lastMessageSenderType || cachedLast?.senderType || "";
            const effectiveRead =
              hasNewActivity
                ? false
                : typeof chat.lastMessageRead === "boolean"
                  ? chat.lastMessageRead
                  : typeof cachedLast?.read === "boolean"
                    ? cachedLast.read
                    : chat.unreadCount > 0
                      ? false
                      : null;
            const isUnread = effectiveRead === false;
            const isFromAgent =
              lastSenderType === "agent" || lastSenderType === "user";

            return (
              <motion.button
                key={chat.id}
                type="button"
                layout="position"
                onClick={() => onSelectChat(chat.id)}
                className={cn(
                  "group relative w-full rounded-xl border p-3 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                  isSelected
                    ? "border-blue-500/60 bg-blue-500/10 shadow-xs dark:border-blue-500/50 dark:bg-blue-500/15"
                    : "border-zinc-200/80 bg-white hover:border-blue-500/35 hover:bg-blue-50/40 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:hover:border-blue-500/35 dark:hover:bg-zinc-900"
                )}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full bg-blue-600 dark:bg-blue-400"
                  />
                )}

                <div className="flex items-start gap-2.5">
                  {/* Avatar com iniciais */}
                  <div className="relative shrink-0">
                    <div
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold tracking-tight border",
                        isSelected
                          ? "border-blue-500/40 bg-blue-600 text-white"
                          : !hasAgent
                            ? "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                      )}
                    >
                      {getInitials(chat.contact?.name)}
                    </div>
                    {hasNewActivity && (
                      <span
                        title="Nova atividade nesta conversa"
                        className="absolute -right-0.5 -top-0.5 flex h-3 w-3"
                      >
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
                        <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-white bg-blue-600 dark:border-zinc-950" />
                      </span>
                    )}
                  </div>

                  {/* Nome, telefone e horário */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Tooltip
                        content={chat.contact?.name || "Contato sem nome"}
                        onlyWhenTruncated
                        hideFromScreenReader
                        className="min-w-0 flex-1"
                      >
                        <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {chat.contact?.name || "Contato sem nome"}
                        </p>
                      </Tooltip>

                      {timeLabel && (
                        <span className="shrink-0 text-[10px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                          {timeLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <Phone className="h-3 w-3 shrink-0 text-blue-500/80" />
                      <span className="truncate font-mono text-[11px]">
                        {formattedPhone || "Sem telefone"}
                      </span>
                    </div>

                    {/* Última mensagem + indicador de lida / não lida */}
                    {(lastPreview || effectiveRead !== null) && (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          {effectiveRead === true ? (
                            <CheckCheck
                              aria-label="Mensagem lida"
                              className="h-3.5 w-3.5 shrink-0 text-blue-500 dark:text-blue-400"
                            />
                          ) : effectiveRead === false ? (
                            <Check
                              aria-label="Mensagem não lida"
                              className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500"
                            />
                          ) : null}

                          <p
                            className={cn(
                              "truncate text-[11.5px]",
                              isUnread
                                ? "font-semibold text-zinc-900 dark:text-zinc-100"
                                : "text-zinc-500 dark:text-zinc-400"
                            )}
                          >
                            {isFromAgent && lastPreview ? (
                              <span className="text-zinc-400 dark:text-zinc-500 font-normal">
                                Você:{" "}
                              </span>
                            ) : null}
                            {lastPreview || "Sem mensagens recentes"}
                          </p>
                        </div>

                        {effectiveRead === false ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-blue-500/35 bg-blue-600/15 px-1.5 py-0.2 text-[9px] font-bold text-blue-700 dark:border-blue-400/35 dark:bg-blue-500/20 dark:text-blue-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                            {chat.unreadCount > 0
                              ? `Não lida (${chat.unreadCount})`
                              : "Não lida"}
                          </span>
                        ) : effectiveRead === true ? (
                          <span className="shrink-0 text-[10px] font-medium text-blue-600/80 dark:text-blue-400/80">
                            Lida
                          </span>
                        ) : null}
                      </div>
                    )}

                    {/* Badges obrigatórios: Agente (ou "Nova mensagem") + Status */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {hasAgent ? (
                        <span className="inline-flex max-w-[165px] items-center gap-1 rounded-full border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-300">
                          <Headset className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{chat.agent.nome}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-300">
                          <Sparkles className="h-2.5 w-2.5 shrink-0" />
                          Nova mensagem
                        </span>
                      )}

                      <span
                        title={
                          statusMeta.raw && statusMeta.raw !== statusMeta.label
                            ? `Status: ${statusMeta.raw}`
                            : undefined
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          statusMeta.badgeClass
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full shrink-0",
                            statusMeta.dotClass
                          )}
                        />
                        {statusMeta.label}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.button>
            );
          })
        )}
      </div>
    </aside>
  );
}
