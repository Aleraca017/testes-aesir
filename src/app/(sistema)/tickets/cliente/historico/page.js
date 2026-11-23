"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Ticket,
  ArrowLeft,
  Clock,
  UserCheck,
  User,
  Paperclip,
  MessageSquare,
  Send,
  Image as ImageIcon,
  Mic,
  Square,
  Copy,
  Check,
  Reply,
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  FileText,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Radio,
  Trash2,
  Volume2,
  Play,
  Pause,
  Tag,
  Search,
  MapPin,
  Ban,
  RefreshCw,
  Building,
  Users,
  Eye,
  Plus,
  ExternalLink,
  Filter,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const PAGE_SIZE = 10;

const USER_CHAT_PALETTE = [
  {
    id: "sky",
    cardAccent: "border-l-4 border-l-sky-500",
    avatarClass:
      "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40",
    nameClass: "text-sky-700 dark:text-sky-300",
  },
  {
    id: "violet",
    cardAccent: "border-l-4 border-l-violet-500",
    avatarClass:
      "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/40",
    nameClass: "text-violet-700 dark:text-violet-300",
  },
  {
    id: "emerald",
    cardAccent: "border-l-4 border-l-emerald-500",
    avatarClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40",
    nameClass: "text-emerald-700 dark:text-emerald-300",
  },
  {
    id: "rose",
    cardAccent: "border-l-4 border-l-rose-500",
    avatarClass:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40",
    nameClass: "text-rose-700 dark:text-rose-300",
  },
  {
    id: "cyan",
    cardAccent: "border-l-4 border-l-cyan-500",
    avatarClass:
      "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40",
    nameClass: "text-cyan-700 dark:text-cyan-300",
  },
  {
    id: "orange",
    cardAccent: "border-l-4 border-l-orange-500",
    avatarClass:
      "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40",
    nameClass: "text-orange-700 dark:text-orange-300",
  },
];

const STEPPER_FLOW_STEPS = [
  { id: "pendente", label: "Pendente", icon: Clock },
  { id: "análise", label: "Análise", icon: Search },
  { id: "campo", label: "Campo", icon: MapPin },
];

function normalizeTicketStatus(rawStatus) {
  const norm = String(rawStatus || "pendente")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (!norm || norm === "pendente" || norm === "aberto") return "pendente";
  if (
    norm.includes("analise") ||
    norm.includes("tratativa") ||
    norm.includes("andamento")
  ) {
    return "análise";
  }
  if (norm.includes("campo")) return "campo";
  if (norm === "concluido" || norm === "concluida" || norm === "finalizado") {
    return "concluído";
  }
  if (norm.includes("cancelad") && norm.includes("cliente")) {
    return "cancelado cliente";
  }
  if (norm.includes("cancelad") && norm.includes("interno")) {
    return "cancelado interno";
  }
  if (norm.includes("cancelad")) return "cancelado interno";
  return "pendente";
}

