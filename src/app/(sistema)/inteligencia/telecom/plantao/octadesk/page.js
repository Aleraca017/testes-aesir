"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertTriangle,
  BellOff,
  BellRing,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { ChatListPanel } from "@/components/inteligencia/telecom/octadesk/chat-list-panel";
import { ChatConversationPanel } from "@/components/inteligencia/telecom/octadesk/chat-conversation-panel";
import {
  formatMessageTime,
  getStatusMeta,
  stripInlineHtmlToText,
} from "@/components/inteligencia/telecom/octadesk/octadesk-utils";
import {
  detectIncomingOctadeskChats,
  getBrowserNotificationPermission,
  playOctadeskNotificationSound,
  requestBrowserNotificationPermission,
  showWindowsOctadeskNotification,
} from "@/lib/octadesk-notifications";

const API_BASE = "/api/inteligencia/telecom/plantao/octadesk";
const API_CHATS = `${API_BASE}/chats`;
const API_STREAM = `${API_BASE}/stream`;
const SYNC_INTERVAL_MS = 3000;
const BACKGROUND_SYNC_INTERVAL_MS = 8000;

function extractLastMessageSummary(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  const last = messages[messages.length - 1];
  if (!last) return null;
  const body = stripInlineHtmlToText(last.body || "");
  const hasAtt = Array.isArray(last.attachments) && last.attachments.length > 0;
  const preview = body || (hasAtt ? "[Anexo]" : "");
  const isRead =
    last.status === "read" || Boolean(last.readAt)
      ? true
      : last.status
        ? false
        : null;
  return {
    preview,
    time: last.time || null,
    senderType: last.sentBy?.type || "",
    read: isRead,
  };
}