function getClientStatusBadgeInfo(ticket) {
  const normalized = normalizeTicketStatus(
    ticket?.statusTicket || ticket?.status
  );
  const rawConclusao = (ticket?.statusConclusao || "").trim();

  if (normalized === "concluído") {
    return {
      normalized,
      label: rawConclusao ? `Concluído - ${rawConclusao}` : "Concluído",
      className:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }

  // Para o cliente, exibe apenas "Cancelado" (mesmo salvo como "cancelado cliente")
  if (normalized === "cancelado cliente" || normalized === "cancelado interno") {
    return {
      normalized,
      label: "Cancelado",
      className:
        "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
    };
  }

  if (normalized === "campo") {
    return {
      normalized,
      label: "Campo",
      className:
        "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    };
  }

  if (normalized === "análise") {
    return {
      normalized,
      label: "Análise",
      className:
        "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    };
  }

  return {
    normalized,
    label: "Pendente",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  };
}

function getAutorOrigemBadge(cp) {
  const rawOrigem = String(cp?.autorOrigem || "").toLowerCase();
  const rawRole = String(cp?.autorRole || "").toLowerCase();

  if (rawOrigem === "cliente" || rawRole === "cliente") {
    return {
      key: "cliente",
      label: cp?.autorTimeCliente
        ? `Cliente • ${cp.autorTimeCliente}`
        : "Cliente",
      badgeClass:
        "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }

  if (
    rawOrigem === "externo" ||
    rawRole === "externo" ||
    rawRole === "terceiro"
  ) {
    return {
      key: "externo",
      label: "Externo",
      badgeClass:
        "border-purple-500/35 bg-purple-500/10 text-purple-700 dark:text-purple-300",
    };
  }

  return {
    key: "interno",
    label: "Odeen",
    badgeClass:
      "border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  };
}

function formatDateTimeBr(isoStr) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTimeBr(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getCheckpointSortMs(cp) {
  if (typeof cp?.criadoEmMs === "number" && Number.isFinite(cp.criadoEmMs)) {
    return cp.criadoEmMs;
  }
  if (!cp?.criadoEm) return 0;
  const ms = new Date(cp.criadoEm).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function sortCheckpointsChronologically(list) {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => {
    const msDiff = getCheckpointSortMs(a) - getCheckpointSortMs(b);
    if (msDiff !== 0) return msDiff;
    const nsDiff =
      (typeof a?.criadoEmNs === "number" ? a.criadoEmNs : 0) -
      (typeof b?.criadoEmNs === "number" ? b.criadoEmNs : 0);
    if (nsDiff !== 0) return nsDiff;
    return String(a?.id || "").localeCompare(String(b?.id || ""));
  });
}

function getDayKey(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDayLabel(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatFileSize(bytes) {
  if (!bytes || typeof bytes !== "number") return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatDuration(sec) {
  const safeSec = Number.isFinite(sec) && sec >= 0 ? Math.floor(sec) : 0;
  const mins = Math.floor(safeSec / 60);
  const rem = safeSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

const WAVEFORM_BARS = [
  28, 52, 38, 70, 48, 86, 60, 42, 76, 92, 54, 34, 66, 82, 46, 58, 88, 62, 38,
  72, 50, 64, 40, 32,
];

function CustomChatAudioPlayer({ src, tamanho }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const handleSeek = (e) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const ratio = rect.width > 0 ? clickX / rect.width : 0;
    const nextTime = ratio * duration;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleCycleSpeed = () => {
    const nextRate = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const progressPct =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="mt-1.5 flex w-64 sm:w-72 max-w-full items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] dark:bg-black/35 px-2.5 py-2">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) setDuration(dur);
        }}
        onDurationChange={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) setDuration(dur);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        className="hidden"
      />

      <button
        type="button"
        onClick={togglePlay}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-xs transition"
        title={isPlaying ? "Pausar áudio" : "Reproduzir áudio"}
      >
        {isPlaying ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 fill-current translate-x-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div
          onClick={handleSeek}
          role="slider"
          tabIndex={0}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration) || 100}
          aria-valuenow={Math.round(currentTime)}
          onKeyDown={(e) => {
            if (!audioRef.current || !duration) return;
            if (e.key === "ArrowRight") {
              audioRef.current.currentTime = Math.min(
                duration,
                currentTime + 2
              );
            } else if (e.key === "ArrowLeft") {
              audioRef.current.currentTime = Math.max(0, currentTime - 2);
            }
          }}
          className="group/wave relative flex h-6 w-full cursor-pointer items-center justify-between gap-[2px] px-0.5"
        >
          {WAVEFORM_BARS.map((heightPct, idx) => {
            const barPct = ((idx + 1) / WAVEFORM_BARS.length) * 100;
            const isPlayed = progressPct >= barPct;
            return (
              <span
                key={idx}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-colors duration-150 ${
                  isPlayed
                    ? "bg-emerald-500 dark:bg-emerald-400"
                    : "bg-zinc-300/90 dark:bg-zinc-700/90 group-hover/wave:bg-zinc-400 dark:group-hover/wave:bg-zinc-600"
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
          <span>
            {formatDuration(currentTime)}
            {duration > 0 ? ` / ${formatDuration(duration)}` : ""}
          </span>
          {tamanho ? <span>{formatFileSize(tamanho)}</span> : null}
        </div>
      </div>

      <button
        type="button"
        onClick={handleCycleSpeed}
        className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition"
        title="Alterar velocidade de reprodução"
      >
        {playbackRate}x
      </button>
    </div>
  );
}

export default function HistoricoTicketsClientePage() {
  const { apiFetch } = useApiAuth();

  // Toast local de feedback
  const [feedbackToast, setFeedbackToast] = useState("");
  const showToast = useCallback((msg) => {
    setFeedbackToast(msg);
    setTimeout(() => {
      setFeedbackToast((prev) => (prev === msg ? "" : prev));
    }, 3200);
  }, []);

  // Contexto geral e listagem
  const [usuario, setUsuario] = useState(null);
  const [clienteContexto, setClienteContexto] = useState(null);
  const [timesVisiveis, setTimesVisiveis] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [totalEncontrados, setTotalEncontrados] = useState(0);
  const [loadingLista, setLoadingLista] = useState(true);
  const [erroLista, setErroLista] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Filtro de clientes sob demanda (para usuário interno com permissão visualizar_tickets_clientes)
  const [clientesDisponiveis, setClientesDisponiveis] = useState([]);
  const [loadingClientes, setLoadingClientes] = useState(false);
  const [filtroClienteId, setFiltroClienteId] = useState("");
  const [filtroTime, setFiltroTime] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Ticket selecionado (visão tipo tratativa)
  const [selectedTicketId, setSelectedTicketId] = useState("");
  const [ticketDetalhe, setTicketDetalhe] = useState(null);
  const [loadingDetalhe, setLoadingDetalhe] = useState(false);
  const [erroDetalhe, setErroDetalhe] = useState("");
  const [dadosClienteExpandidos, setDadosClienteExpandidos] = useState(true);

  // Cancelamento pelo cliente
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancellingTicket, setCancellingTicket] = useState(false);

  // Chat em tempo real via SSE
  const [checkpoints, setCheckpoints] = useState([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [sseError, setSseError] = useState("");
  const [highlightedCheckpointId, setHighlightedCheckpointId] = useState(null);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const [newMessagesCount, setNewMessagesCount] = useState(0);
  const isNearBottomRef = useRef(true);
  const prevCheckpointsCountRef = useRef(0);

  // Compositor de mensagem do cliente
  const [textoMensagem, setTextoMensagem] = useState("");
  const [arquivosSelecionados, setArquivosSelecionados] = useState([]);
  const [audioSelecionado, setAudioSelecionado] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [sendingMessage, setSendingMessage] = useState(false);

  // Gravação de áudio
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const mediaStreamRef = useRef(null);

  // Menu de contexto (botão direito) e zoom de imagens
  const [contextMenu, setContextMenu] = useState(null);
  const [zoomGallery, setZoomGallery] = useState(null);
  const [copiedImageKey, setCopiedImageKey] = useState(null);
  const [activeImageByCheckpoint, setActiveImageByCheckpoint] = useState({});

  const fileInputRef = useRef(null);
  const chatScrollContainerRef = useRef(null);
  const initialScrollDoneRef = useRef(false);

  // Lê ?id= da URL no carregamento inicial para permitir recarregar mantendo o ticket aberto
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlParams = new URLSearchParams(window.location.search);
    const idParam = urlParams.get("id")?.trim();
    if (!idParam) return;
    const t = setTimeout(() => {
      setLoadingDetalhe(true);
      setErroDetalhe("");
      setSelectedTicketId(idParam);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const openTicketDetail = useCallback((id) => {
    setLoadingDetalhe(true);
    setErroDetalhe("");
    initialScrollDoneRef.current = false;
    isNearBottomRef.current = true;
    prevCheckpointsCountRef.current = 0;
    setShowScrollBottomBtn(false);
    setNewMessagesCount(0);
    setSelectedTicketId(id);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set("id", id);
      else url.searchParams.delete("id");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const closeTicketDetail = useCallback(() => {
    setSelectedTicketId("");
    setTicketDetalhe(null);
    setErroDetalhe("");
    setCheckpoints([]);
    prevCheckpointsCountRef.current = 0;
    initialScrollDoneRef.current = false;
    isNearBottomRef.current = true;
    setShowScrollBottomBtn(false);
    setNewMessagesCount(0);
    setReplyingTo(null);
    setTextoMensagem("");
    setArquivosSelecionados([]);
    setAudioSelecionado(null);
    setConfirmCancelOpen(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("id");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  // Debounce da busca textual
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Busca lista de solicitações
  const fetchHistoricoData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filtroClienteId) params.set("clienteId", filtroClienteId);
      if (filtroTime) params.set("time", filtroTime);
      if (filtroStatus) params.set("status", filtroStatus);
      if (debouncedSearch) params.set("q", debouncedSearch);

      const res = await apiFetch(
        `/api/tickets/cliente/historico?${params.toString()}`
      );
      const data = await res.json();

      if (!res.ok) {
        setErroLista(
          data?.error || "Não foi possível carregar o histórico de solicitações."
        );
        setTickets([]);
        return;
      }

      setErroLista("");
      setUsuario(data.usuario || null);
      setClienteContexto(data.cliente || null);
      setTimesVisiveis(
        Array.isArray(data.timesVisiveis) ? data.timesVisiveis : []
      );
      setTickets(Array.isArray(data.tickets) ? data.tickets : []);
      setTotalEncontrados(data.totalEncontrados || 0);
      setCurrentPage(1);
    } catch {
      setErroLista("Erro de comunicação ao buscar histórico de solicitações.");
    } finally {
      setLoadingLista(false);
    }
  }, [apiFetch, filtroClienteId, filtroTime, filtroStatus, debouncedSearch]);

  const carregarHistorico = useCallback(() => {
    setLoadingLista(true);
    setErroLista("");
    fetchHistoricoData();
  }, [fetchHistoricoData]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      if (!cancelled) {
        setLoadingLista(true);
        fetchHistoricoData();
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [fetchHistoricoData]);

  // Carrega clientes sob demanda para usuário interno com visualizar_tickets_clientes
  const handleLoadClientesOnOpen = async (isOpen) => {
    if (!isOpen || !usuario?.isReadOnlyObserver) return;
    if (clientesDisponiveis.length > 0 || loadingClientes) return;

    setLoadingClientes(true);
    try {
      const res = await apiFetch(
        "/api/tickets/cliente/historico?scope=clientes"
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.clientes)) {
        setClientesDisponiveis(data.clientes);
      }
    } catch {
      // ignora erro silenciosamente
    } finally {
      setLoadingClientes(false);
    }
  };

  // Carrega detalhes do ticket selecionado
  useEffect(() => {
    if (!selectedTicketId) return;
    let active = true;
    initialScrollDoneRef.current = false;

    async function loadDetail() {
      try {
        const res = await apiFetch(
          `/api/tickets/cliente/historico/${encodeURIComponent(
            selectedTicketId
          )}`
        );
        const data = await res.json();
        if (!active) return;

        if (!res.ok) {
          setErroDetalhe(
            data?.error || "Não foi possível carregar os detalhes da solicitação."
          );
          setTicketDetalhe(null);
          return;
        }

        setTicketDetalhe(data.ticket || null);
        if (data.usuario) setUsuario(data.usuario);
      } catch {
        if (active) {
          setErroDetalhe("Erro de comunicação ao carregar solicitação.");
        }
      } finally {
        if (active) setLoadingDetalhe(false);
      }
    }

    loadDetail();
    return () => {
      active = false;
    };
  }, [selectedTicketId, apiFetch]);

  // Conexão SSE em tempo real para mensagens do chat do ticket selecionado
  useEffect(() => {
    if (!selectedTicketId) return;

    const abortController = new AbortController();
    let reconnectTimeout = null;
    let isUnmounted = false;

    async function connectChatSse() {
      try {
        setSseError("");
        const response = await apiFetch(
          `/api/tickets/cliente/historico/${encodeURIComponent(
            selectedTicketId
          )}/chat`,
          {
            method: "GET",
            headers: { Accept: "text/event-stream" },
            signal: abortController.signal,
          }
        );

        if (!response.ok || !response.body) {
          if (!isUnmounted) {
            setSseConnected(false);
            setSseError("Reconectando ao canal em tempo real...");
            reconnectTimeout = setTimeout(connectChatSse, 4000);
          }
          return;
        }

        if (!isUnmounted) {
          setSseConnected(true);
          setSseError("");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (!isUnmounted) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const rawBlocks = buffer.split("\n\n");
          buffer = rawBlocks.pop() || "";

          for (const block of rawBlocks) {
            const lines = block.split("\n");
            let eventType = "message";
            let dataPayload = "";

            for (const line of lines) {
              if (line.startsWith("event:")) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataPayload += line.slice(5).trim();
              }
            }

            if (eventType === "checkpoints" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                if (Array.isArray(parsed.checkpoints)) {
                  setCheckpoints(
                    sortCheckpointsChronologically(parsed.checkpoints)
                  );
                }
              } catch {
                // ignora chunk malformado
              }
            } else if (eventType === "error" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                if (parsed?.message) setSseError(parsed.message);
              } catch {
                // ignora
              }
            }
          }
        }

        if (!isUnmounted && !abortController.signal.aborted) {
          setSseConnected(false);
          reconnectTimeout = setTimeout(connectChatSse, 3000);
        }
      } catch (err) {
        if (err?.name === "AbortError" || isUnmounted) return;
        setSseConnected(false);
        setSseError("Conexão em tempo real interrompida. Reconectando...");
        reconnectTimeout = setTimeout(connectChatSse, 4000);
      }
    }

    connectChatSse();

    return () => {
      isUnmounted = true;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      abortController.abort();
      setSseConnected(false);
    };
  }, [selectedTicketId, apiFetch]);

  const scrollToChatBottom = (smooth = true) => {
    const el = chatScrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
    isNearBottomRef.current = true;
    setShowScrollBottomBtn(false);
    setNewMessagesCount(0);
  };

  const handleChatScroll = () => {
    if (contextMenu) setContextMenu(null);
    const el = chatScrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= 100;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottomBtn(!nearBottom);
    if (nearBottom) {
      setNewMessagesCount(0);
    }
  };

  // Mantém na última mensagem na carga inicial e ao receber novas mensagens quando próximo do fim;
  // se o usuário estiver lendo histórico acima, exibe aviso com contagem de novas mensagens.
  useEffect(() => {
    if (!selectedTicketId || checkpoints.length === 0) {
      prevCheckpointsCountRef.current = 0;
      return;
    }

    if (!initialScrollDoneRef.current) {
      initialScrollDoneRef.current = true;
      prevCheckpointsCountRef.current = checkpoints.length;
      const t = setTimeout(() => {
        const el = chatScrollContainerRef.current;
        if (!el) return;
        el.scrollTo({ top: el.scrollHeight, behavior: "auto" });
        isNearBottomRef.current = true;
        setShowScrollBottomBtn(false);
        setNewMessagesCount(0);
      }, 100);
      return () => clearTimeout(t);
    }

    const prevCount = prevCheckpointsCountRef.current;
    prevCheckpointsCountRef.current = checkpoints.length;

    if (checkpoints.length > prevCount) {
      const addedCount = checkpoints.length - prevCount;
      const lastCp = checkpoints[checkpoints.length - 1];
      const isLastMine =
        Boolean(usuario?.uid) && lastCp?.autorUid === usuario.uid;

      if (isNearBottomRef.current || isLastMine) {
        const raf = requestAnimationFrame(() => {
          const el = chatScrollContainerRef.current;
          if (!el) return;
          el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
          isNearBottomRef.current = true;
          setShowScrollBottomBtn(false);
          setNewMessagesCount(0);
        });
        return () => cancelAnimationFrame(raf);
      }

      const t = setTimeout(() => {
        setNewMessagesCount((prev) => prev + addedCount);
        setShowScrollBottomBtn(true);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [checkpoints, selectedTicketId, usuario?.uid]);

  // Limpa gravação de áudio ao desmontar ou trocar de ticket
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [selectedTicketId]);

  // Fecha menu de contexto ao clicar fora ou Esc
  useEffect(() => {
    if (!contextMenu) return;
    const handleClose = () => setContextMenu(null);
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("click", handleClose);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("click", handleClose);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [contextMenu]);

  // Pré-visualização de arquivos selecionados
  const selectedFilePreviews = useMemo(() => {
    return arquivosSelecionados.map((file) => {
      const isImage =
        typeof file.type === "string" && file.type.startsWith("image/");
      return {
        file,
        name: file.name,
        size: file.size,
        type: file.type || "application/octet-stream",
        isImage,
        previewUrl: isImage ? URL.createObjectURL(file) : null,
      };
    });
  }, [arquivosSelecionados]);

  useEffect(() => {
    return () => {
      selectedFilePreviews.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, [selectedFilePreviews]);

  const userColorMap = useMemo(() => {
    const map = new Map();
    let idx = 0;
    for (const cp of checkpoints) {
      const key =
        cp.autorUid || cp.autorEmail || cp.autorNome || "anon";
      if (!map.has(key)) {
        map.set(key, USER_CHAT_PALETTE[idx % USER_CHAT_PALETTE.length]);
        idx++;
      }
    }
    return map;
  }, [checkpoints]);

  const scrollToCheckpoint = (cpId) => {
    if (!cpId) return;
    const el = document.getElementById(`checkpoint-${cpId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedCheckpointId(cpId);
      setTimeout(() => {
        setHighlightedCheckpointId((prev) => (prev === cpId ? null : prev));
      }, 2000);
    }
  };

  // Cancelar solicitação (salva sempre como 'cancelado cliente', exibe como 'Cancelado')
  const handleConfirmCancelTicket = async () => {
    if (!ticketDetalhe?.id || cancellingTicket) return;
    setCancellingTicket(true);
    try {
      const res = await apiFetch(
        `/api/tickets/cliente/historico/${encodeURIComponent(
          ticketDetalhe.id
        )}`,
        {
          method: "PATCH",
          body: JSON.stringify({ statusTicket: "cancelado cliente" }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Não foi possível cancelar a solicitação.");
        return;
      }

      const savedStatus = data.statusTicket || "cancelado cliente";
      setTicketDetalhe((prev) =>
        prev
          ? {
              ...prev,
              statusTicket: savedStatus,
              ultimaAtualizacao:
                data.ultimaAtualizacao || prev.ultimaAtualizacao,
            }
          : prev
      );
      setTickets((prev) =>
        prev.map((item) =>
          item.id === ticketDetalhe.id
            ? {
                ...item,
                statusTicket: savedStatus,
                statusNormalizado: "cancelado cliente",
                ultimaAtualizacao:
                  data.ultimaAtualizacao || item.ultimaAtualizacao,
              }
            : item
        )
      );
      setConfirmCancelOpen(false);
      showToast("Solicitação cancelada.");
    } catch {
      showToast("Falha de comunicação ao cancelar solicitação.");
    } finally {
      setCancellingTicket(false);
    }
  };

  // Seleção e remoção de arquivos do compositor
  const handleSelectFiles = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const audioPicked = files.find(
      (f) => typeof f.type === "string" && f.type.startsWith("audio/")
    );
    const otherFiles = files.filter(
      (f) => !(typeof f.type === "string" && f.type.startsWith("audio/"))
    );

    if (audioPicked) setAudioSelecionado(audioPicked);
    if (otherFiles.length > 0) {
      setArquivosSelecionados((prev) => [...prev, ...otherFiles].slice(0, 10));
    }
    e.target.value = "";
  };

  const handleRemoveSelectedFile = (idx) => {
    setArquivosSelecionados((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePasteClipboard = (e) => {
    const clipboardItems = Array.from(e.clipboardData?.items || []);
    if (!clipboardItems.length) return;

    const pastedFiles = [];
    for (const item of clipboardItems) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }

    if (pastedFiles.length > 0) {
      e.preventDefault();
      setArquivosSelecionados((prev) => [...prev, ...pastedFiles].slice(0, 10));
      showToast(`${pastedFiles.length} arquivo(s) colado(s) no compositor.`);
    }
  };

  // Gravação de áudio
  const handleStartAudioRecording = async () => {
    if (isRecordingAudio || sendingMessage) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      showToast("Seu navegador não suporta gravação de áudio.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const chunks = recordedChunksRef.current;
        if (chunks.length > 0) {
          const mimeType = recorder.mimeType || "audio/webm";
          const ext = mimeType.includes("ogg") ? "ogg" : "webm";
          const blob = new Blob(chunks, { type: mimeType });
          const audioFile = new File([blob], `audio_${Date.now()}.${ext}`, {
            type: mimeType,
          });
          setAudioSelecionado(audioFile);
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      };

      recorder.start();
      setIsRecordingAudio(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      showToast("Permita o acesso ao microfone para gravar áudio.");
    }
  };

  const handleStopAudioRecording = () => {
    if (!isRecordingAudio) return;
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    setIsRecordingAudio(false);
    try {
      mediaRecorderRef.current?.stop();
    } catch {
      // ignora
    }
  };

  const handleCancelAudioRecording = () => {
    if (!isRecordingAudio) return;
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    recordedChunksRef.current = [];
    setIsRecordingAudio(false);
    try {
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = () => {
          mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        };
        mediaRecorderRef.current.stop();
      }
    } catch {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    }
  };

  // Envio de mensagem pelo cliente
  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if (!ticketDetalhe?.id || sendingMessage || !usuario?.canInteract) return;

    const trimmed = textoMensagem.trim();
    if (
      !trimmed &&
      arquivosSelecionados.length === 0 &&
      !audioSelecionado
    ) {
      return;
    }

    setSendingMessage(true);
    try {
      const formData = new FormData();
      const payload = {
        texto: trimmed,
        replyTo: replyingTo
          ? {
              id: replyingTo.id,
              autorNome: replyingTo.autorNome,
              texto: replyingTo.texto || "",
              temImagem: Boolean(replyingTo.imagens?.length),
              temArquivo: Boolean(replyingTo.arquivos?.length),
              temAudio: Boolean(replyingTo.audio),
            }
          : null,
      };
      formData.append("payload", JSON.stringify(payload));

      for (const f of arquivosSelecionados) {
        if (typeof f.type === "string" && f.type.startsWith("image/")) {
          formData.append("imagens", f);
        } else {
          formData.append("arquivos", f);
        }
      }
      if (audioSelecionado) {
        formData.append("audio", audioSelecionado);
      }

      const res = await apiFetch(
        `/api/tickets/cliente/historico/${encodeURIComponent(
          ticketDetalhe.id
        )}/chat`,
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Não foi possível enviar a mensagem.");
        return;
      }

      setTextoMensagem("");
      setArquivosSelecionados([]);
      setAudioSelecionado(null);
      setReplyingTo(null);

      if (data.checkpoint) {
        setCheckpoints((prev) => {
          const exists = prev.some((c) => c.id === data.checkpoint.id);
          return exists
            ? sortCheckpointsChronologically(prev)
            : sortCheckpointsChronologically([...prev, data.checkpoint]);
        });
      }

      setTimeout(() => {
        if (chatScrollContainerRef.current) {
          chatScrollContainerRef.current.scrollTo({
            top: chatScrollContainerRef.current.scrollHeight,
            behavior: "smooth",
          });
        }
      }, 100);
    } catch {
      showToast("Falha de conexão ao enviar mensagem.");
    } finally {
      setSendingMessage(false);
    }
  };

  // Menu de contexto e cópia
  const handleMessageContextMenu = (e, cp) => {
    if (cp.excluido) return;
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 210;
    const menuHeight = 150;
    const clientX =
      typeof window !== "undefined"
        ? Math.min(e.clientX, window.innerWidth - menuWidth - 12)
        : e.clientX;
    const clientY =
      typeof window !== "undefined"
        ? Math.min(e.clientY, window.innerHeight - menuHeight - 12)
        : e.clientY;
    setContextMenu({
      x: Math.max(12, clientX),
      y: Math.max(12, clientY),
      checkpoint: cp,
    });
  };

  const handleCopyText = async (cp) => {
    if (!cp?.texto) return;
    try {
      await navigator.clipboard.writeText(cp.texto);
      showToast("Texto copiado!");
    } catch {
      showToast("Não foi possível copiar o texto.");
    }
  };

  const handleCopyImage = async (imgUrl, uniqueKey) => {
    if (!imgUrl) return;
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";

      const pngBlob = await new Promise((resolve, reject) => {
        img.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            canvas.toBlob((b) => {
              if (b) resolve(b);
              else reject(new Error("BLOB_FAIL"));
            }, "image/png");
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = (err) => reject(err);
        img.src = imgUrl;
      });

      if (
        typeof ClipboardItem !== "undefined" &&
        navigator.clipboard &&
        navigator.clipboard.write
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": pngBlob }),
        ]);
        setCopiedImageKey(uniqueKey);
        showToast("Imagem copiada!");
      } else {
        await navigator.clipboard.writeText(imgUrl);
        setCopiedImageKey(uniqueKey);
        showToast("Link da imagem copiado!");
      }
    } catch {
      try {
        await navigator.clipboard.writeText(imgUrl);
        setCopiedImageKey(uniqueKey);
        showToast("Link da imagem copiado!");
      } catch {
        showToast("Não foi possível copiar a imagem.");
      }
    } finally {
      setTimeout(() => {
        setCopiedImageKey((prev) => (prev === uniqueKey ? null : prev));
      }, 2000);
    }
  };

  // Paginação da lista
  const totalPages = Math.max(1, Math.ceil(tickets.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTickets = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return tickets.slice(start, start + PAGE_SIZE);
  }, [tickets, safePage]);

  const temFiltrosAtivos = Boolean(
    filtroClienteId || filtroTime || filtroStatus || searchQuery.trim()
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // VISÃO 2: DETALHE + CHAT SSE DO TICKET SELECIONADO (ESTILO TRATATIVA)
  // ═══════════════════════════════════════════════════════════════════════════
  if (selectedTicketId) {
    if (loadingDetalhe) {
      return (
        <div className="flex min-h-full lg:h-full w-full flex-col lg:overflow-hidden px-4 sm:px-6 py-4 gap-4">
          <div className="flex items-center gap-3 text-zinc-500 dark:text-zinc-400 shrink-0">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
            <span className="text-sm font-medium">
              Carregando detalhes da solicitação...
            </span>
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 h-80 lg:h-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/60 dark:bg-zinc-900/50 animate-pulse" />
            <div className="lg:col-span-7 h-96 lg:h-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/60 dark:bg-zinc-900/50 animate-pulse" />
          </div>
        </div>
      );
    }

    if (erroDetalhe || !ticketDetalhe) {
      return (
        <div className="w-full px-4 sm:px-6 py-8 max-w-4xl mx-auto">
          <Card className="border-red-500/30 bg-red-500/5">
            <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-6 w-6 text-red-500 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Solicitação indisponível
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                    {erroDetalhe ||
                      "Você não tem permissão para visualizar esta solicitação ou ela não existe."}
                  </p>
                </div>
              </div>
              <Button variant="outline" onClick={closeTicketDetail}>
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Voltar para o Histórico
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    const statusInfo = getClientStatusBadgeInfo(ticketDetalhe);
    const savedNorm = statusInfo.normalized;
    const isFinalizado =
      savedNorm === "concluído" ||
      savedNorm === "cancelado cliente" ||
      savedNorm === "cancelado interno";
    const activeFlowIndex = STEPPER_FLOW_STEPS.findIndex(
      (s) => s.id === savedNorm
    );
    const canCancel = Boolean(usuario?.canInteract) && !isFinalizado;

    return (
      <div className="min-h-full lg:h-full w-full flex flex-col lg:overflow-hidden overflow-x-hidden bg-zinc-50 dark:bg-zinc-950">
        {/* Toast flutuante */}
        <AnimatePresence>
          {feedbackToast && (
            <motion.div
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="fixed top-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-zinc-950/95 px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-xl backdrop-blur-md"
            >
              <Sparkles className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{feedbackToast}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex-1 min-h-0 w-full">
          <div className="h-full px-3 sm:px-4 lg:px-5 py-3 lg:py-4 w-full max-w-[1850px] mx-auto">
            <div className="flex flex-col lg:flex-row lg:h-full gap-4 lg:gap-5 min-h-0 items-stretch">
              {/* COLUNA ESQUERDA: VOLTAR + RESUMO + ETAPA + CANCELAMENTO + DADOS */}
              <div className="w-full lg:w-[410px] xl:w-[450px] lg:shrink-0 lg:h-full flex flex-col gap-3 min-h-0 lg:overflow-y-auto overscroll-contain lg:pr-1">
                {/* Barra superior */}
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={closeTicketDetail}
                      className="h-8 px-2 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                      Voltar
                    </Button>

                    <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      <Ticket className="h-3.5 w-3.5 text-emerald-500" />
                      {ticketDetalhe.protocolo}
                    </span>
                  </div>

                  {usuario?.isReadOnlyObserver && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                      <Eye className="h-3 w-3" />
                      Somente leitura
                    </span>
                  )}
                </div>

                {/* Card Principal */}
                <div className="shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 p-3.5 sm:p-4 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 px-2 py-0.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            ticketDetalhe.clienteCor || "#3b82f6",
                        }}
                      />
                      <span className="truncate max-w-[210px]">
                        {ticketDetalhe.clienteNome}
                        {ticketDetalhe.timeCliente
                          ? ` (${ticketDetalhe.timeCliente})`
                          : ""}
                      </span>
                    </span>

                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Atualizado:{" "}
                      <strong className="text-zinc-800 dark:text-zinc-200">
                        {formatDateTimeBr(ticketDetalhe.ultimaAtualizacao)}
                      </strong>
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug">
                      {ticketDetalhe.titulo}
                    </h1>
                    {ticketDetalhe.cidadeUf &&
                      ticketDetalhe.cidadeUf !== "-" && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {ticketDetalhe.cidadeUf}
                        </p>
                      )}
                  </div>

                  {/* Grade 2x2 */}
                  <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800">
                    <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                        <Tag className="w-3 h-3 text-emerald-500 shrink-0" />
                        Solicitação
                      </span>
                      <p
                        className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate"
                        title={ticketDetalhe.solicitacaoNome}
                      >
                        {ticketDetalhe.solicitacaoNome}
                      </p>
                    </div>

                    <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                        <Clock className="w-3 h-3 text-emerald-500 shrink-0" />
                        Abertura
                      </span>
                      <p className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                        {formatDateTimeBr(ticketDetalhe.dataAbertura)}
                      </p>
                    </div>

                    <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-1">
                        <AlertCircle className="w-3 h-3 text-emerald-500 shrink-0" />
                        Status atual
                      </span>
                      <span
                        className={`inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${statusInfo.className}`}
                      >
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                        <span className="truncate">{statusInfo.label}</span>
                      </span>
                    </div>

                    <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                        <User className="w-3 h-3 text-emerald-500 shrink-0" />
                        Solicitante
                      </span>
                      <p
                        className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate"
                        title={
                          ticketDetalhe.criadoPorNome ||
                          ticketDetalhe.criadoPorEmail
                        }
                      >
                        {ticketDetalhe.criadoPorNome ||
                          ticketDetalhe.criadoPorEmail ||
                          "Usuário"}
                      </p>
                    </div>
                  </div>

                  {/* Progresso visual (somente leitura) + Botão de Cancelamento (apenas para cliente) */}
                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Andamento
                      </span>
                      {ticketDetalhe.tratadoPorNome && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-300">
                          <UserCheck className="h-3 w-3 text-emerald-500" />
                          {ticketDetalhe.tratadoPorNome}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {STEPPER_FLOW_STEPS.map((step, idx) => {
                        const StepIcon = step.icon;
                        const isActive = savedNorm === step.id;
                        const isCompleted =
                          (activeFlowIndex > idx && activeFlowIndex !== -1) ||
                          (savedNorm === "concluído" && idx <= 2);

                        let pillClass =
                          "border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 text-zinc-500 dark:text-zinc-500";
                        if (isActive && step.id === "pendente") {
                          pillClass =
                            "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold";
                        } else if (isActive && step.id === "análise") {
                          pillClass =
                            "border-blue-500/60 bg-blue-500/15 text-blue-800 dark:text-blue-300 font-semibold";
                        } else if (isActive && step.id === "campo") {
                          pillClass =
                            "border-indigo-500/60 bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 font-semibold";
                        } else if (isCompleted) {
                          pillClass =
                            "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
                        }

                        return (
                          <React.Fragment key={step.id}>
                            <div
                              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] shrink-0 ${pillClass}`}
                            >
                              {isCompleted ? (
                                <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                              ) : (
                                <StepIcon className="h-3 w-3 shrink-0" />
                              )}
                              <span>{step.label}</span>
                            </div>
                            {idx < STEPPER_FLOW_STEPS.length - 1 && (
                              <ChevronRight className="h-3 w-3 shrink-0 text-zinc-300 dark:text-zinc-700" />
                            )}
                          </React.Fragment>
                        );
                      })}

                      {isFinalizado && (
                        <>
                          <ChevronRight className="h-3 w-3 shrink-0 text-zinc-400" />
                          <div
                            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold shrink-0 ${statusInfo.className}`}
                          >
                            {savedNorm === "concluído" ? (
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                            ) : (
                              <Ban className="h-3 w-3 shrink-0" />
                            )}
                            <span>
                              {savedNorm === "concluído"
                                ? "Concluído"
                                : "Cancelado"}
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {canCancel && (
                      <div className="pt-1 flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={cancellingTicket}
                          onClick={() => setConfirmCancelOpen(true)}
                          className="h-8 px-3 text-xs font-semibold border-red-500/40 text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                        >
                          <Ban className="h-3.5 w-3.5 mr-1.5" />
                          Cancelar solicitação
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Dados e Anexos preenchidos na abertura */}
                <div className="shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 flex flex-col overflow-hidden shadow-xs">
                  <div className="shrink-0 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-4 w-4 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                          Dados da Solicitação
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {ticketDetalhe.respostas?.length || 0} campo(s) &bull;{" "}
                          {ticketDetalhe.anexos?.length || 0} anexo(s)
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setDadosClienteExpandidos((prev) => !prev)
                      }
                      className="h-7 px-2 text-xs text-zinc-500 dark:text-zinc-400 shrink-0"
                    >
                      {dadosClienteExpandidos ? (
                        <>
                          Recolher <ChevronUp className="h-3.5 w-3.5 ml-1" />
                        </>
                      ) : (
                        <>
                          Expandir <ChevronDown className="h-3.5 w-3.5 ml-1" />
                        </>
                      )}
                    </Button>
                  </div>

                  {dadosClienteExpandidos && (
                    <div className="p-3.5 sm:p-4 space-y-4">
                      {ticketDetalhe.respostas &&
                      ticketDetalhe.respostas.length > 0 ? (
                        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 px-3.5 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                          {ticketDetalhe.respostas.map((item, idx) => {
                            const valorFormatado = Array.isArray(item.resposta)
                              ? item.resposta.join(", ")
                              : typeof item.resposta === "object" &&
                                item.resposta !== null
                              ? JSON.stringify(item.resposta)
                              : String(item.resposta ?? "-");

                            return (
                              <div key={item.id || idx} className="py-2.5">
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-0.5">
                                  {item.titulo ||
                                    item.pergunta ||
                                    `Campo ${idx + 1}`}
                                </p>
                                <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words">
                                  {valorFormatado || "-"}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">
                          Nenhuma informação adicional preenchida no formulário.
                        </p>
                      )}

                      {ticketDetalhe.anexos &&
                        ticketDetalhe.anexos.length > 0 && (
                          <div className="space-y-2">
                            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              <Paperclip className="h-3.5 w-3.5 text-emerald-500" />
                              Anexos ({ticketDetalhe.anexos.length})
                            </span>

                            <div className="flex flex-wrap gap-2">
                              {ticketDetalhe.anexos.map((anexo, index) => {
                                const isImage =
                                  typeof anexo.tipo === "string" &&
                                  anexo.tipo.startsWith("image/");

                                if (isImage && anexo.url) {
                                  return (
                                    <button
                                      key={anexo.id || index}
                                      type="button"
                                      onClick={() => {
                                        const imageAnexos = ticketDetalhe.anexos
                                          .filter(
                                            (a) =>
                                              typeof a.tipo === "string" &&
                                              a.tipo.startsWith("image/") &&
                                              a.url
                                          )
                                          .map((a) => ({
                                            url: a.url,
                                            nome: a.nome,
                                          }));
                                        const startIdx = Math.max(
                                          0,
                                          imageAnexos.findIndex(
                                            (a) => a.url === anexo.url
                                          )
                                        );
                                        setZoomGallery({
                                          images: imageAnexos,
                                          index: startIdx,
                                        });
                                      }}
                                      className="block relative group overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-emerald-400/60 transition-colors w-20 h-20 shrink-0 bg-black/40"
                                      title="Clique para ampliar"
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={anexo.url}
                                        alt={anexo.nome || "Anexo"}
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  );
                                }

                                return (
                                  <a
                                    key={anexo.id || index}
                                    href={anexo.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-2.5 px-3 py-2 bg-zinc-100/80 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 rounded-xl hover:border-emerald-400/60 transition-colors text-sm text-zinc-700 dark:text-zinc-300 w-full group"
                                  >
                                    <div className="w-8 h-8 rounded-lg bg-zinc-200/70 dark:bg-white/5 flex items-center justify-center shrink-0">
                                      <FileText className="w-4 h-4 text-zinc-500 dark:text-zinc-400 group-hover:text-emerald-400" />
                                    </div>
                                    <div className="flex flex-col overflow-hidden">
                                      <span className="truncate font-medium text-zinc-900 dark:text-zinc-200 text-xs">
                                        {anexo.nome || `Anexo ${index + 1}`}
                                      </span>
                                      <span className="text-[10px] text-zinc-500">
                                        {formatFileSize(anexo.tamanho)}
                                      </span>
                                    </div>
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              </div>

              {/* COLUNA DIREITA: CHAT EM TEMPO REAL (SSE) */}
              <div className="flex-1 min-w-0 w-full lg:h-full flex flex-col min-h-0">
                <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 overflow-hidden shadow-xs">
                  {/* Header do Chat */}
                  <div className="shrink-0 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                        <MessageSquare className="w-4 h-4 text-emerald-500" />
                        Acompanhamento e Mensagens
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                          sseConnected
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        <Radio
                          className={`h-3 w-3 ${
                            sseConnected
                              ? "animate-pulse text-emerald-500"
                              : ""
                          }`}
                        />
                        {sseConnected
                          ? "Tempo Real (SSE Ativo)"
                          : sseError || "Conectando SSE..."}
                      </span>
                    </div>

                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {checkpoints.length} mensagem(ns)
                    </span>
                  </div>

                  {/* Lista de Mensagens */}
                  <div className="relative flex-1 min-h-0 flex flex-col">
                    <div
                      ref={chatScrollContainerRef}
                      onScroll={handleChatScroll}
                      onClick={() => {
                        if (contextMenu) setContextMenu(null);
                      }}
                      className="h-[380px] sm:h-[440px] lg:h-auto lg:flex-1 lg:min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2.5 bg-zinc-50/70 dark:bg-zinc-950/35"
                    >
                    {checkpoints.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-center py-14 px-4">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-3">
                          <MessageSquare className="h-6 w-6 text-emerald-500" />
                        </div>
                        <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                          Nenhuma mensagem registrada ainda
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mt-1">
                          {usuario?.canInteract
                            ? "Envie uma mensagem abaixo para conversar com a equipe de atendimento em tempo real."
                            : "As mensagens trocadas entre cliente e atendimento aparecerão aqui em tempo real."}
                        </p>
                      </div>
                    ) : (
                      checkpoints.map((cp, cpIdx) => {
                        const prevCp = cpIdx > 0 ? checkpoints[cpIdx - 1] : null;
                        const showDaySep =
                          !prevCp ||
                          getDayKey(prevCp.criadoEm) !==
                            getDayKey(cp.criadoEm);
                        const sameAuthorAsPrev =
                          Boolean(prevCp) &&
                          (prevCp.autorUid || prevCp.autorNome) ===
                            (cp.autorUid || cp.autorNome) &&
                          !showDaySep &&
                          new Date(cp.criadoEm).getTime() -
                            new Date(prevCp.criadoEm).getTime() <
                            5 * 60 * 1000;
                        const showHeader = !sameAuthorAsPrev;
                        const isMine =
                          Boolean(usuario?.uid) && cp.autorUid === usuario.uid;
                        const isHighlighted =
                          highlightedCheckpointId === cp.id;
                        const origemInfo = getAutorOrigemBadge(cp);
                        const authorKey =
                          cp.autorUid ||
                          cp.autorEmail ||
                          cp.autorNome ||
                          "anon";
                        const authorColor = isMine
                          ? {
                              avatarClass:
                                "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-500/40",
                              nameClass:
                                "text-emerald-700 dark:text-emerald-400",
                            }
                          : userColorMap.get(authorKey) || USER_CHAT_PALETTE[0];

                        const bubbleColorClasses = isMine
                          ? "border-emerald-500/35 dark:border-emerald-500/30 border-r-4 border-r-emerald-500 bg-emerald-600/15 dark:bg-emerald-700/35"
                          : `${authorColor.cardAccent} border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90`;

                        return (
                          <React.Fragment key={cp.id}>
                            {showDaySep && (
                              <div className="flex items-center gap-2 py-1.5">
                                <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                                <span className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/80 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-zinc-500 dark:text-zinc-400">
                                  {formatDayLabel(cp.criadoEm)}
                                </span>
                                <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                              </div>
                            )}
                            <motion.div
                              id={`checkpoint-${cp.id}`}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              className={`flex w-full ${
                                isMine ? "justify-end" : "justify-start"
                              }`}
                            >
                              <div
                                onContextMenu={(e) =>
                                  handleMessageContextMenu(e, cp)
                                }
                                className={`group relative w-fit min-w-[180px] max-w-[90%] md:max-w-[75%] rounded-2xl border px-3.5 py-2.5 transition-all duration-200 shadow-xs select-text ${
                                  isHighlighted
                                    ? "ring-2 ring-emerald-500 border-emerald-500 bg-emerald-500/20"
                                    : isMine
                                    ? `${bubbleColorClasses} rounded-tr-md`
                                    : `${bubbleColorClasses} rounded-tl-md`
                                }`}
                              >
                                {showHeader && (
                                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <div
                                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold border shrink-0 ${authorColor.avatarClass}`}
                                      >
                                        {(cp.autorNome || "U")
                                          .slice(0, 1)
                                          .toUpperCase()}
                                      </div>
                                      <span
                                        className={`text-xs font-bold leading-none ${authorColor.nameClass}`}
                                      >
                                        {cp.autorNome}
                                      </span>
                                      {isMine && (
                                        <span className="inline-flex items-center rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                                          Você
                                        </span>
                                      )}
                                      <span
                                        className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide ${origemInfo.badgeClass}`}
                                      >
                                        {origemInfo.label}
                                      </span>
                                    </div>
                                  </div>
                                )}

                                {!cp.excluido && cp.replyTo && cp.replyTo.id && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      scrollToCheckpoint(cp.replyTo.id)
                                    }
                                    className="mb-1.5 w-full text-left rounded-lg border-l-3 border-emerald-500 bg-black/5 dark:bg-black/25 px-2.5 py-1 text-[11px] transition hover:bg-emerald-500/15"
                                  >
                                    <span className="font-bold text-emerald-700 dark:text-emerald-300 block leading-tight">
                                      Em resposta a {cp.replyTo.autorNome}
                                    </span>
                                    <p className="text-zinc-600 dark:text-zinc-300 truncate">
                                      {cp.replyTo.texto || "[Mídia anexada]"}
                                    </p>
                                  </button>
                                )}

                                {cp.excluido ? (
                                  <p className="flex items-center gap-1.5 text-xs italic text-zinc-500 dark:text-zinc-400 py-0.5">
                                    <Ban className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                                    <span>
                                      Mensagem excluída por:{" "}
                                      <span className="font-medium not-italic text-zinc-700 dark:text-zinc-300">
                                        {cp.excluidoPorNome || "Analista"}
                                      </span>
                                    </span>
                                  </p>
                                ) : (
                                  cp.texto && (
                                    <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words [text-wrap:pretty] leading-relaxed">
                                      {cp.texto}
                                    </p>
                                  )
                                )}

                                {!cp.excluido &&
                                  cp.imagens &&
                                  cp.imagens.length > 0 &&
                                  (() => {
                                    const totalImgs = cp.imagens.length;
                                    const activeIdx = Math.min(
                                      activeImageByCheckpoint[cp.id] ?? 0,
                                      totalImgs - 1
                                    );
                                    const activeImg = cp.imagens[activeIdx];
                                    const goToImg = (nextIdx) => {
                                      const normalized =
                                        ((nextIdx % totalImgs) + totalImgs) %
                                        totalImgs;
                                      setActiveImageByCheckpoint((prev) => ({
                                        ...prev,
                                        [cp.id]: normalized,
                                      }));
                                    };

                                    return (
                                      <div className="mt-2 w-full max-w-[300px] sm:max-w-[340px] space-y-1.5">
                                        <div className="relative group/img overflow-hidden rounded-xl border border-emerald-500/25 dark:border-emerald-500/20 bg-zinc-950/10 shadow-xs">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setZoomGallery({
                                                images: cp.imagens.map((i) => ({
                                                  url: i.url,
                                                  nome: i.nome,
                                                })),
                                                index: activeIdx,
                                              })
                                            }
                                            className="relative block h-44 w-full overflow-hidden bg-zinc-900/20"
                                            title="Clique para ampliar a imagem"
                                          >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                              src={activeImg.url}
                                              alt={
                                                activeImg.nome ||
                                                "Imagem do chat"
                                              }
                                              className="h-44 w-full object-cover transition duration-200 group-hover/img:scale-105"
                                            />
                                          </button>

                                          {totalImgs > 1 && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  goToImg(activeIdx - 1);
                                                }}
                                                className="absolute left-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-md"
                                              >
                                                <ChevronLeft className="h-4 w-4" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  goToImg(activeIdx + 1);
                                                }}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-md"
                                              >
                                                <ChevronRight className="h-4 w-4" />
                                              </button>
                                              <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                                                {activeIdx + 1} / {totalImgs}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })()}

                                {!cp.excluido &&
                                  cp.arquivos &&
                                  cp.arquivos.length > 0 && (
                                    <div className="mt-2 space-y-1.5">
                                      {cp.arquivos.map((arq, arqIdx) => {
                                        const ext =
                                          typeof arq.nome === "string" &&
                                          arq.nome.includes(".")
                                            ? arq.nome
                                                .split(".")
                                                .pop()
                                                .toUpperCase()
                                                .slice(0, 5)
                                            : "ARQ";
                                        return (
                                          <a
                                            key={`${cp.id}_arq_${arqIdx}`}
                                            href={arq.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-center justify-between gap-2.5 rounded-lg border border-emerald-500/25 bg-black/5 dark:bg-black/25 px-2.5 py-1.5 text-xs transition hover:border-emerald-500/50 hover:bg-emerald-500/10"
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <span className="inline-flex h-7 px-2 items-center justify-center rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                                                {ext}
                                              </span>
                                              <div className="min-w-0">
                                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                                  {arq.nome ||
                                                    "Documento anexado"}
                                                </p>
                                                <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                                  {formatFileSize(arq.tamanho)}
                                                </span>
                                              </div>
                                            </div>
                                            <ExternalLink className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                          </a>
                                        );
                                      })}
                                    </div>
                                  )}

                                {!cp.excluido && cp.audio && cp.audio.url && (
                                  <CustomChatAudioPlayer
                                    src={cp.audio.url}
                                    tamanho={cp.audio.tamanho}
                                  />
                                )}

                                <div className="mt-1 flex items-center justify-end gap-1.5">
                                  {cp.editado && !cp.excluido && (
                                    <span className="text-[10px] italic text-zinc-500 dark:text-zinc-400">
                                      (editado)
                                    </span>
                                  )}
                                  <span className="text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                    {formatTimeBr(cp.criadoEm)}
                                  </span>
                                </div>
                              </div>
                            </motion.div>
                          </React.Fragment>
                        );
                      })
                    )}
                    </div>

                    {/* Botão flutuante para voltar à última mensagem / aviso de novas mensagens */}
                    <AnimatePresence>
                      {(showScrollBottomBtn || newMessagesCount > 0) && (
                        <motion.button
                          type="button"
                          initial={{ opacity: 0, y: 8, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.95 }}
                          transition={{ duration: 0.15 }}
                          onClick={() => scrollToChatBottom(true)}
                          className={`absolute bottom-3 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md transition cursor-pointer ${
                            newMessagesCount > 0
                              ? "border-emerald-500/60 bg-emerald-600 text-white hover:bg-emerald-500"
                              : "border-zinc-300 dark:border-zinc-700 bg-white/95 dark:bg-zinc-900/95 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          }`}
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>
                            {newMessagesCount > 0
                              ? newMessagesCount === 1
                                ? "1 nova mensagem"
                                : `${newMessagesCount} novas mensagens`
                              : "Ir para a última"}
                          </span>
                        </motion.button>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* RODAPÉ DO CHAT: Compositor para o cliente OU aviso somente leitura para observador interno */}
                  {usuario?.canInteract ? (
                    <form
                      onSubmit={handleSendMessage}
                      className="shrink-0 p-3 border-t border-zinc-200/70 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/75 space-y-2"
                    >
                      {replyingTo && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border-l-4 border-emerald-500 bg-emerald-500/10 px-3 py-1.5 text-xs">
                          <div className="min-w-0">
                            <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                              <Reply className="h-3.5 w-3.5" />
                              Respondendo a {replyingTo.autorNome}
                            </span>
                            <p className="text-zinc-600 dark:text-zinc-300 truncate">
                              {replyingTo.texto || "[Mídia anexada]"}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setReplyingTo(null)}
                            className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      )}

                      {(selectedFilePreviews.length > 0 ||
                        audioSelecionado) && (
                        <div className="flex items-center gap-2 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-2">
                          {selectedFilePreviews.map((item, idx) =>
                            item.isImage && item.previewUrl ? (
                              <div
                                key={`${item.name}_${idx}`}
                                className="relative flex h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-900"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.previewUrl}
                                  alt={item.name}
                                  className="h-14 w-14 object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSelectedFile(idx)}
                                  className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </div>
                            ) : (
                              <div
                                key={`${item.name}_${idx}`}
                                className="flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs shrink-0"
                              >
                                <FileText className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                <div className="max-w-[150px]">
                                  <p className="truncate font-semibold text-zinc-800 dark:text-zinc-200">
                                    {item.name}
                                  </p>
                                  <span className="text-[10px] text-zinc-500">
                                    {formatFileSize(item.size)}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSelectedFile(idx)}
                                  className="text-zinc-400 hover:text-red-500"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )
                          )}

                          {audioSelecionado && (
                            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 shrink-0">
                              <Volume2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                              <span className="max-w-[180px] truncate font-semibold">
                                Áudio pronto (
                                {formatFileSize(audioSelecionado.size)})
                              </span>
                              <button
                                type="button"
                                onClick={() => setAudioSelecionado(null)}
                                className="text-emerald-700 dark:text-emerald-300 hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        onChange={handleSelectFiles}
                        className="hidden"
                      />

                      <div className="flex items-end gap-2">
                        <div className="flex-1 flex items-end gap-1.5 rounded-2xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950/70 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-emerald-500/30 focus-within:border-emerald-500/50 transition">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={sendingMessage || isRecordingAudio}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition"
                            title="Anexar arquivos, imagens ou áudio"
                          >
                            <Paperclip className="h-4 w-4" />
                          </button>

                          {isRecordingAudio ? (
                            <div className="flex-1 flex items-center justify-between gap-2 px-2 py-1 text-xs">
                              <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-semibold">
                                <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />
                                <span>
                                  Gravando áudio...{" "}
                                  {formatDuration(recordingSeconds)}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={handleCancelAudioRecording}
                                  className="rounded-lg px-2 py-0.5 text-[11px] font-medium text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={handleStopAudioRecording}
                                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-red-700"
                                >
                                  <Square className="h-2.5 w-2.5 fill-current" />
                                  Concluir
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex-1 min-w-0">
                              <Label
                                htmlFor="cliente-chat-textarea"
                                className="sr-only"
                              >
                                Enviar mensagem
                              </Label>
                              <textarea
                                id="cliente-chat-textarea"
                                rows={1}
                                value={textoMensagem}
                                onChange={(e) =>
                                  setTextoMensagem(e.target.value)
                                }
                                onPaste={handlePasteClipboard}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSendMessage();
                                  }
                                }}
                                placeholder="Digite uma mensagem ou cole um arquivo (Ctrl+V)..."
                                className="w-full max-h-28 min-h-[32px] resize-none bg-transparent px-1 py-1 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none leading-snug"
                              />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={
                              isRecordingAudio
                                ? handleStopAudioRecording
                                : handleStartAudioRecording
                            }
                            disabled={sendingMessage}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
                              isRecordingAudio
                                ? "bg-red-600 text-white animate-pulse"
                                : "text-zinc-500 hover:bg-zinc-200/70 hover:text-emerald-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-emerald-400"
                            }`}
                            title={
                              isRecordingAudio
                                ? "Concluir gravação"
                                : "Gravar áudio"
                            }
                          >
                            <Mic className="h-4 w-4" />
                          </button>
                        </div>

                        <Button
                          type="submit"
                          disabled={
                            sendingMessage ||
                            isRecordingAudio ||
                            (!textoMensagem.trim() &&
                              arquivosSelecionados.length === 0 &&
                              !audioSelecionado)
                          }
                          className="h-10 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shrink-0"
                        >
                          {sendingMessage ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <>
                              <Send className="h-4 w-4 mr-1.5" />
                              Enviar
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="shrink-0 px-4 py-3 border-t border-zinc-200/70 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-900/90 flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                      <Eye className="h-4 w-4 text-blue-500 shrink-0" />
                      <span>
                        Modo visualização (usuário interno): você pode acompanhar
                        esta solicitação em tempo real, mas não pode enviar
                        mensagens ou alterar o status.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Menu de contexto simplificado (Responder, Copiar texto, Copiar imagem) */}
        <AnimatePresence>
          {contextMenu && contextMenu.checkpoint && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.12 }}
              style={{ top: contextMenu.y, left: contextMenu.x }}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-50 w-52 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 p-1.5 shadow-2xl backdrop-blur-md space-y-0.5"
            >
              <div className="px-2.5 py-1 border-b border-zinc-200/70 dark:border-zinc-800/70 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block truncate">
                  Mensagem de {contextMenu.checkpoint.autorNome}
                </span>
              </div>

              {usuario?.canInteract && (
                <button
                  type="button"
                  onClick={() => {
                    setReplyingTo(contextMenu.checkpoint);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300 transition"
                >
                  <Reply className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Responder mensagem</span>
                </button>
              )}

              {contextMenu.checkpoint.texto && (
                <button
                  type="button"
                  onClick={() => {
                    handleCopyText(contextMenu.checkpoint);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
                >
                  <Copy className="h-3.5 w-3.5 text-zinc-500" />
                  <span>Copiar texto</span>
                </button>
              )}

              {contextMenu.checkpoint.imagens &&
                contextMenu.checkpoint.imagens.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const cp = contextMenu.checkpoint;
                      const currentIdx = Math.min(
                        activeImageByCheckpoint[cp.id] ?? 0,
                        cp.imagens.length - 1
                      );
                      handleCopyImage(
                        cp.imagens[currentIdx].url,
                        `${cp.id}_img_${currentIdx}`
                      );
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-zinc-500" />
                    <span>Copiar imagem</span>
                  </button>
                )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modal de confirmação de cancelamento */}
        <AnimatePresence>
          {confirmCancelOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!cancellingTicket) setConfirmCancelOpen(false);
              }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 shadow-2xl space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-600 dark:text-red-400">
                    <Ban className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      Cancelar solicitação
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Tem certeza que deseja cancelar a solicitação{" "}
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {ticketDetalhe.protocolo}
                      </span>
                      ? Após cancelada, ela não poderá ser reaberta.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={cancellingTicket}
                    onClick={() => setConfirmCancelOpen(false)}
                    className="h-8 px-3 text-xs"
                  >
                    Voltar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={cancellingTicket}
                    onClick={handleConfirmCancelTicket}
                    className="h-8 px-3 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                  >
                    {cancellingTicket ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    ) : (
                      <Ban className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Confirmar cancelamento
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modal de zoom para imagens */}
        <AnimatePresence>
          {zoomGallery &&
            Array.isArray(zoomGallery.images) &&
            zoomGallery.images.length > 0 &&
            (() => {
              const totalZoom = zoomGallery.images.length;
              const currentZoomIdx = Math.min(
                zoomGallery.index ?? 0,
                totalZoom - 1
              );
              const currentZoomImg = zoomGallery.images[currentZoomIdx];
              const navigateZoom = (delta) => {
                setZoomGallery((prev) => {
                  if (!prev) return null;
                  const nextIdx =
                    ((prev.index + delta) % prev.images.length +
                      prev.images.length) %
                    prev.images.length;
                  return { ...prev, index: nextIdx };
                });
              };

              return (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setZoomGallery(null)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
                >
                  <motion.div
                    initial={{ scale: 0.95 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0.95 }}
                    onClick={(e) => e.stopPropagation()}
                    className="relative max-w-4xl w-full max-h-[90vh] rounded-2xl border border-zinc-800 bg-zinc-950 p-3 shadow-2xl flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-4 px-2 py-1">
                      <span className="text-xs font-semibold text-zinc-200 truncate">
                        {currentZoomImg.nome || "Visualização de Imagem"}
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleCopyImage(currentZoomImg.url, "zoom_modal")
                          }
                          className="h-7 text-xs border-zinc-700 text-zinc-200"
                        >
                          {copiedImageKey === "zoom_modal" ? (
                            <>
                              <Check className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                              Copiada!
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 mr-1" />
                              Copiar Imagem
                            </>
                          )}
                        </Button>
                        <button
                          type="button"
                          onClick={() => setZoomGallery(null)}
                          className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="relative overflow-hidden flex items-center justify-center bg-black/50 rounded-xl min-h-[280px] max-h-[74vh]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={currentZoomImg.url}
                        alt={currentZoomImg.nome || "Imagem ampliada"}
                        className="max-h-[72vh] w-auto rounded-xl object-contain"
                      />

                      {totalZoom > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => navigateZoom(-1)}
                            className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white border border-zinc-700 hover:bg-emerald-600 transition"
                          >
                            <ChevronLeft className="h-5 w-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigateZoom(1)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white border border-zinc-700 hover:bg-emerald-600 transition"
                          >
                            <ChevronRight className="h-5 w-5" />
                          </button>
                        </>
                      )}
                    </div>
                  </motion.div>
                </motion.div>
              );
            })()}
        </AnimatePresence>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VISÃO 1: HISTÓRICO / LISTAGEM DE SOLICITAÇÕES DO CLIENTE
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Tickets</span>
            <span>&bull;</span>
            <span>Histórico de Solicitações</span>
            {clienteContexto?.nome && (
              <>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-bold normal-case tracking-normal text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        clienteContexto.corSistema || "#3b82f6",
                    }}
                  />
                  {clienteContexto.nome}
                </span>
              </>
            )}
            {usuario?.timeCliente && (
              <>
                <span>&bull;</span>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-emerald-700 dark:text-emerald-300">
                  Time: {usuario.timeCliente}
                </span>
              </>
            )}
            {usuario?.isReadOnlyObserver && (
              <>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-blue-700 dark:text-blue-300">
                  <Eye className="h-3 w-3" />
                  Modo Visualização
                </span>
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Ticket className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Minhas Solicitações
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {usuario?.isReadOnlyObserver
              ? "Visualização interna das solicitações dos clientes em modo somente leitura."
              : "Acompanhe o andamento das suas solicitações, troque mensagens em tempo real com o atendimento ou realize cancelamentos."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {usuario?.canInteract && (
            <Button asChild className="h-9 text-xs font-semibold">
              <Link href="/tickets/cliente/nova">
                <Plus className="h-4 w-4 mr-1.5" />
                Nova Solicitação
              </Link>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={carregarHistorico}
            disabled={loadingLista}
            className="h-9 text-xs"
          >
            <RefreshCw
              className={cn("h-4 w-4 mr-1.5", loadingLista && "animate-spin")}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Filtros */}
      <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-2xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              <Filter className="h-4 w-4 text-zinc-500" />
              <span>Filtros</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar protocolo, título, cidade..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>

              {temFiltrosAtivos && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFiltroClienteId("");
                    setFiltroTime("");
                    setFiltroStatus("");
                    setSearchQuery("");
                  }}
                  className="h-8 px-2.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  Limpar
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {usuario?.isReadOnlyObserver && (
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-500">Cliente</Label>
                <SearchableSelect
                  value={filtroClienteId}
                  onOpenChange={handleLoadClientesOnOpen}
                  loading={loadingClientes}
                  onValueChange={(val) => {
                    setFiltroClienteId(val || "");
                    setFiltroTime("");
                  }}
                  options={clientesDisponiveis.map((c) => ({
                    value: c.id,
                    label: c.nome,
                    color: c.corSistema,
                  }))}
                  placeholder="Todos os clientes..."
                  searchPlaceholder="Buscar cliente..."
                  emptyMessage="Nenhum cliente encontrado."
                  clearOptionLabel="Todos os clientes"
                  clearOptionValue=""
                  allowClear
                  icon={Building}
                  className="h-9 text-xs"
                />
              </div>
            )}

            {timesVisiveis.length > 1 && (
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-500">Time</Label>
                <SearchableSelect
                  value={filtroTime}
                  onValueChange={(val) => setFiltroTime(val || "")}
                  options={timesVisiveis.map((t) => ({
                    value: t,
                    label: t,
                  }))}
                  placeholder="Todos os times..."
                  searchPlaceholder="Buscar time..."
                  emptyMessage="Nenhum time encontrado."
                  clearOptionLabel="Todos os times visíveis"
                  clearOptionValue=""
                  allowClear
                  icon={Users}
                  className="h-9 text-xs"
                />
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-[11px] text-zinc-500">Status</Label>
              <SearchableSelect
                value={filtroStatus}
                onValueChange={(val) => setFiltroStatus(val || "")}
                options={[
                  { value: "pendente", label: "Pendente" },
                  { value: "análise", label: "Análise" },
                  { value: "campo", label: "Campo" },
                  { value: "concluído", label: "Concluído" },
                  { value: "cancelado", label: "Cancelado" },
                ]}
                placeholder="Todos os status..."
                searchPlaceholder="Buscar status..."
                emptyMessage="Nenhum status encontrado."
                clearOptionLabel="Todos os status"
                clearOptionValue=""
                allowClear
                icon={CheckCircle2}
                className="h-9 text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de solicitações */}
      <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Solicitações encontradas ({totalEncontrados})
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Página <strong>{safePage}</strong> de{" "}
              <strong>{totalPages}</strong>
            </span>
          </div>
        </CardHeader>

        <CardContent className="pt-0 space-y-4">
          {erroLista ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 flex items-center gap-3 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{erroLista}</span>
            </div>
          ) : loadingLista ? (
            <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span className="text-xs">
                Carregando histórico de solicitações...
              </span>
            </div>
          ) : paginatedTickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
              <Ticket className="h-8 w-8 text-zinc-400 mb-2" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Nenhuma solicitação encontrada
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {temFiltrosAtivos
                  ? "Nenhuma solicitação corresponde aos filtros aplicados."
                  : "Ainda não há solicitações visíveis para o seu cliente/time."}
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="text-xs font-semibold">
                        Protocolo
                      </TableHead>
                      {usuario?.isReadOnlyObserver && (
                        <TableHead className="text-xs font-semibold">
                          Cliente
                        </TableHead>
                      )}
                      <TableHead className="text-xs font-semibold">
                        Solicitação
                      </TableHead>
                      <TableHead className="text-xs font-semibold">
                        Time
                      </TableHead>
                      <TableHead className="text-xs font-semibold">
                        Localidade
                      </TableHead>
                      <TableHead className="text-xs font-semibold">
                        Abertura
                      </TableHead>
                      <TableHead className="text-xs font-semibold">
                        Atualização
                      </TableHead>
                      <TableHead className="text-xs font-semibold">
                        Status
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedTickets.map((tk) => {
                      const stInfo = getClientStatusBadgeInfo(tk);
                      return (
                        <TableRow
                          key={tk.id}
                          onClick={() => openTicketDetail(tk.id)}
                          className="cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60 transition"
                        >
                          <TableCell className="font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                            {tk.protocolo}
                          </TableCell>
                          {usuario?.isReadOnlyObserver && (
                            <TableCell className="text-xs">
                              <div className="inline-flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
                                <span
                                  className="h-2 w-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor:
                                      tk.clienteCor || "#3b82f6",
                                  }}
                                />
                                <span className="truncate max-w-[140px]">
                                  {tk.clienteNome}
                                </span>
                              </div>
                            </TableCell>
                          )}
                          <TableCell>
                            <div className="space-y-0.5 max-w-xs">
                              <p className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                {tk.titulo}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {tk.solicitacaoNome}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                            {tk.timeCliente || "-"}
                          </TableCell>
                          <TableCell className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                            {tk.cidadeUf && tk.cidadeUf !== "-"
                              ? tk.cidadeUf
                              : "-"}
                          </TableCell>
                          <TableCell className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                            {formatDateTimeBr(tk.dataAbertura)}
                          </TableCell>
                          <TableCell className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                            {tk.ultimaAtualizacao
                              ? formatDateTimeBr(tk.ultimaAtualizacao)
                              : "-"}
                          </TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize whitespace-nowrap",
                                stInfo.className
                              )}
                            >
                              {stInfo.label}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="h-8 px-2.5 text-xs"
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    className="h-8 px-2.5 text-xs"
                  >
                    Próxima
                    <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