export default function OctadeskPlantaoPage() {
  const { apiFetch } = useApiAuth();

  const [chats, setChats] = useState([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [chatsError, setChatsError] = useState("");

  const [selectedChatId, setSelectedChatId] = useState("");
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const [closingChat, setClosingChat] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState("active");
  const [updatedChatIds, setUpdatedChatIds] = useState(() => new Set());
  const [lastMessageByChatId, setLastMessageByChatId] = useState({});

  // Estado de sincronização em tempo real (SSE a cada 3s + fallback polling)
  const [syncStatus, setSyncStatus] = useState("connecting"); // "live" | "polling" | "connecting" | "error"
  const [lastSyncAt, setLastSyncAt] = useState("");
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [browserNotifPermission, setBrowserNotifPermission] =
    useState("default");
  const [isTabVisible, setIsTabVisible] = useState(true);

  const chatsFingerprintRef = useRef("");
  const messagesFingerprintRef = useRef("");
  const selectedChatIdRef = useRef("");
  const notificationsEnabledRef = useRef(false);
  const prevChatsMapRef = useRef(new Map());
  const knownMessageIdsRef = useRef(new Set());
  const messagesInitializedForChatRef = useRef("");
  const pendingDeepLinkChatIdRef = useRef("");
  const messagesAbortRef = useRef(null);

  useEffect(() => {
    selectedChatIdRef.current = selectedChatId;
  }, [selectedChatId]);

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
  }, [notificationsEnabled]);

  // Lê deep-link opcional ?chatId=... (ex.: clique na notificação do Windows)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const linkedId = (params.get("chatId") || "").trim();
    if (linkedId) {
      pendingDeepLinkChatIdRef.current = linkedId;
    }
  }, []);

  // Monitora visibilidade da aba e permissão de notificações do navegador/Windows
  useEffect(() => {
    const syncBrowserState = () => {
      setIsTabVisible(document.visibilityState === "visible");
      setBrowserNotifPermission(getBrowserNotificationPermission());
    };
    const initTimer = setTimeout(syncBrowserState, 0);
    document.addEventListener("visibilitychange", syncBrowserState);
    window.addEventListener("focus", syncBrowserState);
    return () => {
      clearTimeout(initTimer);
      document.removeEventListener("visibilitychange", syncBrowserState);
      window.removeEventListener("focus", syncBrowserState);
    };
  }, []);

  const selectChatByIdRef = useRef(null);

  const applyIncomingChats = useCallback(
    (nextChats, serverTime, isLiveEvent = false) => {
      if (!Array.isArray(nextChats)) return;

      if (isLiveEvent && prevChatsMapRef.current.size > 0) {
        const incomingEvents = detectIncomingOctadeskChats(
          prevChatsMapRef.current,
          nextChats
        );

        const unselectedChangedIds = incomingEvents
          .filter((ev) => ev.chat.id !== selectedChatIdRef.current)
          .map((ev) => ev.chat.id);

        if (unselectedChangedIds.length > 0) {
          setUpdatedChatIds((prev) => {
            const next = new Set(prev);
            for (const id of unselectedChangedIds) next.add(id);
            return next;
          });
        }

        if (incomingEvents.length > 0) {
          const isPageBackground =
            typeof document !== "undefined" &&
            (document.visibilityState !== "visible" || !document.hasFocus());

          const eventsToAlert = isPageBackground
            ? incomingEvents
            : incomingEvents.filter(
                (ev) => ev.chat.id !== selectedChatIdRef.current
              );

          if (eventsToAlert.length > 0) {
            playOctadeskNotificationSound();

            const primary = eventsToAlert[0];
            const extraCount = eventsToAlert.length - 1;
            const title =
              extraCount > 0
                ? `Octadesk: ${primary.contactName} (+${extraCount})`
                : `Octadesk • ${primary.contactName}`;

            // Só dispara notificação nativa no Windows quando a chave notificacoes.octadesk = true estiver ativa
            if (notificationsEnabledRef.current) {
              showWindowsOctadeskNotification({
                title,
                body: primary.preview,
                tag: `octadesk-chat-${primary.chat.id}`,
                dedupeKey: primary.dedupeKey,
                onClick: () => {
                  selectChatByIdRef.current?.(primary.chat.id);
                },
              });
            }

            if (primary.chat.id !== selectedChatIdRef.current) {
              toast.info(title, {
                description: primary.preview,
                action: {
                  label: "Abrir",
                  onClick: () => selectChatByIdRef.current?.(primary.chat.id),
                },
              });
            }
          }
        }
      }

      const nextMap = new Map();
      for (const chat of nextChats) {
        nextMap.set(chat.id, chat);
      }
      prevChatsMapRef.current = nextMap;

      setChats(nextChats);
      setChatsError("");
      if (serverTime) setLastSyncAt(serverTime);

      if (pendingDeepLinkChatIdRef.current) {
        const linkedId = pendingDeepLinkChatIdRef.current;
        if (nextMap.has(linkedId)) {
          pendingDeepLinkChatIdRef.current = "";
          selectChatByIdRef.current?.(linkedId);
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.delete("chatId");
            window.history.replaceState({}, "", url.toString());
          }
        }
      }
    },
    []
  );

  const loadChats = useCallback(
    async ({ force = false, silent = false } = {}) => {
      if (!silent) setLoadingChats(true);
      try {
        const params = new URLSearchParams();
        if (force) params.set("force", "1");
        if (!force && chatsFingerprintRef.current) {
          params.set("fingerprint", chatsFingerprintRef.current);
        }
        const query = params.toString();
        const url = query ? `${API_CHATS}?${query}` : API_CHATS;

        const response = await apiFetch(url, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          const msg =
            data?.error || "Não foi possível carregar as conversas do Octadesk.";
          setChatsError(msg);
          if (!silent) {
            toast.error("Erro ao consultar Octadesk", { description: msg });
          }
          return false;
        }

        if (typeof data?.notificationsEnabled === "boolean") {
          setNotificationsEnabled(data.notificationsEnabled);
        }

        if (data?.fingerprint) {
          chatsFingerprintRef.current = data.fingerprint;
        }

        if (!data?.unchanged && Array.isArray(data?.chats)) {
          applyIncomingChats(data.chats, data.serverTime, silent);
        } else if (data?.serverTime) {
          setLastSyncAt(data.serverTime);
        }

        return true;
      } catch {
        const msg = "Falha de conexão ao consultar conversas do Octadesk.";
        setChatsError(msg);
        if (!silent) toast.error(msg);
        return false;
      } finally {
        if (!silent) setLoadingChats(false);
      }
    },
    [apiFetch, applyIncomingChats]
  );

  const loadMessages = useCallback(
    async (chatId, { force = false, silent = false } = {}) => {
      if (!chatId) return false;

      if (messagesAbortRef.current) {
        messagesAbortRef.current.abort();
      }
      const controller = new AbortController();
      messagesAbortRef.current = controller;

      if (!silent) {
        setLoadingMessages(true);
        setMessagesError("");
      }

      try {
        const params = new URLSearchParams();
        if (force) params.set("force", "1");
        if (!force && messagesFingerprintRef.current) {
          params.set("fingerprint", messagesFingerprintRef.current);
        }
        const query = params.toString();
        const url = `${API_CHATS}/${encodeURIComponent(chatId)}/messages${
          query ? `?${query}` : ""
        }`;

        const response = await apiFetch(url, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));

        if (controller.signal.aborted || selectedChatIdRef.current !== chatId) {
          return false;
        }

        if (!response.ok) {
          const msg =
            data?.error || "Não foi possível carregar as mensagens da conversa.";
          setMessagesError(msg);
          if (!silent) {
            toast.error("Erro ao carregar conversa", { description: msg });
          }
          return false;
        }

        if (data?.fingerprint) {
          messagesFingerprintRef.current = data.fingerprint;
        }

        if (!data?.unchanged && Array.isArray(data?.messages)) {
          knownMessageIdsRef.current = new Set(
            data.messages.map((m) => m?.id).filter(Boolean)
          );
          messagesInitializedForChatRef.current = chatId;
          setMessages(data.messages);
          const summary = extractLastMessageSummary(data.messages);
          if (summary) {
            setLastMessageByChatId((prev) => ({ ...prev, [chatId]: summary }));
          }
        }
        setMessagesError("");
        if (data?.serverTime) setLastSyncAt(data.serverTime);
        return true;
      } catch (err) {
        if (err?.name === "AbortError") return false;
        if (selectedChatIdRef.current === chatId) {
          const msg = "Falha de conexão ao carregar mensagens.";
          setMessagesError(msg);
          if (!silent) toast.error(msg);
        }
        return false;
      } finally {
        if (
          !silent &&
          !controller.signal.aborted &&
          selectedChatIdRef.current === chatId
        ) {
          setLoadingMessages(false);
        }
      }
    },
    [apiFetch]
  );

  // Carga inicial da lista de chats (sem setState síncrono antes do await)
  useEffect(() => {
    let isMounted = true;

    async function initialLoad() {
      try {
        const response = await apiFetch(API_CHATS, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!isMounted) return;

        if (!response.ok) {
          const msg =
            data?.error || "Não foi possível carregar as conversas do Octadesk.";
          setChatsError(msg);
          toast.error("Erro ao consultar Octadesk", { description: msg });
          return;
        }

        if (typeof data?.notificationsEnabled === "boolean") {
          setNotificationsEnabled(data.notificationsEnabled);
        }

        if (data?.fingerprint) {
          chatsFingerprintRef.current = data.fingerprint;
        }
        if (Array.isArray(data?.chats)) {
          applyIncomingChats(data.chats, data.serverTime, false);
        } else if (data?.serverTime) {
          setLastSyncAt(data.serverTime);
        }
      } catch {
        if (!isMounted) return;
        const msg = "Falha de conexão ao consultar conversas do Octadesk.";
        setChatsError(msg);
        toast.error(msg);
      } finally {
        if (isMounted) setLoadingChats(false);
      }
    }

    initialLoad();
    return () => {
      isMounted = false;
    };
  }, [apiFetch, applyIncomingChats]);

  // Ao selecionar uma conversa, limpa o estado anterior e carrega mensagens imediatamente
  const handleSelectChat = useCallback(
    (chatId) => {
      if (!chatId) return;
      setUpdatedChatIds((prev) => {
        if (!prev.has(chatId)) return prev;
        const next = new Set(prev);
        next.delete(chatId);
        return next;
      });

      if (chatId === selectedChatIdRef.current) return;

      selectedChatIdRef.current = chatId;
      messagesFingerprintRef.current = "";
      knownMessageIdsRef.current = new Set();
      messagesInitializedForChatRef.current = "";
      setSelectedChatId(chatId);
      setMessages([]);
      setMessagesError("");
      loadMessages(chatId, { force: false, silent: false });
    },
    [loadMessages]
  );

  useEffect(() => {
    selectChatByIdRef.current = handleSelectChat;
  }, [handleSelectChat]);

  const keepAliveInBackground =
    notificationsEnabled && browserNotifPermission === "granted";

  // Sincronização em tempo real via SSE autenticado (com fallback automático para polling)
  useEffect(() => {
    if (!isTabVisible && !keepAliveInBackground) {
      return undefined;
    }

    const effectiveIntervalMs = isTabVisible
      ? SYNC_INTERVAL_MS
      : BACKGROUND_SYNC_INTERVAL_MS;

    let isCancelled = false;
    let streamAbort = null;
    let reconnectTimer = null;
    let debounceTimer = null;
    let fallbackPollTimer = null;
    let consecutiveStreamFailures = 0;

    const clearTimers = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (debounceTimer) clearTimeout(debounceTimer);
      if (fallbackPollTimer) clearTimeout(fallbackPollTimer);
      reconnectTimer = null;
      debounceTimer = null;
      fallbackPollTimer = null;
    };

    const runFallbackPolling = async () => {
      if (isCancelled) return;
      setSyncStatus("polling");

      await loadChats({ force: false, silent: true });
      if (!isCancelled && selectedChatIdRef.current) {
        await loadMessages(selectedChatIdRef.current, {
          force: false,
          silent: true,
        });
      }

      if (isCancelled) return;

      // Tenta restabelecer SSE após alguns ciclos de polling fallback
      if (consecutiveStreamFailures <= 2) {
        reconnectTimer = setTimeout(connectStream, effectiveIntervalMs);
      } else {
        fallbackPollTimer = setTimeout(runFallbackPolling, effectiveIntervalMs);
      }
    };

    const connectStream = async () => {
      if (isCancelled) return;

      if (streamAbort) {
        streamAbort.abort();
      }
      streamAbort = new AbortController();
      setSyncStatus("connecting");

      try {
        const params = new URLSearchParams({
          intervalMs: String(effectiveIntervalMs),
        });
        if (selectedChatId) params.set("chatId", selectedChatId);
        if (chatsFingerprintRef.current) {
          params.set("chatsFingerprint", chatsFingerprintRef.current);
        }
        if (selectedChatId && messagesFingerprintRef.current) {
          params.set("messagesFingerprint", messagesFingerprintRef.current);
        }

        const response = await apiFetch(`${API_STREAM}?${params.toString()}`, {
          method: "GET",
          headers: { Accept: "text/event-stream" },
          cache: "no-store",
          signal: streamAbort.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`HTTP ${response.status}`);
        }

        consecutiveStreamFailures = 0;
        if (!isCancelled) setSyncStatus("live");

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (!isCancelled) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder
            .decode(value, { stream: true })
            .replace(/\r\n/g, "\n");
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() || "";

          for (const block of blocks) {
            if (!block.trim() || block.startsWith(":")) continue;

            const lines = block.split("\n");
            let eventType = "message";
            let dataStr = "";

            for (const line of lines) {
              if (line.startsWith("event:")) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataStr += line.slice(5).trim();
              }
            }

            if (!dataStr) continue;
            let parsed;
            try {
              parsed = JSON.parse(dataStr);
            } catch {
              continue;
            }

            if (eventType === "connected") {
              setSyncStatus("live");
              if (parsed.serverTime) setLastSyncAt(parsed.serverTime);
            } else if (eventType === "chats") {
              if (parsed.fingerprint) {
                chatsFingerprintRef.current = parsed.fingerprint;
              }
              if (Array.isArray(parsed.chats)) {
                applyIncomingChats(parsed.chats, parsed.serverTime, true);
              }
              setSyncStatus("live");
            } else if (eventType === "messages") {
              if (parsed.chatId && parsed.chatId === selectedChatIdRef.current) {
                if (parsed.fingerprint) {
                  messagesFingerprintRef.current = parsed.fingerprint;
                }
                if (Array.isArray(parsed.messages)) {
                  const incomingList = parsed.messages;
                  if (messagesInitializedForChatRef.current === parsed.chatId) {
                    const freshContactMsgs = incomingList.filter(
                      (m) =>
                        m?.id &&
                        !knownMessageIdsRef.current.has(m.id) &&
                        m.sentBy?.type === "contact"
                    );

                    if (freshContactMsgs.length > 0) {
                      const latest =
                        freshContactMsgs[freshContactMsgs.length - 1];
                      const activeChatObj = prevChatsMapRef.current.get(
                        parsed.chatId
                      );
                      const contactName =
                        latest.sentBy?.name ||
                        activeChatObj?.contact?.name ||
                        "Contato";
                      const msgPreview =
                        stripInlineHtmlToText(latest.body || "") ||
                        (Array.isArray(latest.attachments) &&
                        latest.attachments.length > 0
                          ? "Enviou um anexo"
                          : "Nova mensagem recebida");

                      playOctadeskNotificationSound();

                      const isPageHiddenOrBlurred =
                        typeof document !== "undefined" &&
                        (document.visibilityState !== "visible" ||
                          !document.hasFocus());

                      if (
                        notificationsEnabledRef.current &&
                        isPageHiddenOrBlurred
                      ) {
                        showWindowsOctadeskNotification({
                          title: `Octadesk • ${contactName}`,
                          body: msgPreview,
                          tag: `octadesk-chat-${parsed.chatId}`,
                          dedupeKey: `chat:${parsed.chatId}:${latest.id}`,
                        });
                      }
                    }
                  }

                  knownMessageIdsRef.current = new Set(
                    incomingList.map((m) => m?.id).filter(Boolean)
                  );
                  messagesInitializedForChatRef.current = parsed.chatId;
                  setMessages(incomingList);
                  setMessagesError("");
                  const summary = extractLastMessageSummary(incomingList);
                  if (summary) {
                    setLastMessageByChatId((prev) => ({
                      ...prev,
                      [parsed.chatId]: summary,
                    }));
                  }
                }
                if (parsed.serverTime) setLastSyncAt(parsed.serverTime);
              }
              setSyncStatus("live");
            } else if (eventType === "sync") {
              setSyncStatus("live");
              if (parsed.serverTime) setLastSyncAt(parsed.serverTime);
            } else if (eventType === "sync_error") {
              setSyncStatus("error");
            } else if (eventType === "reconnect") {
              try {
                await reader.cancel();
              } catch {
                // ignora
              }
              break;
            }
          }
        }

        if (!isCancelled) {
          reconnectTimer = setTimeout(connectStream, 1200);
        }
      } catch (err) {
        if (isCancelled || err?.name === "AbortError") return;
        consecutiveStreamFailures += 1;
        fallbackPollTimer = setTimeout(
          runFallbackPolling,
          effectiveIntervalMs
        );
      }
    };

    // Debounce leve ao alternar conversas rapidamente para não recriar streams a cada clique
    debounceTimer = setTimeout(connectStream, 350);

    return () => {
      isCancelled = true;
      clearTimers();
      if (streamAbort) streamAbort.abort();
    };
  }, [
    apiFetch,
    applyIncomingChats,
    isTabVisible,
    keepAliveInBackground,
    loadChats,
    loadMessages,
    selectedChatId,
  ]);

  const handleManualRefresh = async () => {
    const tasks = [loadChats({ force: true, silent: false })];
    if (selectedChatId) {
      tasks.push(loadMessages(selectedChatId, { force: true, silent: false }));
    }
    await Promise.all(tasks);
  };

  const handleSendMessage = async ({
    chatId,
    type,
    body,
    attachments,
    channel,
  }) => {
    setSendingMessage(true);
    try {
      const response = await apiFetch(
        `${API_CHATS}/${encodeURIComponent(chatId)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chatId,
            type,
            body,
            attachments,
            channel,
          }),
        }
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Não foi possível enviar a mensagem", {
          description: data?.error || "Verifique a conexão e tente novamente.",
        });
        return false;
      }

      if (data?.message && selectedChatIdRef.current === chatId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === data.message.id)) return prev;
          return [...prev, data.message];
        });
      }

      toast.success(
        type === "internal"
          ? "Anotação interna registrada!"
          : "Mensagem enviada com sucesso!"
      );

      // Revalida conversa e lista de chats imediatamente após o envio
      messagesFingerprintRef.current = "";
      chatsFingerprintRef.current = "";
      await Promise.all([
        loadMessages(chatId, { force: true, silent: true }),
        loadChats({ force: true, silent: true }),
      ]);

      return true;
    } catch {
      toast.error("Falha de conexão ao enviar mensagem.");
      return false;
    } finally {
      setSendingMessage(false);
    }
  };

  const handleCloseChat = async (chatId) => {
    if (!chatId) return false;
    setClosingChat(true);
    try {
      const response = await apiFetch(
        `${API_CHATS}/${encodeURIComponent(chatId)}/close`,
        {
          method: "PUT",
        }
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Não foi possível encerrar a conversa", {
          description: data?.error || "Verifique a conexão e tente novamente.",
        });
        return false;
      }

      setChats((prev) =>
        prev.map((item) =>
          item.id === chatId
            ? {
                ...item,
                ...(data?.chat || {}),
                status: data?.chat?.status || "closed",
              }
            : item
        )
      );

      toast.success("Conversa encerrada com sucesso!");

      chatsFingerprintRef.current = "";
      messagesFingerprintRef.current = "";
      await Promise.all([
        loadChats({ force: true, silent: true }),
        selectedChatIdRef.current === chatId
          ? loadMessages(chatId, { force: true, silent: true })
          : Promise.resolve(),
      ]);

      return true;
    } catch {
      toast.error("Falha de conexão ao encerrar a conversa.");
      return false;
    } finally {
      setClosingChat(false);
    }
  };

  const selectedChat = useMemo(
    () => chats.find((c) => c.id === selectedChatId) || null,
    [chats, selectedChatId]
  );

  const stats = useMemo(() => {
    let unassigned = 0;
    let active = 0;
    let closed = 0;
    for (const c of chats) {
      const isClosed = getStatusMeta(c.status).category === "closed";
      if (isClosed) {
        closed += 1;
      } else {
        active += 1;
        if (!c.agent?.nome) unassigned += 1;
      }
    }
    return {
      total: chats.length,
      unassigned,
      active,
      closed,
    };
  }, [chats]);

  const handleEnableWindowsNotifications = async () => {
    if (!notificationsEnabled) {
      toast.info("Notificações do Octadesk desativadas", {
        description:
          "Ative a opção de notificações do Octadesk para seu usuário em Gerência > Usuários Internos.",
      });
      return;
    }

    const permission = await requestBrowserNotificationPermission();
    setBrowserNotifPermission(permission);

    if (permission === "granted") {
      toast.success("Notificações no Windows ativadas!");
      playOctadeskNotificationSound();
      showWindowsOctadeskNotification({
        title: "AESIR • Octadesk",
        body: "Você receberá avisos aqui no Windows sempre que chegar uma nova mensagem.",
        tag: "octadesk-test-enable",
      });
    } else if (permission === "denied") {
      toast.error("Permissão bloqueada no navegador", {
        description:
          "Clique no cadeado ao lado da URL para liberar notificações deste site.",
      });
    }
  };

  const syncIndicator = useMemo(() => {
    if (!isTabVisible && !keepAliveInBackground) {
      return {
        label: "Em segundo plano",
        dot: "bg-zinc-400",
        pill: "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400",
        pulse: false,
      };
    }
    if (syncStatus === "live") {
      return {
        label: "Ao vivo",
        dot: "bg-emerald-500",
        pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
        pulse: true,
      };
    }
    if (syncStatus === "polling") {
      return {
        label: "Sincronizando",
        dot: "bg-blue-500",
        pill: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300",
        pulse: true,
      };
    }
    if (syncStatus === "error") {
      return {
        label: "Instável",
        dot: "bg-amber-500",
        pill: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
        pulse: false,
      };
    }
    return {
      label: "Conectando...",
      dot: "bg-blue-500",
      pill: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300",
      pulse: true,
    };
  }, [isTabVisible, keepAliveInBackground, syncStatus]);

  return (
    <div className="flex h-[calc(100dvh-var(--app-topbar,0px))] min-h-0 flex-col overflow-hidden bg-zinc-50 dark:bg-black">
      {/* Cabeçalho compacto padrão Telecom (Azul) */}
      <motion.header
        data-tour="telecom-octadesk-header"
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3 sm:px-6 dark:border-zinc-800/90 dark:bg-zinc-950"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <MessageSquare className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
              <span>Inteligência</span>
              <span>&bull;</span>
              <span>Telecom</span>
              <span>&bull;</span>
              <span>Plantão</span>
            </div>
            <h1 className="truncate text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Central Octadesk
            </h1>
          </div>
        </div>

        <div
          data-tour="telecom-octadesk-sync"
          className="flex flex-wrap items-center gap-2"
        >
          {/* Status de atualização em tempo real */}
          <div
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold",
              syncIndicator.pill
            )}
          >
            <span className="relative flex h-2 w-2">
              {syncIndicator.pulse && (
                <span
                  className={cn(
                    "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                    syncIndicator.dot
                  )}
                />
              )}
              <span
                className={cn(
                  "relative inline-flex h-2 w-2 rounded-full",
                  syncIndicator.dot
                )}
              />
            </span>
            <span>{syncIndicator.label}</span>
            {lastSyncAt && (
              <span className="hidden sm:inline text-[10px] font-normal opacity-80 tabular-nums">
                &bull; {formatMessageTime(lastSyncAt)}
              </span>
            )}
          </div>

          {/* Solicitar permissão de notificações nativas no Windows (some após aceita) */}
          {notificationsEnabled && browserNotifPermission === "default" && (
            <Button
              type="button"
              size="sm"
              onClick={handleEnableWindowsNotifications}
              className="h-8.5 bg-blue-600 text-white hover:bg-blue-700 text-xs"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ativar no Windows</span>
            </Button>
          )}

          {notificationsEnabled && browserNotifPermission === "denied" && (
            <span
              title="Notificações bloqueadas no navegador. Libere no ícone de cadeado da barra de endereços."
              className="hidden lg:inline-flex h-8.5 items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 text-[11px] font-medium text-amber-800 dark:text-amber-300"
            >
              <BellOff className="h-3.5 w-3.5" />
              Windows bloqueado
            </span>
          )}
        </div>
      </motion.header>

      {/* Banner de erro global caso a API do Octadesk esteja indisponível */}
      {chatsError && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-200">
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="truncate">{chatsError}</span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleManualRefresh}
            className="h-7 shrink-0 text-[11px]"
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Split Workspace: Lista à esquerda + Conversa à direita */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div
          data-tour="telecom-octadesk-lista"
          className={cn(
            "w-full md:w-[340px] lg:w-[385px] shrink-0 border-r border-zinc-200 dark:border-zinc-800/90 min-h-0",
            selectedChatId ? "hidden md:flex md:flex-col" : "flex flex-col"
          )}
        >
          <ChatListPanel
            chats={chats}
            loading={loadingChats}
            selectedChatId={selectedChatId}
            onSelectChat={handleSelectChat}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            filterTab={filterTab}
            onFilterTabChange={setFilterTab}
            updatedChatIds={updatedChatIds}
            lastMessageByChatId={lastMessageByChatId}
          />
        </div>

        <div
          data-tour="telecom-octadesk-conversa"
          className={cn(
            "flex-1 min-w-0 min-h-0",
            selectedChatId ? "flex flex-col" : "hidden md:flex md:flex-col"
          )}
        >
          <ChatConversationPanel
            key={selectedChat?.id || "empty"}
            chat={selectedChat}
            messages={messages}
            loadingMessages={loadingMessages}
            messagesError={messagesError}
            sending={sendingMessage}
            closingChat={closingChat}
            onReloadMessages={() =>
              selectedChatId &&
              loadMessages(selectedChatId, { force: true, silent: false })
            }
            onSendMessage={handleSendMessage}
            onCloseChat={handleCloseChat}
            onBackMobile={() => {
              selectedChatIdRef.current = "";
              messagesFingerprintRef.current = "";
              setSelectedChatId("");
              setMessages([]);
            }}
            stats={stats}
          />
        </div>
      </div>
    </div>
  );
}
