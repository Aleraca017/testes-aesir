"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Ticket,
  ArrowLeft,
  Clock,
  UserCheck,
  UserPlus,
  Users,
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
  Bookmark,
  StickyNote,
  Save,
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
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
  UserX,
  RotateCcw,
  Lock,
  PauseCircle,
  GitBranch,
  SkipForward,
  Coins,
  Pencil,
  Eye,
  EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { PagamentosPanel } from "@/components/pagamentos/pagamentos-panel";
import { TicketAdminEditSheet } from "@/components/tickets/ticket-admin-edit-sheet";
import { PAGAMENTO_ORIGENS } from "@/lib/pagamentos";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  computeTicketTrilhaState,
  resolveTicketStatusDisplay,
  getTrilhaColorConfig,
  getStatusMacroConfig,
  doesOptionRequireConclusao,
  getTiposConclusaoForOption,
} from "@/lib/solicitacao-trilha";
import {
  normalizeTicketAnalistas,
  isUserInTicketAnalistas,
} from "@/lib/ticket-analistas";
import {
  CLOUD_RUN_SSE_CLIENT_ROLLOVER_MS,
  playTicketNotificationSound,
  showBrowserTicketNotification,
  buildTicketMessagePreview,
  subscribeNotificacoesUpdated,
} from "@/lib/ticket-notifications";

const MARCO_CORES = [
  {
    id: "amber",
    label: "Amarelo",
    badgeClass:
      "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  {
    id: "blue",
    label: "Azul",
    badgeClass:
      "border-blue-500/40 bg-blue-500/15 text-blue-800 dark:text-blue-300",
    dotClass: "bg-blue-500",
  },
  {
    id: "emerald",
    label: "Verde",
    badgeClass:
      "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  {
    id: "red",
    label: "Vermelho",
    badgeClass:
      "border-red-500/40 bg-red-500/15 text-red-800 dark:text-red-300",
    dotClass: "bg-red-500",
  },
  {
    id: "purple",
    label: "Roxo",
    badgeClass:
      "border-purple-500/40 bg-purple-500/15 text-purple-800 dark:text-purple-300",
    dotClass: "bg-purple-500",
  },
];

function getMarcoColorConfig(corId) {
  return MARCO_CORES.find((c) => c.id === corId) || MARCO_CORES[0];
}

// Paleta de cores para diferenciar visualmente múltiplos usuários (internos, clientes ou externos) no chat
const USER_CHAT_PALETTE = [
  {
    id: "sky",
    cardBorder: "border-sky-500/35 dark:border-sky-500/30",
    cardAccent: "border-l-4 border-l-sky-500",
    cardAccentRight: "border-r-4 border-r-sky-500",
    cardBg: "bg-sky-500/[0.04] dark:bg-sky-500/[0.07]",
    avatarClass:
      "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40",
    nameClass: "text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  {
    id: "violet",
    cardBorder: "border-violet-500/35 dark:border-violet-500/30",
    cardAccent: "border-l-4 border-l-violet-500",
    cardAccentRight: "border-r-4 border-r-violet-500",
    cardBg: "bg-violet-500/[0.04] dark:bg-violet-500/[0.07]",
    avatarClass:
      "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/40",
    nameClass: "text-violet-700 dark:text-violet-300",
    dotClass: "bg-violet-500",
  },
  {
    id: "emerald",
    cardBorder: "border-emerald-500/35 dark:border-emerald-500/30",
    cardAccent: "border-l-4 border-l-emerald-500",
    cardAccentRight: "border-r-4 border-r-emerald-500",
    cardBg: "bg-emerald-500/[0.04] dark:bg-emerald-500/[0.07]",
    avatarClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40",
    nameClass: "text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  {
    id: "rose",
    cardBorder: "border-rose-500/35 dark:border-rose-500/30",
    cardAccent: "border-l-4 border-l-rose-500",
    cardAccentRight: "border-r-4 border-r-rose-500",
    cardBg: "bg-rose-500/[0.04] dark:bg-rose-500/[0.07]",
    avatarClass:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40",
    nameClass: "text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
  {
    id: "cyan",
    cardBorder: "border-cyan-500/35 dark:border-cyan-500/30",
    cardAccent: "border-l-4 border-l-cyan-500",
    cardAccentRight: "border-r-4 border-r-cyan-500",
    cardBg: "bg-cyan-500/[0.04] dark:bg-cyan-500/[0.07]",
    avatarClass:
      "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40",
    nameClass: "text-cyan-700 dark:text-cyan-300",
    dotClass: "bg-cyan-500",
  },
  {
    id: "fuchsia",
    cardBorder: "border-fuchsia-500/35 dark:border-fuchsia-500/30",
    cardAccent: "border-l-4 border-l-fuchsia-500",
    cardAccentRight: "border-r-4 border-r-fuchsia-500",
    cardBg: "bg-fuchsia-500/[0.04] dark:bg-fuchsia-500/[0.07]",
    avatarClass:
      "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/40",
    nameClass: "text-fuchsia-700 dark:text-fuchsia-300",
    dotClass: "bg-fuchsia-500",
  },
  {
    id: "orange",
    cardBorder: "border-orange-500/35 dark:border-orange-500/30",
    cardAccent: "border-l-4 border-l-orange-500",
    cardAccentRight: "border-r-4 border-r-orange-500",
    cardBg: "bg-orange-500/[0.04] dark:bg-orange-500/[0.07]",
    avatarClass:
      "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40",
    nameClass: "text-orange-700 dark:text-orange-300",
    dotClass: "bg-orange-500",
  },
  {
    id: "teal",
    cardBorder: "border-teal-500/35 dark:border-teal-500/30",
    cardAccent: "border-l-4 border-l-teal-500",
    cardAccentRight: "border-r-4 border-r-teal-500",
    cardBg: "bg-teal-500/[0.04] dark:bg-teal-500/[0.07]",
    avatarClass:
      "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/40",
    nameClass: "text-teal-700 dark:text-teal-300",
    dotClass: "bg-teal-500",
  },
  {
    id: "indigo",
    cardBorder: "border-indigo-500/35 dark:border-indigo-500/30",
    cardAccent: "border-l-4 border-l-indigo-500",
    cardAccentRight: "border-r-4 border-r-indigo-500",
    cardBg: "bg-indigo-500/[0.04] dark:bg-indigo-500/[0.07]",
    avatarClass:
      "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/40",
    nameClass: "text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  {
    id: "lime",
    cardBorder: "border-lime-500/35 dark:border-lime-500/30",
    cardAccent: "border-l-4 border-l-lime-500",
    cardAccentRight: "border-r-4 border-r-lime-500",
    cardBg: "bg-lime-500/[0.04] dark:bg-lime-500/[0.07]",
    avatarClass:
      "bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/40",
    nameClass: "text-lime-700 dark:text-lime-300",
    dotClass: "bg-lime-500",
  },
];

function isSystemCheckpoint(cp) {
  return (
    String(cp?.tipo || "").toLowerCase() === "sistema" ||
    String(cp?.autorOrigem || "").toLowerCase() === "sistema"
  );
}

function getSystemLogConfig(eventoTipo) {
  switch (String(eventoTipo || "").toLowerCase()) {
    case "analista_assumiu":
      return {
        icon: UserCheck,
        pillClass:
          "border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-800 dark:text-emerald-300",
      };
    case "analista_saiu":
      return {
        icon: UserX,
        pillClass:
          "border-amber-500/25 bg-amber-500/[0.08] text-amber-800 dark:text-amber-300",
      };
    case "analista_alterado":
      return {
        icon: Users,
        pillClass:
          "border-blue-500/25 bg-blue-500/[0.08] text-blue-800 dark:text-blue-300",
      };
    case "status_alterado":
      return {
        icon: GitBranch,
        pillClass:
          "border-zinc-300/80 dark:border-zinc-700/80 bg-zinc-200/60 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300",
      };
    default:
      return {
        icon: Clock,
        pillClass:
          "border-zinc-300/80 dark:border-zinc-700/80 bg-zinc-200/60 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300",
      };
  }
}

// Configuração dos grupos de origem (Interno, Cliente e futuramente Externo)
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
    label: "Interno",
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
    const nextRate =
      playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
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
          if (Number.isFinite(dur) && dur > 0) {
            setDuration(dur);
          }
        }}
        onDurationChange={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setDuration(dur);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        className="hidden"
      />

      {/* Botão Play / Pause circular verde esmeralda */}
      <Tooltip
        content={isPlaying ? "Pausar áudio" : "Reproduzir áudio"}
        className="inline-flex shrink-0"
      >
        <button
          type="button"
          onClick={togglePlay}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-xs transition"
        >
          {isPlaying ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current translate-x-0.5" />
          )}
        </button>
      </Tooltip>

      {/* Barras de onda interativas + Tempo */}
      <div className="flex-1 min-w-0 space-y-1">
        <Tooltip
          content="Clique para avançar ou retroceder o áudio"
          className="block w-full"
        >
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
        </Tooltip>

        <div className="flex items-center justify-between text-[10px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
          <span>
            {formatDuration(currentTime)}
            {duration > 0 ? ` / ${formatDuration(duration)}` : ""}
          </span>
          {tamanho ? <span>{formatFileSize(tamanho)}</span> : null}
        </div>
      </div>

      {/* Seletor de velocidade (1x / 1.5x / 2x) */}
      <Tooltip
        content="Alterar velocidade de reprodução"
        className="inline-flex shrink-0"
      >
        <button
          type="button"
          onClick={handleCycleSpeed}
          className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition"
        >
          {playbackRate}x
        </button>
      </Tooltip>
    </div>
  );
}

const GLOBAL_EXCEPTION_ACTIONS = [
  {
    id: "suspenso",
    label: "Suspenso",
    shortLabel: "Suspenso",
    icon: PauseCircle,
    cor: "orange",
  },
  {
    id: "cancelado interno",
    label: "Cancelado Interno",
    shortLabel: "Cancel. Interno",
    icon: Ban,
    cor: "red",
  },
  {
    id: "cancelado cliente",
    label: "Cancelado Cliente",
    shortLabel: "Cancel. Cliente",
    icon: UserX,
    cor: "red",
  },
];

export default function TratativaDetalheTicketPage() {
  const params = useParams();
  const ticketId = params?.id || "";
  const { apiFetch } = useApiAuth();

  // Estados gerais do ticket
  const [ticket, setTicket] = useState(null);
  const [usuarioAtual, setUsuarioAtual] = useState(null);
  const [loadingTicket, setLoadingTicket] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [feedbackToast, setFeedbackToast] = useState("");

  // Controle de exibição dos dados preenchidos pelo cliente e anexos (na coluna esquerda, inicia expandido em sua área dedicada)
  const [dadosClienteExpandidos, setDadosClienteExpandidos] = useState(true);

  // Bloco de notas interno, Marcos e Sheet de Pagamentos
  const [marcosOpen, setMarcosOpen] = useState(false);
  const [notepadOpen, setNotepadOpen] = useState(false);
  const [pagamentosOpen, setPagamentosOpen] = useState(false);
  const [pagamentosCount, setPagamentosCount] = useState(0);
  const [adminEditOpen, setAdminEditOpen] = useState(false);
  const [revealedDeletedIds, setRevealedDeletedIds] = useState({});
  const [deletingCheckpointId, setDeletingCheckpointId] = useState(null);
  const [ticketNotifEnabled, setTicketNotifEnabled] = useState(false);
  const ticketRef = useRef(null);
  const usuarioAtualRef = useRef(null);
  const ticketNotifEnabledRef = useRef(false);
  const seenCheckpointIdsRef = useRef(new Set());
  const checkpointsInitializedRef = useRef(false);

  useEffect(() => {
    ticketRef.current = ticket;
  }, [ticket]);

  useEffect(() => {
    usuarioAtualRef.current = usuarioAtual;
  }, [usuarioAtual]);

  useEffect(() => {
    ticketNotifEnabledRef.current = ticketNotifEnabled;
  }, [ticketNotifEnabled]);

  useEffect(() => {
    return subscribeNotificacoesUpdated((notificacoes) => {
      if (typeof notificacoes?.tickets === "boolean") {
        setTicketNotifEnabled(notificacoes.tickets);
      }
    });
  }, []);
  const [notepadText, setNotepadText] = useState("");
  const [savingNotepad, setSavingNotepad] = useState(false);
  const [notepadSavedAt, setNotepadSavedAt] = useState(null);

  // Menu de contexto do botão direito nas mensagens (Copiar texto, Copiar imagem, Responder, Criar/Editar Marco)
  const [contextMenu, setContextMenu] = useState(null); // { x, y, checkpoint }

  // Atualização de status / assumir ticket (suporta trilha personalizada e fluxo padrão)
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState(null); // null | { kind: "option", optionId, etapaIndex, nome, statusMacro, ticketStatusValue, cor } | { kind: "global", status }
  const [selectedConclusao, setSelectedConclusao] = useState("");

  // Estados do Chat (SSE Checkpoints)
  const [checkpoints, setCheckpoints] = useState([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [sseError, setSseError] = useState("");
  const [highlightedCheckpointId, setHighlightedCheckpointId] = useState(null);

  // Estados do Compositor de Checkpoint
  const [textoMensagem, setTextoMensagem] = useState("");
  const [arquivosSelecionados, setArquivosSelecionados] = useState([]);
  const [audioSelecionado, setAudioSelecionado] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [sendingCheckpoint, setSendingCheckpoint] = useState(false);

  // Gravação de Áudio via navegador
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const mediaStreamRef = useRef(null);

  // Edição inline de Marco em uma mensagem existente
  const [editingMarcoCheckpointId, setEditingMarcoCheckpointId] =
    useState(null);
  const [editMarcoTitulo, setEditMarcoTitulo] = useState("");
  const [editMarcoCor, setEditMarcoCor] = useState("amber");
  const [savingMarcoId, setSavingMarcoId] = useState(null);

  // Feedback de cópia (imagem no modal)
  const [copiedImageKey, setCopiedImageKey] = useState(null);

  // Modal de zoom para imagem (com navegação entre imagens do mesmo grupo)
  const [zoomGallery, setZoomGallery] = useState(null); // { images: [{ url, nome }], index: 0 }

  // Índice ativo do carrossel de imagens por checkpoint (quando um checkpoint tem > 1 imagem)
  const [activeImageByCheckpoint, setActiveImageByCheckpoint] = useState({});

  // Pré-visualização dos arquivos selecionados no compositor (imagens geram previewUrl, demais arquivos mostram card)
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

  useEscapeToClose(Boolean(contextMenu), () => setContextMenu(null));
  useEscapeToClose(
    Boolean(
      zoomGallery &&
        Array.isArray(zoomGallery.images) &&
        zoomGallery.images.length > 0
    ),
    () => setZoomGallery(null)
  );

  // Fecha o menu de contexto do botão direito ao clicar fora
  useEffect(() => {
    if (!contextMenu) return;
    const handleClose = () => setContextMenu(null);
    window.addEventListener("click", handleClose);
    return () => {
      window.removeEventListener("click", handleClose);
    };
  }, [contextMenu]);

  // Refs de inputs e scroll
  const fileInputRef = useRef(null);
  const chatScrollContainerRef = useRef(null);
  const initialScrollDoneRef = useRef(false);

  const showToast = (msg) => {
    setFeedbackToast(msg);
    setTimeout(() => {
      setFeedbackToast((prev) => (prev === msg ? "" : prev));
    }, 3200);
  };

  // 1. Carrega os dados principais do ticket
  useEffect(() => {
    if (!ticketId) return;
    let active = true;

    async function loadTicketDetails() {
      try {
        const res = await apiFetch(
          `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}`
        );
        const data = await res.json();

        if (!active) return;

        if (!res.ok) {
          setErrorMsg(
            data?.error || "Não foi possível carregar os dados da solicitação."
          );
          setLoadingTicket(false);
          return;
        }

        setTicket(data.ticket || null);
        setPagamentosCount(
          typeof data.ticket?.pagamentosCount === "number"
            ? data.ticket.pagamentosCount
            : 0
        );
        setUsuarioAtual(data.usuario || null);
        if (typeof data.usuario?.notificacoes?.tickets === "boolean") {
          setTicketNotifEnabled(data.usuario.notificacoes.tickets);
        }
        setNotepadText(data.ticket?.blocoNotasInterno || "");
        setSelectedTarget(null);
        setSelectedConclusao(data.ticket?.statusConclusao || "");
        setErrorMsg("");
      } catch {
        if (active) {
          setErrorMsg("Erro de comunicação ao buscar detalhes do ticket.");
        }
      } finally {
        if (active) {
          setLoadingTicket(false);
        }
      }
    }

    loadTicketDetails();

    return () => {
      active = false;
    };
  }, [ticketId, apiFetch]);

  // 2. Conexão SSE em tempo real para o Chat de Checkpoints + notificações + rollover Cloud Run (< 60 min)
  useEffect(() => {
    if (!ticketId) return;

    seenCheckpointIdsRef.current = new Set();
    checkpointsInitializedRef.current = false;

    let activeAbort = null;
    let reconnectTimeout = null;
    let clientRolloverTimer = null;
    let isUnmounted = false;

    async function connectChatSse() {
      if (isUnmounted) return;
      if (activeAbort) activeAbort.abort();
      if (clientRolloverTimer) clearTimeout(clientRolloverTimer);
      activeAbort = new AbortController();

      let shouldFastReconnect = false;

      // Guarda client-side para renovar a conexão antes do limite de 60 min do Cloud Run
      clientRolloverTimer = setTimeout(() => {
        shouldFastReconnect = true;
        activeAbort?.abort();
      }, CLOUD_RUN_SSE_CLIENT_ROLLOVER_MS);

      try {
        setSseError("");
        const response = await apiFetch(
          `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}/chat`,
          {
            method: "GET",
            headers: {
              Accept: "text/event-stream",
            },
            signal: activeAbort.signal,
          }
        );

        if (!response.ok || !response.body) {
          if (!isUnmounted) {
            setSseConnected(false);
            setSseError("Reconectando ao canal de tempo real...");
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
            if (!block.trim() || block.startsWith(":")) continue;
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

            if (eventType === "reconnect") {
              shouldFastReconnect = true;
              try {
                await reader.cancel();
              } catch {
                // ignora
              }
              break;
            }

            if (eventType === "checkpoints" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                if (Array.isArray(parsed.checkpoints)) {
                  const list = parsed.checkpoints;
                  if (!checkpointsInitializedRef.current) {
                    const initialSeen = new Set();
                    for (const cp of list) {
                      if (cp?.id) initialSeen.add(cp.id);
                    }
                    seenCheckpointIdsRef.current = initialSeen;
                    checkpointsInitializedRef.current = true;
                  } else {
                    const newIncomingClientMsgs = [];
                    const seenSet = seenCheckpointIdsRef.current;
                    const currentUid = usuarioAtualRef.current?.uid || "";
                    const currentTicket = ticketRef.current;
                    const isAnalystHandling = isUserInTicketAnalistas(
                      currentTicket,
                      currentUid
                    );

                    for (const cp of list) {
                      if (!cp?.id || seenSet.has(cp.id)) continue;
                      seenSet.add(cp.id);
                      if (
                        !cp.excluido &&
                        !isSystemCheckpoint(cp) &&
                        String(cp.autorOrigem || "").toLowerCase() ===
                          "cliente" &&
                        cp.autorUid !== currentUid &&
                        isAnalystHandling &&
                        ticketNotifEnabledRef.current
                      ) {
                        newIncomingClientMsgs.push(cp);
                      }
                    }

                    if (newIncomingClientMsgs.length > 0) {
                      const primary =
                        newIncomingClientMsgs[newIncomingClientMsgs.length - 1];
                      const preview = buildTicketMessagePreview(primary);
                      const title = `Ticket #${
                        currentTicket?.protocolo || ticketId
                      } • ${primary.autorNome || "Cliente"}`;
                      const isBackground =
                        typeof document !== "undefined" &&
                        (document.visibilityState !== "visible" ||
                          !document.hasFocus());

                      playTicketNotificationSound();
                      showBrowserTicketNotification({
                        title,
                        body: preview,
                        tag: `aesir-ticket-${ticketId}`,
                        dedupeKey: `ticket-msg:${ticketId}:${primary.id}`,
                      });

                      if (isBackground) {
                        showToast(`${title}: ${preview}`);
                      }
                    }
                  }

                  setCheckpoints(list);
                }
              } catch {
                // ignora chunk malformado
              }
            } else if (eventType === "ticket_meta" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                setTicket((prev) => {
                  if (!prev) return prev;
                  return {
                    ...prev,
                    titulo:
                      parsed.titulo !== undefined ? parsed.titulo : prev.titulo,
                    clienteId:
                      parsed.clienteId !== undefined
                        ? parsed.clienteId
                        : prev.clienteId,
                    clienteNome:
                      parsed.clienteNome !== undefined
                        ? parsed.clienteNome
                        : prev.clienteNome,
                    clienteCor:
                      parsed.clienteCor !== undefined
                        ? parsed.clienteCor
                        : prev.clienteCor,
                    timeCliente:
                      parsed.timeCliente !== undefined
                        ? parsed.timeCliente
                        : prev.timeCliente,
                    cidade:
                      parsed.cidade !== undefined ? parsed.cidade : prev.cidade,
                    uf: parsed.uf !== undefined ? parsed.uf : prev.uf,
                    cidadeUf:
                      parsed.cidadeUf !== undefined
                        ? parsed.cidadeUf
                        : prev.cidadeUf,
                    diretoriaId:
                      parsed.diretoriaId !== undefined
                        ? parsed.diretoriaId
                        : prev.diretoriaId,
                    diretoriaNome:
                      parsed.diretoriaNome !== undefined
                        ? parsed.diretoriaNome
                        : prev.diretoriaNome,
                    uenId:
                      parsed.uenId !== undefined ? parsed.uenId : prev.uenId,
                    uenNome:
                      parsed.uenNome !== undefined
                        ? parsed.uenNome
                        : prev.uenNome,
                    solicitacaoId:
                      parsed.solicitacaoId !== undefined
                        ? parsed.solicitacaoId
                        : prev.solicitacaoId,
                    solicitacaoNome:
                      parsed.solicitacaoNome !== undefined
                        ? parsed.solicitacaoNome
                        : prev.solicitacaoNome,
                    categoria:
                      parsed.categoria !== undefined
                        ? parsed.categoria
                        : prev.categoria,
                    dataAbertura:
                      parsed.dataAbertura !== undefined
                        ? parsed.dataAbertura
                        : prev.dataAbertura,
                    respostas:
                      parsed.respostas !== undefined
                        ? parsed.respostas
                        : prev.respostas,
                    tratadoPor:
                      parsed.tratadoPor !== undefined
                        ? parsed.tratadoPor
                        : prev.tratadoPor,
                    tratadoPorUids:
                      parsed.tratadoPorUids !== undefined
                        ? parsed.tratadoPorUids
                        : prev.tratadoPorUids,
                    tratadoPorUid:
                      parsed.tratadoPorUid !== undefined
                        ? parsed.tratadoPorUid
                        : prev.tratadoPorUid,
                    tratadoPorNome:
                      parsed.tratadoPorNome !== undefined
                        ? parsed.tratadoPorNome
                        : prev.tratadoPorNome,
                    statusTicket:
                      parsed.statusTicket !== undefined
                        ? parsed.statusTicket
                        : prev.statusTicket,
                    substatusId:
                      parsed.substatusId !== undefined
                        ? parsed.substatusId
                        : prev.substatusId,
                    substatusNome:
                      parsed.substatusNome !== undefined
                        ? parsed.substatusNome
                        : prev.substatusNome,
                    substatusCor:
                      parsed.substatusCor !== undefined
                        ? parsed.substatusCor
                        : prev.substatusCor,
                    substatusEtapaId:
                      parsed.substatusEtapaId !== undefined
                        ? parsed.substatusEtapaId
                        : prev.substatusEtapaId,
                    statusAntesSuspensao:
                      parsed.statusAntesSuspensao !== undefined
                        ? parsed.statusAntesSuspensao
                        : prev.statusAntesSuspensao,
                    substatusAntesSuspensao:
                      parsed.substatusAntesSuspensao !== undefined
                        ? parsed.substatusAntesSuspensao
                        : prev.substatusAntesSuspensao,
                    statusConclusao:
                      parsed.statusConclusao !== undefined
                        ? parsed.statusConclusao
                        : prev.statusConclusao,
                    ultimaAtualizacao:
                      parsed.ultimaAtualizacao !== undefined
                        ? parsed.ultimaAtualizacao
                        : prev.ultimaAtualizacao,
                  };
                });
              } catch {
                // ignora chunk malformado
              }
            }
          }

          if (shouldFastReconnect) break;
        }

        if (clientRolloverTimer) {
          clearTimeout(clientRolloverTimer);
          clientRolloverTimer = null;
        }

        if (!isUnmounted) {
          if (!shouldFastReconnect) {
            setSseConnected(false);
          }
          reconnectTimeout = setTimeout(
            connectChatSse,
            shouldFastReconnect ? 300 : 3000
          );
        }
      } catch (err) {
        if (clientRolloverTimer) {
          clearTimeout(clientRolloverTimer);
          clientRolloverTimer = null;
        }
        if (isUnmounted) return;
        if (err?.name === "AbortError") {
          if (shouldFastReconnect) {
            reconnectTimeout = setTimeout(connectChatSse, 300);
          }
          return;
        }
        setSseConnected(false);
        setSseError("Conexão em tempo real interrompida. Reconectando...");
        reconnectTimeout = setTimeout(connectChatSse, 4000);
      }
    }

    connectChatSse();

    return () => {
      isUnmounted = true;
      if (clientRolloverTimer) clearTimeout(clientRolloverTimer);
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (activeAbort) activeAbort.abort();
    };
  }, [ticketId, apiFetch]);

  // Faz scroll suave para o final do chat na primeira carga de checkpoints
  useEffect(() => {
    if (checkpoints.length > 0 && !initialScrollDoneRef.current) {
      initialScrollDoneRef.current = true;
      setTimeout(() => {
        if (chatScrollContainerRef.current) {
          chatScrollContainerRef.current.scrollTop =
            chatScrollContainerRef.current.scrollHeight;
        }
      }, 120);
    }
  }, [checkpoints]);

  // Limpa gravação de áudio caso o componente desmonte
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Lista todos os checkpoints não excluídos que possuem Marco definido
  const marcosDoChat = useMemo(() => {
    return checkpoints.filter(
      (cp) =>
        !cp?.excluido &&
        !isSystemCheckpoint(cp) &&
        cp?.marco &&
        typeof cp.marco.titulo === "string" &&
        cp.marco.titulo.trim() !== ""
    );
  }, [checkpoints]);

  // Mapa dinâmico de cores por usuário no chat:
  // Cada participante diferente que envia mensagem recebe uma cor distinta da paleta por ordem de aparição
  const userColorMap = useMemo(() => {
    const map = new Map();
    let paletteIndex = 0;

    for (const cp of checkpoints) {
      if (isSystemCheckpoint(cp)) continue;
      const authorKey = cp.autorUid || cp.autorEmail || cp.autorNome || "anon";
      if (usuarioAtual?.uid && cp.autorUid === usuarioAtual.uid) {
        continue; // O usuário logado tem o estilo próprio à direita
      }
      if (!map.has(authorKey)) {
        map.set(
          authorKey,
          USER_CHAT_PALETTE[paletteIndex % USER_CHAT_PALETTE.length]
        );
        paletteIndex += 1;
      }
    }
    return map;
  }, [checkpoints, usuarioAtual]);

  // Redireciona (scrolla) para um checkpoint específico no chat e destaca-o
  const scrollToCheckpoint = (checkpointId) => {
    if (!checkpointId) return;
    const el = document.getElementById(`checkpoint-${checkpointId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedCheckpointId(checkpointId);
      setTimeout(() => {
        setHighlightedCheckpointId((prev) =>
          prev === checkpointId ? null : prev
        );
      }, 2400);
    }
  };

  // Salvar Bloco de Notas Interno
  const handleSaveNotepad = async () => {
    if (!ticketId || savingNotepad) return;
    setSavingNotepad(true);
    try {
      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            blocoNotasInterno: notepadText,
          }),
        }
      );
      const data = await res.json();
      if (res.ok) {
        setTicket((prev) =>
          prev
            ? {
                ...prev,
                blocoNotasInterno: notepadText,
                ultimaAtualizacao:
                  data.ultimaAtualizacao || prev.ultimaAtualizacao,
              }
            : prev
        );
        setNotepadSavedAt(new Date());
        showToast("Bloco de notas interno salvo!");
      } else {
        showToast(data?.error || "Erro ao salvar bloco de notas.");
      }
    } catch {
      showToast("Falha de conexão ao salvar bloco de notas.");
    } finally {
      setSavingNotepad(false);
    }
  };

  // Assumir/sair da tratativa ou atualizar status/substatus via Trilha/Stepper
  const handleUpdateTicketStatus = async ({
    assumir = false,
    sair = false,
  } = {}) => {
    if (!ticketId || updatingStatus || !ticket) return;

    const analistasAntes = normalizeTicketAnalistas(ticket);
    const podeDarAndamentoAtual =
      isUserInTicketAnalistas(ticket, usuarioAtual?.uid) ||
      Boolean(usuarioAtual?.podeControlarStatusSolicitacoes);

    if (!assumir && !sair && !podeDarAndamentoAtual) {
      showToast(
        analistasAntes.length > 0
          ? "Apenas quem assumiu a tratativa ou possui a permissão controlar_status_solicitacoes pode alterar o status."
          : "Assuma a tratativa do ticket antes de alterar o status."
      );
      return;
    }

    const trilhaStateAtual = computeTicketTrilhaState({
      trilhaStatus: ticket.trilhaStatusModelo,
      ticket,
      canAct: podeDarAndamentoAtual,
    });

    const hasTipos =
      Array.isArray(ticket?.tiposConclusaoModelo) &&
      ticket.tiposConclusaoModelo.length > 0;

    if (!assumir && !sair && !selectedTarget) return;

    const tiposPermitidosTarget =
      !assumir && !sair && selectedTarget
        ? selectedTarget.kind === "option"
          ? getTiposConclusaoForOption({
              tiposConclusao: ticket?.tiposConclusaoModelo,
              tiposConclusaoSubstatus: ticket?.tiposConclusaoSubstatusModelo,
              opcao: {
                id: selectedTarget.optionId,
                statusMacro: selectedTarget.statusMacro,
                exigeTipoConclusao: selectedTarget.exigeTipoConclusao,
              },
              isPersonalizada: trilhaStateAtual.isPersonalizada,
            })
          : selectedTarget.kind === "global" &&
            selectedTarget.status === "concluído" &&
            hasTipos
          ? ticket.tiposConclusaoModelo
          : []
        : [];

    const isTargetRequiresConclusao =
      !assumir && !sair && tiposPermitidosTarget.length > 0;

    if (
      !assumir &&
      !sair &&
      isTargetRequiresConclusao &&
      !(selectedConclusao || "").trim()
    ) {
      showToast("Selecione o tipo de conclusão antes de confirmar.");
      return;
    }

    setUpdatingStatus(true);
    try {
      let payload = sair
        ? { sairTratativa: true }
        : { assumirTratativa: assumir };

      if (!assumir && !sair && selectedTarget) {
        if (selectedTarget.kind === "option") {
          if (trilhaStateAtual.isPersonalizada) {
            payload = {
              assumirTratativa: false,
              substatusId: selectedTarget.optionId,
              statusTicket: selectedTarget.statusMacro,
              statusConclusao: isTargetRequiresConclusao
                ? selectedConclusao
                : null,
            };
          } else {
            payload = {
              assumirTratativa: false,
              statusTicket:
                selectedTarget.ticketStatusValue || selectedTarget.statusMacro,
              statusConclusao: isTargetRequiresConclusao
                ? selectedConclusao
                : null,
            };
          }
        } else if (selectedTarget.kind === "global") {
          payload = {
            assumirTratativa: false,
            statusTicket: selectedTarget.status,
            statusConclusao: isTargetRequiresConclusao
              ? selectedConclusao
              : null,
          };
        }
      }

      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (res.ok) {
        setTicket((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            statusTicket:
              data.statusTicket !== undefined
                ? data.statusTicket
                : prev.statusTicket,
            substatusId:
              data.substatusId !== undefined
                ? data.substatusId
                : prev.substatusId,
            substatusNome:
              data.substatusNome !== undefined
                ? data.substatusNome
                : prev.substatusNome,
            substatusCor:
              data.substatusCor !== undefined
                ? data.substatusCor
                : prev.substatusCor,
            substatusEtapaId:
              data.substatusEtapaId !== undefined
                ? data.substatusEtapaId
                : prev.substatusEtapaId,
            statusAntesSuspensao:
              data.statusAntesSuspensao !== undefined
                ? data.statusAntesSuspensao
                : prev.statusAntesSuspensao,
            substatusAntesSuspensao:
              data.substatusAntesSuspensao !== undefined
                ? data.substatusAntesSuspensao
                : prev.substatusAntesSuspensao,
            statusConclusao:
              data.statusConclusao !== undefined
                ? data.statusConclusao
                : isTargetRequiresConclusao
                ? selectedConclusao || null
                : prev.statusConclusao,
            tratadoPor:
              data.tratadoPor !== undefined ? data.tratadoPor : prev.tratadoPor,
            tratadoPorUids:
              data.tratadoPorUids !== undefined
                ? data.tratadoPorUids
                : prev.tratadoPorUids,
            tratadoPorUid:
              data.tratadoPorUid !== undefined
                ? data.tratadoPorUid
                : prev.tratadoPorUid,
            tratadoPorNome:
              data.tratadoPorNome !== undefined
                ? data.tratadoPorNome
                : prev.tratadoPorNome,
            ultimaAtualizacao:
              data.ultimaAtualizacao || prev.ultimaAtualizacao,
          };
        });
        if (!assumir && !sair) {
          setSelectedTarget(null);
          if (!isTargetRequiresConclusao) {
            setSelectedConclusao("");
          }
        }
        if (sair) {
          setSelectedTarget(null);
          setReplyingTo(null);
        }
        showToast(
          sair
            ? "Você saiu da tratativa deste ticket."
            : assumir
            ? data.jaEraResponsavel
              ? "Você já está na tratativa deste ticket."
              : analistasAntes.length > 0
              ? "Você entrou na tratativa deste ticket!"
              : "Você assumiu a tratativa deste ticket!"
            : "Status da solicitação atualizado!"
        );
      } else {
        showToast(data?.error || "Não foi possível atualizar o status.");
      }
    } catch {
      showToast("Erro ao atualizar status da solicitação.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Seleção de arquivos (imagens, PDFs, planilhas, documentos, áudios etc.) para o checkpoint
  const handleSelectFiles = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const audioPicked = files.find(
      (f) => typeof f.type === "string" && f.type.startsWith("audio/")
    );
    const otherFiles = files.filter(
      (f) => !(typeof f.type === "string" && f.type.startsWith("audio/"))
    );

    if (audioPicked) {
      setAudioSelecionado(audioPicked);
    }
    if (otherFiles.length > 0) {
      setArquivosSelecionados((prev) => [...prev, ...otherFiles].slice(0, 10));
    }
    e.target.value = "";
  };

  // Colar imagem ou arquivo diretamente da área de transferência (Ctrl+V) no campo de mensagem
  const handlePasteClipboard = (e) => {
    const podeDarAndamentoAtual =
      isUserInTicketAnalistas(ticket, usuarioAtual?.uid) ||
      Boolean(usuarioAtual?.podeControlarStatusSolicitacoes);
    if (!podeDarAndamentoAtual) {
      showToast(
        "Apenas quem assumiu a tratativa ou possui permissão de controle de status pode enviar anexos."
      );
      return;
    }
    const clipboardItems = Array.from(e.clipboardData?.items || []);
    if (!clipboardItems.length) return;

    const pastedFiles = [];
    for (const item of clipboardItems) {
      if (item.kind === "file") {
        const blob = item.getAsFile();
        if (blob) {
          if (blob.type.startsWith("image/")) {
            const ext = (blob.type.split("/")[1] || "png").replace(
              "jpeg",
              "jpg"
            );
            const namedFile = new File(
              [blob],
              `imagem_colada_${Date.now()}_${Math.random()
                .toString(36)
                .slice(2, 6)}.${ext}`,
              { type: blob.type || "image/png" }
            );
            pastedFiles.push(namedFile);
          } else {
            pastedFiles.push(blob);
          }
        }
      }
    }

    if (pastedFiles.length > 0) {
      e.preventDefault();
      setArquivosSelecionados((prev) => [...prev, ...pastedFiles].slice(0, 10));
      showToast(
        pastedFiles.length === 1
          ? "Arquivo colado da área de transferência!"
          : `${pastedFiles.length} arquivos colados da área de transferência!`
      );
    }
  };

  const handleRemoveSelectedFile = (index) => {
    setArquivosSelecionados((prev) => prev.filter((_, i) => i !== index));
  };

  // Gravação de áudio pelo microfone do navegador
  const handleStartAudioRecording = async () => {
    if (isRecordingAudio) return;
    const podeDarAndamentoAtual =
      isUserInTicketAnalistas(ticket, usuarioAtual?.uid) ||
      Boolean(usuarioAtual?.podeControlarStatusSolicitacoes);
    if (!podeDarAndamentoAtual) {
      showToast(
        "Apenas quem assumiu a tratativa ou possui permissão de controle de status pode gravar áudio."
      );
      return;
    }
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        showToast("Seu navegador não suporta gravação direta de áudio.");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blobType = recorder.mimeType || "audio/webm";
        const audioBlob = new Blob(recordedChunksRef.current, {
          type: blobType,
        });
        if (audioBlob.size > 0) {
          const ext = blobType.includes("ogg")
            ? "ogg"
            : blobType.includes("mp4")
            ? "m4a"
            : "webm";
          const recordedFile = new File(
            [audioBlob],
            `gravacao_voz_${Date.now()}.${ext}`,
            { type: blobType }
          );
          setAudioSelecionado(recordedFile);
        }
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingAudio(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      showToast(
        "Não foi possível acessar o microfone. Verifique a permissão do navegador."
      );
    }
  };

  const handleStopAudioRecording = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingAudio(false);
  };

  const handleCancelAudioRecording = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    recordedChunksRef.current = [];
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecordingAudio(false);
    setRecordingSeconds(0);
  };

  // Enviar novo Checkpoint (texto, imagens, arquivos de qualquer tipo, áudio e resposta)
  const handleSendCheckpoint = async (e) => {
    if (e) e.preventDefault();
    if (sendingCheckpoint) return;

    const podeDarAndamentoAtual =
      isUserInTicketAnalistas(ticket, usuarioAtual?.uid) ||
      Boolean(usuarioAtual?.podeControlarStatusSolicitacoes);
    if (!podeDarAndamentoAtual) {
      const temAnalista = normalizeTicketAnalistas(ticket).length > 0;
      showToast(
        temAnalista
          ? "Apenas quem assumiu a tratativa ou possui a permissão controlar_status_solicitacoes pode enviar mensagens."
          : "Assuma a tratativa do ticket antes de enviar mensagens no chat."
      );
      return;
    }

    const trimmedText = textoMensagem.trim();
    if (
      !trimmedText &&
      arquivosSelecionados.length === 0 &&
      !audioSelecionado
    ) {
      showToast(
        "Digite uma mensagem, anexe um arquivo ou grave um áudio antes de enviar."
      );
      return;
    }

    setSendingCheckpoint(true);
    try {
      const formData = new FormData();
      const payloadObj = {
        texto: trimmedText,
        replyTo: replyingTo
          ? {
              id: replyingTo.id,
              autorNome: replyingTo.autorNome,
              texto:
                replyingTo.texto ||
                (replyingTo.imagens?.length
                  ? "[Imagem anexada]"
                  : replyingTo.arquivos?.length
                  ? `[Arquivo: ${replyingTo.arquivos[0].nome || "Anexo"}]`
                  : replyingTo.audio
                  ? "[Áudio anexado]"
                  : ""),
              temImagem: Boolean(replyingTo.imagens?.length),
              temArquivo: Boolean(replyingTo.arquivos?.length),
              temAudio: Boolean(replyingTo.audio),
            }
          : null,
        marco: null,
      };

      formData.append("payload", JSON.stringify(payloadObj));

      for (const file of arquivosSelecionados) {
        if (typeof file.type === "string" && file.type.startsWith("image/")) {
          formData.append("imagens", file);
        } else {
          formData.append("arquivos", file);
        }
      }

      if (audioSelecionado) {
        formData.append("audio", audioSelecionado);
      }

      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}/chat`,
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Não foi possível registrar o checkpoint.");
        return;
      }

      // Limpa o compositor
      setTextoMensagem("");
      setArquivosSelecionados([]);
      setAudioSelecionado(null);
      setReplyingTo(null);

      // Caso o SSE demore alguns milissegundos, garante presença imediata sem duplicar
      if (data.checkpoint) {
        setCheckpoints((prev) => {
          const exists = prev.some((c) => c.id === data.checkpoint.id);
          return exists ? prev : [...prev, data.checkpoint];
        });
      }

      // Sincroniza estado local caso o backend tenha assumido/promovido status no primeiro checkpoint
      if (data.ticketStatusUpdate && typeof data.ticketStatusUpdate === "object") {
        const upd = data.ticketStatusUpdate;
        setTicket((prev) =>
          prev
            ? {
                ...prev,
                tratadoPor:
                  upd.tratadoPor !== undefined
                    ? upd.tratadoPor
                    : prev.tratadoPor,
                tratadoPorUids:
                  upd.tratadoPorUids !== undefined
                    ? upd.tratadoPorUids
                    : prev.tratadoPorUids,
                tratadoPorUid:
                  upd.tratadoPorUid !== undefined
                    ? upd.tratadoPorUid
                    : prev.tratadoPorUid,
                tratadoPorNome:
                  upd.tratadoPorNome !== undefined
                    ? upd.tratadoPorNome
                    : prev.tratadoPorNome,
                statusTicket: upd.statusTicket || prev.statusTicket,
                substatusId:
                  upd.substatusId !== undefined
                    ? upd.substatusId
                    : prev.substatusId,
                substatusNome:
                  upd.substatusNome !== undefined
                    ? upd.substatusNome
                    : prev.substatusNome,
                substatusCor:
                  upd.substatusCor !== undefined
                    ? upd.substatusCor
                    : prev.substatusCor,
                substatusEtapaId:
                  upd.substatusEtapaId !== undefined
                    ? upd.substatusEtapaId
                    : prev.substatusEtapaId,
              }
            : prev
        );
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
      showToast("Falha de conexão ao enviar checkpoint.");
    } finally {
      setSendingCheckpoint(false);
    }
  };

  // Copiar texto da mensagem
  const handleCopyText = async (cp) => {
    const textToCopy = cp?.texto || "";
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      showToast("Texto copiado para a área de transferência!");
    } catch {
      showToast("Não foi possível copiar o texto.");
    }
  };

  // Abrir menu de contexto ao clicar com o botão direito na mensagem
  const handleMessageContextMenu = (e, cp) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 220;
    const menuHeight = 190;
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

  // Copiar imagem da mensagem para a área de transferência
  const handleCopyImage = async (imgUrl, uniqueKey) => {
    if (!imgUrl) return;
    try {
      // Converte a imagem para PNG via Canvas para máxima compatibilidade com navigator.clipboard.write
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
        showToast("Imagem copiada para a área de transferência!");
      } else {
        await navigator.clipboard.writeText(imgUrl);
        setCopiedImageKey(uniqueKey);
        showToast("Link da imagem copiado para a área de transferência!");
      }
    } catch {
      try {
        await navigator.clipboard.writeText(imgUrl);
        setCopiedImageKey(uniqueKey);
        showToast("URL da imagem copiada para a área de transferência!");
      } catch {
        showToast("Não foi possível copiar a imagem.");
      }
    } finally {
      setTimeout(() => {
        setCopiedImageKey((prev) => (prev === uniqueKey ? null : prev));
      }, 2000);
    }
  };

  // Abrir edição de Marco em um checkpoint
  const handleStartEditMarco = (cp) => {
    setEditingMarcoCheckpointId(cp.id);
    setEditMarcoTitulo(cp.marco?.titulo || "");
    setEditMarcoCor(cp.marco?.cor || "amber");
  };

  // Salvar ou remover Marco em um checkpoint
  const handleSaveCheckpointMarco = async (checkpointId, remover = false) => {
    if (!ticketId || !checkpointId || savingMarcoId) return;
    setSavingMarcoId(checkpointId);
    try {
      const marcoPayload =
        remover || !editMarcoTitulo.trim()
          ? null
          : {
              titulo: editMarcoTitulo.trim(),
              cor: editMarcoCor,
            };

      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}/chat`,
        {
          method: "PATCH",
          body: JSON.stringify({
            checkpointId,
            marco: marcoPayload,
          }),
        }
      );

      const data = await res.json();
      if (res.ok) {
        setCheckpoints((prev) =>
          prev.map((cp) =>
            cp.id === checkpointId ? { ...cp, marco: data.marco } : cp
          )
        );
        setEditingMarcoCheckpointId(null);
        showToast(
          marcoPayload
            ? `Marco "${marcoPayload.titulo}" definido no chat!`
            : "Marco removido do checkpoint."
        );
      } else {
        showToast(data?.error || "Erro ao atualizar marco.");
      }
    } catch {
      showToast("Falha de conexão ao salvar marco.");
    } finally {
      setSavingMarcoId(null);
    }
  };

  // Alternar exibição de mensagem excluída (apenas admin_tickets_geral)
  const toggleRevealDeleted = (checkpointId) => {
    if (!checkpointId) return;
    setRevealedDeletedIds((prev) => ({
      ...prev,
      [checkpointId]: !prev[checkpointId],
    }));
  };

  // Soft delete de mensagem do chat (apenas admin_tickets_geral)
  const handleSoftDeleteCheckpoint = async (checkpointId) => {
    if (!ticketId || !checkpointId || deletingCheckpointId) return;
    setDeletingCheckpointId(checkpointId);
    try {
      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(
          ticketId
        )}/chat?checkpointId=${encodeURIComponent(checkpointId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (res.ok) {
        setCheckpoints((prev) =>
          prev.map((cp) =>
            cp.id === checkpointId
              ? {
                  ...cp,
                  excluido: true,
                  excluidoEm: data.excluidoEm || new Date().toISOString(),
                  excluidoPorUid: data.excluidoPorUid || usuarioAtual?.uid || null,
                  excluidoPorNome:
                    data.excluidoPorNome || usuarioAtual?.nome || null,
                }
              : cp
          )
        );
        setRevealedDeletedIds((prev) => ({ ...prev, [checkpointId]: false }));
        showToast("Mensagem excluída (invisível para os demais usuários).");
      } else {
        showToast(data?.error || "Não foi possível excluir a mensagem.");
      }
    } catch {
      showToast("Falha de conexão ao excluir mensagem.");
    } finally {
      setDeletingCheckpointId(null);
    }
  };

  // Restaurar mensagem excluída (apenas admin_tickets_geral)
  const handleRestoreCheckpoint = async (checkpointId) => {
    if (!ticketId || !checkpointId || deletingCheckpointId) return;
    setDeletingCheckpointId(checkpointId);
    try {
      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}/chat`,
        {
          method: "PATCH",
          body: JSON.stringify({ checkpointId, restaurar: true }),
        }
      );
      const data = await res.json();
      if (res.ok) {
        setCheckpoints((prev) =>
          prev.map((cp) =>
            cp.id === checkpointId
              ? {
                  ...cp,
                  excluido: false,
                  excluidoEm: null,
                  excluidoPorUid: null,
                  excluidoPorNome: null,
                }
              : cp
          )
        );
        setRevealedDeletedIds((prev) => {
          const next = { ...prev };
          delete next[checkpointId];
          return next;
        });
        showToast("Mensagem restaurada com sucesso!");
      } else {
        showToast(data?.error || "Não foi possível restaurar a mensagem.");
      }
    } catch {
      showToast("Falha de conexão ao restaurar mensagem.");
    } finally {
      setDeletingCheckpointId(null);
    }
  };

  if (loadingTicket) {
    return (
      <div className="flex min-h-full lg:h-full w-full flex-col lg:overflow-hidden px-4 sm:px-6 py-4 gap-4">
        <div className="flex items-center gap-3 text-zinc-500 dark:text-zinc-400 shrink-0">
          <Loader2 className="h-5 w-5 animate-spin text-amber-500" />
          <span className="text-sm font-medium">
            Carregando ambiente de tratativa da solicitação...
          </span>
        </div>
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 h-80 lg:h-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/60 dark:bg-zinc-900/50 animate-pulse" />
          <div className="lg:col-span-7 h-96 lg:h-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/60 dark:bg-zinc-900/50 animate-pulse" />
        </div>
      </div>
    );
  }

  if (errorMsg || !ticket) {
    return (
      <div className="w-full px-3 sm:px-5 py-6 space-y-6">
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-6 w-6 text-red-500 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  Solicitação indisponível
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                  {errorMsg || "O ticket solicitado não foi encontrado."}
                </p>
              </div>
            </div>
            <Button variant="outline" asChild>
              <Link href="/tickets/interno/tratativas">
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Voltar para a Fila
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const canAdminTicket = Boolean(usuarioAtual?.podeAdminTicketsGeral);
  const canControlStatus = Boolean(
    usuarioAtual?.podeControlarStatusSolicitacoes
  );
  const analistasTratando = normalizeTicketAnalistas(ticket);
  const usuarioJaAssumiu = isUserInTicketAnalistas(ticket, usuarioAtual?.uid);
  const podeDarAndamento = usuarioJaAssumiu || canControlStatus;

  const trilhaState = computeTicketTrilhaState({
    trilhaStatus: ticket.trilhaStatusModelo,
    ticket,
    canAct: podeDarAndamento,
  });
  const statusInfo = resolveTicketStatusDisplay(
    ticket,
    ticket.trilhaStatusModelo
  );
  const hasTiposConclusao =
    Array.isArray(ticket.tiposConclusaoModelo) &&
    ticket.tiposConclusaoModelo.length > 0;
  const savedConclusao = ticket.statusConclusao || "";
  const isSavedFinalOutcome = trilhaState.isTerminal;
  const isStepperLockedForAssume = trilhaState.isLockedForAssume;

  const tiposConclusaoParaTarget =
    selectedTarget?.kind === "option"
      ? getTiposConclusaoForOption({
          tiposConclusao: ticket.tiposConclusaoModelo,
          tiposConclusaoSubstatus: ticket.tiposConclusaoSubstatusModelo,
          opcao: {
            id: selectedTarget.optionId,
            statusMacro: selectedTarget.statusMacro,
            exigeTipoConclusao: selectedTarget.exigeTipoConclusao,
          },
          isPersonalizada: trilhaState.isPersonalizada,
        })
      : selectedTarget?.kind === "global"
      ? selectedTarget.status === "concluído" && hasTiposConclusao
        ? ticket.tiposConclusaoModelo
        : []
      : getTiposConclusaoForOption({
          tiposConclusao: ticket.tiposConclusaoModelo,
          tiposConclusaoSubstatus: ticket.tiposConclusaoSubstatusModelo,
          opcao: trilhaState.activeMatch?.opcao,
          isPersonalizada: trilhaState.isPersonalizada,
        });

  const isConclusaoRequiredSelect = tiposConclusaoParaTarget.length > 0;

  const isMissingRequiredConclusao =
    isConclusaoRequiredSelect && !(selectedConclusao || "").trim();

  const hasPendingStatusChange = Boolean(selectedTarget);

  const effectiveActiveOptionId =
    selectedTarget?.kind === "option"
      ? selectedTarget.optionId
      : !selectedTarget && !trilhaState.isSuspenso && !trilhaState.isCancelled
      ? trilhaState.activeMatch?.opcao?.id || null
      : null;

  const effectiveActiveStageIdx =
    selectedTarget?.kind === "option"
      ? selectedTarget.etapaIndex
      : !selectedTarget && !trilhaState.isSuspenso && !trilhaState.isCancelled
      ? trilhaState.baseEtapaIndex
      : trilhaState.isSuspenso
      ? trilhaState.baseEtapaIndex
      : -1;

  const effectiveGlobalActive =
    selectedTarget?.kind === "global"
      ? selectedTarget.status
      : !selectedTarget &&
        (trilhaState.isSuspenso ||
          trilhaState.isCancelled ||
          (trilhaState.isConcluido && !trilhaState.hasConcluidoInEtapas))
      ? trilhaState.globalStatus
      : null;

  return (
    <div className="min-h-full lg:h-full w-full flex flex-col lg:overflow-hidden overflow-x-hidden bg-zinc-50 dark:bg-zinc-950">
      {/* Toast flutuante de confirmação */}
      <AnimatePresence>
        {feedbackToast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-zinc-950/95 px-4 py-2.5 text-xs font-medium text-amber-300 shadow-xl backdrop-blur-md"
          >
            <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
            <span>{feedbackToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ════════════════════════════════════════════════════════════════════════
          ÁREA DE TRABALHO EM 2 COLUNAS
          Desktop: Esquerda = Informações, Resumo, Stepper, Marcos, Notas, Dados do Cliente | Direita = Chat em altura total
          Mobile: Em coluna (Infos no topo + Chat abaixo; Marcos e Notas em modal sobreposto)
      ════════════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 min-h-0 w-full">
        <div className="h-full px-3 sm:px-4 lg:px-5 py-3 lg:py-4 w-full max-w-[1850px] mx-auto">
          <div className="flex flex-col lg:flex-row lg:h-full gap-4 lg:gap-5 min-h-0 items-stretch">
            {/* ════════════════════════════════════════════════════════════
                COLUNA ESQUERDA: HEADER + INFORMAÇÕES + STEPPER + MARCOS + BLOCO DE NOTAS + DADOS
            ════════════════════════════════════════════════════════════ */}
            <div className="w-full lg:w-[410px] xl:w-[460px] 2xl:w-[500px] lg:shrink-0 lg:h-full flex flex-col gap-3 min-h-0 lg:overflow-y-auto overscroll-contain lg:pr-1">
              {/* Barra superior compacta: Voltar, #ID e botões retráteis (Marcos & Bloco de notas) */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    asChild
                    className="h-8 px-2 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <Link href="/tickets/interno/tratativas">
                      <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                      Voltar
                    </Link>
                  </Button>

                  <span className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    <Ticket className="h-3.5 w-3.5 text-amber-500" />#
                    {ticket.id}
                  </span>
                </div>

                <div
                  data-tour="tratativa-detalhe-ferramentas"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {canAdminTicket && (
                    <Tooltip
                      content="Editar dados da solicitação (admin_tickets_geral)"
                      className="inline-flex"
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAdminEditOpen(true)}
                        className="h-8 px-2.5 border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-semibold"
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1 text-amber-500" />
                        Editar
                      </Button>
                    </Tooltip>
                  )}

                  <Tooltip
                    content="Exibir ou ocultar linha do tempo de Marcos"
                    className="inline-flex"
                  >
                    <Button
                      type="button"
                      variant={marcosOpen ? "default" : "outline"}
                      size="sm"
                      onClick={() => setMarcosOpen((prev) => !prev)}
                      className={
                        marcosOpen
                          ? "h-8 px-2.5 bg-emerald-500/20 border border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-semibold text-xs hover:bg-emerald-500/30"
                          : "h-8 px-2.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-300 text-xs"
                      }
                    >
                      <Bookmark className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                      Marcos ({marcosDoChat.length})
                    </Button>
                  </Tooltip>

                  <Tooltip
                    content="Exibir ou ocultar bloco de notas interno"
                    className="inline-flex"
                  >
                    <Button
                      type="button"
                      variant={notepadOpen ? "default" : "outline"}
                      size="sm"
                      onClick={() => setNotepadOpen((prev) => !prev)}
                      className={
                        notepadOpen
                          ? "h-8 px-2.5 bg-amber-500/20 border border-amber-500/50 text-amber-700 dark:text-amber-300 font-semibold text-xs hover:bg-amber-500/30"
                          : "h-8 px-2.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200 hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-300 text-xs"
                      }
                    >
                      <StickyNote className="h-3.5 w-3.5 mr-1 text-amber-500" />
                      Notas
                      {notepadText.trim().length > 0 && (
                        <span className="ml-1.5 h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                      )}
                    </Button>
                  </Tooltip>

                  <Tooltip
                    content={
                      ticket.pagamentoLiberado && isSavedFinalOutcome
                        ? "Gerenciar pagamentos (liberação excepcional de 1 pagamento ativa)"
                        : "Gerenciar e solicitar pagamentos deste ticket"
                    }
                    className="inline-flex"
                  >
                    <Button
                      type="button"
                      variant={pagamentosOpen ? "default" : "outline"}
                      size="sm"
                      onClick={() => setPagamentosOpen(true)}
                      className={
                        pagamentosOpen
                          ? "h-8 px-2.5 bg-emerald-500/20 border border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-semibold text-xs hover:bg-emerald-500/30"
                          : "h-8 px-2.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-300 text-xs"
                      }
                    >
                      <Coins className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                      Pagamentos ({pagamentosCount})
                      {ticket.pagamentoLiberado && isSavedFinalOutcome && (
                        <span className="ml-1.5 h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                      )}
                    </Button>
                  </Tooltip>
                </div>
              </div>

              {/* Card Principal: Identificação, Resumo (Categoria/Abertura/Status/Criador) e Stepper de Status */}
              <div
                data-tour="tratativa-detalhe-resumo"
                className="shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 p-3.5 sm:p-4 space-y-3 shadow-xs"
              >
                {/* Cliente + Atualização */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: ticket.clienteCor || "#eab308" }}
                    />
                    <span className="truncate max-w-[210px]">
                      {ticket.clienteNome}
                      {ticket.timeCliente ? ` (${ticket.timeCliente})` : ""}
                    </span>
                  </span>

                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Atualizado:{" "}
                    <strong className="text-zinc-800 dark:text-zinc-200">
                      {formatDateTimeBr(ticket.ultimaAtualizacao)}
                    </strong>
                  </span>
                </div>

                {/* Título + Localidade */}
                <div className="space-y-1.5">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug">
                    {ticket.titulo}
                  </h1>

                  {(ticket.cidadeUf && ticket.cidadeUf !== "-") ||
                  ticket.diretoriaNome ||
                  ticket.uenNome ? (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {ticket.cidadeUf && ticket.cidadeUf !== "-" && (
                        <span>{ticket.cidadeUf}</span>
                      )}
                      {ticket.diretoriaNome && (
                        <span>&bull; {ticket.diretoriaNome}</span>
                      )}
                      {ticket.uenNome && <span>&bull; {ticket.uenNome}</span>}
                    </div>
                  ) : null}
                </div>

                {/* Grade 2x2: Categoria | Abertura | Status | Criador */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800">
                  <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                      <Tag className="w-3 h-3 text-amber-500 shrink-0" />{" "}
                      Categoria
                    </span>
                    <Tooltip
                      content={ticket.categoria || ticket.solicitacaoNome}
                      onlyWhenTruncated
                      hideFromScreenReader
                    >
                      <p className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                        {ticket.categoria || ticket.solicitacaoNome}
                      </p>
                    </Tooltip>
                  </div>

                  <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                      <Clock className="w-3 h-3 text-amber-500 shrink-0" />{" "}
                      Abertura
                    </span>
                    <p className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                      {formatDateTimeBr(ticket.dataAbertura)}
                    </p>
                  </div>

                  <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-1">
                      <AlertCircle className="w-3 h-3 text-amber-500 shrink-0" />{" "}
                      Status atual
                    </span>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <Tooltip
                        content={statusInfo.label}
                        onlyWhenTruncated
                        hideFromScreenReader
                        className="inline-flex max-w-full"
                      >
                        <span
                          className={`inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusInfo.className}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              statusInfo.colorCfg?.dotClass || "bg-current"
                            }`}
                          />
                          <span className="truncate">{statusInfo.label}</span>
                        </span>
                      </Tooltip>
                      {statusInfo.macroLabel && (
                        <span className="text-[9px] text-zinc-500 dark:text-zinc-400 truncate pl-0.5">
                          {statusInfo.macroLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                      <User className="w-3 h-3 text-amber-500 shrink-0" />{" "}
                      Criador
                    </span>
                    <Tooltip
                      content={
                        ticket.criadoPorNome ||
                        ticket.criadoPorEmail ||
                        "Usuário Cliente"
                      }
                      onlyWhenTruncated
                      hideFromScreenReader
                    >
                      <p className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                        {ticket.criadoPorNome ||
                          ticket.criadoPorEmail ||
                          "Usuário Cliente"}
                      </p>
                    </Tooltip>
                  </div>
                </div>
              </div>

              {/* Painel Retrátil 1 (na esquerda no desktop, sobreposição no mobile): Marcos do Ticket */}
              <AnimatePresence>
                {marcosOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.2 }}
                    className="
                      flex flex-col shrink-0
                      max-lg:fixed max-lg:inset-3 max-lg:z-50
                    "
                  >
                    <div
                      onClick={() => setMarcosOpen(false)}
                      className="fixed inset-0 -z-10 bg-black/60 backdrop-blur-xs lg:hidden"
                    />

                    <div className="flex flex-col rounded-2xl border border-emerald-500/30 dark:border-emerald-500/25 bg-white dark:bg-zinc-900/70 p-3.5 h-full lg:h-[290px] min-h-0 shadow-xl lg:shadow-none overflow-hidden">
                      <div className="flex items-center justify-between mb-2.5 shrink-0">
                        <h3 className="text-sm font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-2">
                          <Bookmark className="w-4 h-4 text-emerald-500" />
                          Marcos do ticket ({marcosDoChat.length})
                        </h3>
                        <Tooltip
                          content="Fechar marcos"
                          className="inline-flex"
                        >
                          <button
                            type="button"
                            onClick={() => setMarcosOpen(false)}
                            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </Tooltip>
                      </div>

                      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 space-y-3">
                        {/* Marco inicial de abertura */}
                        <div
                          onClick={() => {
                            if (chatScrollContainerRef.current) {
                              chatScrollContainerRef.current.scrollTo({
                                top: 0,
                                behavior: "smooth",
                              });
                            }
                            if (
                              typeof window !== "undefined" &&
                              window.innerWidth < 1024
                            ) {
                              setMarcosOpen(false);
                            }
                          }}
                          className="relative pl-4 border-l border-zinc-300 dark:border-zinc-800 pb-1 cursor-pointer hover:border-emerald-400 transition-colors group"
                        >
                          <div className="absolute w-2 h-2 bg-emerald-400 rounded-full -left-[4.5px] top-1.5 ring-4 ring-white dark:ring-zinc-900" />
                          <p className="text-[11px] text-zinc-500 mb-1">
                            {formatDateTimeBr(ticket.dataAbertura)}
                          </p>
                          <div className="bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 group-hover:border-emerald-500/40 rounded-lg p-2.5 flex items-center gap-2 transition-colors">
                            <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <p className="text-xs text-zinc-800 dark:text-zinc-200 font-medium leading-tight">
                              Abertura do chamado
                            </p>
                          </div>
                        </div>

                        {marcosDoChat.map((cp, idx) => {
                          const colorCfg = getMarcoColorConfig(cp.marco?.cor);
                          return (
                            <div
                              key={cp.id}
                              onClick={() => {
                                scrollToCheckpoint(cp.id);
                                if (
                                  typeof window !== "undefined" &&
                                  window.innerWidth < 1024
                                ) {
                                  setMarcosOpen(false);
                                }
                              }}
                              className="relative pl-4 border-l border-zinc-300 dark:border-zinc-800 pb-1 cursor-pointer hover:border-emerald-400 transition-colors group"
                            >
                              <div
                                className={`absolute w-2 h-2 rounded-full -left-[4.5px] top-1.5 ring-4 ring-white dark:ring-zinc-900 ${colorCfg.dotClass}`}
                              />
                              <p className="text-[11px] text-zinc-500 mb-1">
                                {formatDateTimeBr(cp.criadoEm)}
                              </p>
                              <div className="bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 group-hover:border-emerald-500/40 rounded-lg p-2.5 transition-colors space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${colorCfg.badgeClass}`}
                                >
                                  #{idx + 1} &bull; {cp.marco.titulo}
                                </span>
                                {cp.texto && (
                                  <p className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2 leading-snug">
                                    {cp.texto}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Painel Retrátil 2 (na esquerda no desktop, sobreposição no mobile): Bloco de Notas Interno */}
              <AnimatePresence>
                {notepadOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.2 }}
                    className="
                      flex flex-col shrink-0
                      max-lg:fixed max-lg:inset-3 max-lg:z-50
                    "
                  >
                    <div
                      onClick={() => setNotepadOpen(false)}
                      className="fixed inset-0 -z-10 bg-black/60 backdrop-blur-xs lg:hidden"
                    />

                    <Card className="flex flex-col border-amber-500/30 dark:border-amber-500/30 bg-white dark:bg-zinc-900/70 shadow-xl lg:shadow-none h-full lg:h-[280px] min-h-0 overflow-hidden rounded-2xl">
                      <CardHeader className="p-3 border-b border-zinc-200/80 dark:border-zinc-800/80 flex flex-row items-center justify-between gap-2 bg-amber-500/5 shrink-0">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            <StickyNote className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 leading-tight">
                              Bloco de Notas Interno
                            </h3>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              Visível apenas para analistas internos
                            </p>
                          </div>
                        </div>

                        <Tooltip
                          content="Fechar bloco de notas"
                          className="inline-flex"
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setNotepadOpen(false)}
                            className="h-7 w-7 p-0 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </Tooltip>
                      </CardHeader>

                      <CardContent className="p-3.5 pt-3.5 flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
                        <textarea
                          value={notepadText}
                          onChange={(e) => setNotepadText(e.target.value)}
                          placeholder="Anote informações internas da operação, rascunhos técnicos, telefones ou observações sobre esta solicitação..."
                          className="flex-1 min-h-[120px] lg:min-h-0 w-full resize-none rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 leading-relaxed"
                        />

                        <div className="flex items-center justify-between gap-2 shrink-0">
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {notepadSavedAt
                              ? `Salvo às ${notepadSavedAt.toLocaleTimeString(
                                  "pt-BR",
                                  {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  }
                                )}`
                              : "Rascunho sincronizado ao salvar"}
                          </span>

                          <Button
                            type="button"
                            size="sm"
                            onClick={handleSaveNotepad}
                            disabled={savingNotepad}
                            className="h-8 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold text-xs"
                          >
                            {savingNotepad ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                            ) : (
                              <Save className="h-3.5 w-3.5 mr-1.5" />
                            )}
                            Salvar Notas
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Card Final da Coluna Esquerda: Dados Preenchidos pelo Cliente e Anexos */}
              <div
                data-tour="tratativa-detalhe-dados"
                className="shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 flex flex-col overflow-hidden shadow-xs"
              >
                <div className="shrink-0 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-amber-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        Dados e Anexos do Cliente
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {ticket.respostas?.length || 0} campo(s) &bull;{" "}
                        {ticket.anexos?.length || 0} anexo(s)
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDadosClienteExpandidos((prev) => !prev)}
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
                    {/* Respostas Dinâmicas */}
                    {ticket.respostas && ticket.respostas.length > 0 ? (
                      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 px-3.5 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                        {ticket.respostas.map((item, idx) => {
                          const valorFormatado = Array.isArray(item.resposta)
                            ? item.resposta.join(", ")
                            : typeof item.resposta === "object" &&
                              item.resposta !== null
                            ? JSON.stringify(item.resposta)
                            : String(item.resposta ?? "-");

                          return (
                            <div key={item.id || idx} className="py-2.5">
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-0.5">
                                {item.pergunta ||
                                  item.titulo ||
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

                    {/* Anexos e evidências do cliente */}
                    {ticket.anexos && ticket.anexos.length > 0 && (
                      <div className="space-y-2">
                        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          <Paperclip className="h-3.5 w-3.5 text-amber-500" />
                          Anexos e evidências ({ticket.anexos.length})
                        </span>

                        <div className="flex flex-wrap gap-2">
                          {ticket.anexos.map((anexo, index) => {
                            const isImage =
                              typeof anexo.tipo === "string" &&
                              anexo.tipo.startsWith("image/");

                            if (isImage && anexo.url) {
                              return (
                                <Tooltip
                                  key={anexo.id || index}
                                  content="Clique para ampliar"
                                  className="inline-flex shrink-0"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const imageAnexos = ticket.anexos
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
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={anexo.url}
                                      alt={anexo.nome || "Anexo"}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                </Tooltip>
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

            {/* ════════════════════════════════════════════════════════════
                COLUNA DIREITA: HISTÓRICO DA CONVERSA (CHAT FIXO COM SCROLL INTERNO)
            ════════════════════════════════════════════════════════════ */}
            <div className="flex-1 min-w-0 w-full lg:h-full flex flex-col min-h-0">
              <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 overflow-hidden shadow-xs">
                {/* Header do Chat: Título + SSE + Analista tratando + Assumir + Stepper de Status */}
                <div
                  data-tour="tratativa-detalhe-status"
                  className="relative z-20 shrink-0 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/70 space-y-2.5"
                >
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                        <MessageSquare className="w-4 h-4 text-emerald-500" />
                        Chat de Checkpoints da Tratativa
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
                            sseConnected ? "animate-pulse text-emerald-500" : ""
                          }`}
                        />
                        {sseConnected
                          ? "Tempo Real"
                          : sseError || "Conectando SSE..."}
                      </span>
                    </div>

                    {/* Analistas que estão tratando + botões Assumir / Assumir também / Sair */}
                    <div className="flex flex-wrap items-center gap-2">
                      {analistasTratando.length === 0 ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                          <UserCheck className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          <span className="text-[11px] opacity-80">
                            Analista:
                          </span>
                          <span className="font-semibold">
                            Aguardando assunção
                          </span>
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-950/60 px-2 py-1 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                          {analistasTratando.length > 1 ? (
                            <Users className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          )}
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {analistasTratando.length > 1
                              ? `Analistas (${analistasTratando.length}):`
                              : "Analista:"}
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            {analistasTratando.map((analista, idx) => {
                              const isCurrentUser =
                                Boolean(usuarioAtual?.uid) &&
                                analista.uid === usuarioAtual.uid;
                              const titleText = analista.assumidoEm
                                ? `${analista.nome} • Assumiu em ${formatDateTimeBr(
                                    analista.assumidoEm
                                  )}`
                                : analista.nome;
                              return (
                                <span
                                  key={
                                    analista.uid ||
                                    `${analista.nome}_${idx}`
                                  }
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                                    isCurrentUser
                                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                      : "border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200"
                                  }`}
                                >
                                  <Tooltip
                                    content={titleText}
                                    className="inline-flex min-w-0 max-w-[160px]"
                                  >
                                    <span className="truncate max-w-[160px]">
                                      {analista.nome}
                                      {isCurrentUser ? " (você)" : ""}
                                    </span>
                                  </Tooltip>
                                  {isCurrentUser && !isSavedFinalOutcome && (
                                    <Tooltip
                                      content="Sair desta tratativa"
                                      className="inline-flex"
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateTicketStatus({
                                            sair: true,
                                          })
                                        }
                                        disabled={updatingStatus}
                                        aria-label="Sair desta tratativa"
                                        className="ml-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded text-emerald-700/80 hover:bg-red-500/20 hover:text-red-600 dark:text-emerald-300/80 dark:hover:text-red-400 transition disabled:opacity-50"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </Tooltip>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {!isSavedFinalOutcome && !usuarioJaAssumiu && (
                        <Tooltip
                          content={
                            analistasTratando.length > 0
                              ? "Adicionar você como analista responsável junto aos demais"
                              : "Assumir a tratativa deste ticket"
                          }
                          className="inline-flex"
                        >
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              handleUpdateTicketStatus({ assumir: true })
                            }
                            disabled={updatingStatus}
                            className="h-7 px-2.5 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-semibold text-xs"
                          >
                            {updatingStatus ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                            ) : analistasTratando.length > 0 ? (
                              <UserPlus className="h-3.5 w-3.5 mr-1" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5 mr-1" />
                            )}
                            {analistasTratando.length > 0
                              ? "Assumir também"
                              : "Assumir Tratativa"}
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                  </div>

                  {/* Stepper de Fluxo de Status integrado ao Header do Chat (Trilha Personalizada ou Fluxo Padrão) */}
                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Etapa da tratativa
                        </span>
                        {trilhaState.isPersonalizada && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                            <GitBranch className="h-2.5 w-2.5" />
                            Trilha personalizada
                          </span>
                        )}
                      </div>
                      {isStepperLockedForAssume ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          <Lock className="h-3 w-3" />
                          {analistasTratando.length === 0
                            ? "Assuma a tratativa para liberar"
                            : "Apenas quem assumiu ou tem permissão pode alterar o status"}
                        </span>
                      ) : isSavedFinalOutcome ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                          <Lock className="h-3 w-3" />
                          Etapa finalizada
                        </span>
                      ) : hasPendingStatusChange ? (
                        <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          Alteração pendente de confirmação
                        </span>
                      ) : trilhaState.isSuspenso ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-600 dark:text-orange-400">
                          <PauseCircle className="h-3 w-3" />
                          Solicitação suspensa &bull; selecione uma etapa para retomar
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                          Fluxo sequencial (não permite retroceder)
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      {/* Trilha principal (Personalizada ou Padrão: Pendente > Em Tratativa > Campo (pulável) > Concluído) */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {trilhaState.etapas.map((etapa, etapaIdx) => {
                          const hasMultiple = (etapa.opcoes?.length || 0) > 1;
                          const isStagePassed =
                            effectiveActiveStageIdx > etapaIdx &&
                            effectiveActiveStageIdx !== -1 &&
                            !(trilhaState.isSuspenso && !selectedTarget);

                          const renderOptionButton = (opt) => {
                            const corCfg = getTrilhaColorConfig(opt.cor);
                            const isActive = effectiveActiveOptionId === opt.id;
                            const isSavedCurrent =
                              !trilhaState.isSuspenso &&
                              !trilhaState.isCancelled &&
                              trilhaState.activeMatch?.opcao?.id === opt.id;
                            const isAllowed =
                              !updatingStatus &&
                              !isStepperLockedForAssume &&
                              !isSavedFinalOutcome &&
                              (isSavedCurrent ||
                                trilhaState.allowedOptionIds.has(opt.id));
                            const isDisabled = !isAllowed;

                            let btnClass = `border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 text-zinc-600 dark:text-zinc-400 ${corCfg.hoverStepClass} hover:text-zinc-900 dark:hover:text-zinc-100`;

                            if (isActive) {
                              btnClass = corCfg.activeStepClass;
                            } else if (isStagePassed) {
                              btnClass =
                                "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
                            }

                            const macroInfo = getStatusMacroConfig(
                              opt.statusMacro
                            );
                            const tooltipText = isStepperLockedForAssume
                              ? analistasTratando.length === 0
                                ? "Clique em Assumir Tratativa para liberar"
                                : "Apenas quem assumiu a tratativa ou possui permissão de controle de status pode alterar"
                              : isSavedFinalOutcome
                              ? "Solicitação finalizada"
                              : isDisabled
                              ? etapaIdx < trilhaState.baseEtapaIndex
                                ? "Não é possível voltar para uma etapa anterior"
                                : "Complete a etapa obrigatória anterior antes de avançar"
                              : `${opt.nome} (Status principal: ${macroInfo.label})${
                                  etapa.pulavel && !hasMultiple
                                    ? " • Etapa pulável"
                                    : ""
                                }`;

                            return (
                              <Tooltip
                                key={opt.id}
                                content={tooltipText}
                                className="inline-flex"
                              >
                                <button
                                  type="button"
                                  disabled={isDisabled}
                                  onClick={() => {
                                    if (isSavedCurrent) {
                                      setSelectedTarget(null);
                                      setSelectedConclusao(savedConclusao);
                                      return;
                                    }
                                    const nextTarget = {
                                      kind: "option",
                                      optionId: opt.id,
                                      etapaIndex: etapaIdx,
                                      nome: opt.nome,
                                      statusMacro: opt.statusMacro,
                                      ticketStatusValue:
                                        opt.ticketStatusValue || null,
                                      cor: opt.cor,
                                      exigeTipoConclusao:
                                        doesOptionRequireConclusao(
                                          opt,
                                          trilhaState.isPersonalizada
                                        ),
                                    };
                                    setSelectedTarget(nextTarget);
                                    const nextTipos =
                                      getTiposConclusaoForOption({
                                        tiposConclusao:
                                          ticket.tiposConclusaoModelo,
                                        tiposConclusaoSubstatus:
                                          ticket.tiposConclusaoSubstatusModelo,
                                        opcao: opt,
                                        isPersonalizada:
                                          trilhaState.isPersonalizada,
                                      });
                                    if (
                                      selectedConclusao &&
                                      !nextTipos.includes(selectedConclusao)
                                    ) {
                                      setSelectedConclusao("");
                                    }
                                  }}
                                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition ${
                                    isDisabled
                                      ? "cursor-not-allowed opacity-55"
                                      : "cursor-pointer"
                                  } ${btnClass}`}
                                >
                                  {isStagePassed && !isActive ? (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                  ) : opt.statusMacro === "concluído" ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <span
                                      className={`h-2 w-2 rounded-full shrink-0 ${corCfg.dotClass}`}
                                    />
                                  )}
                                  <span className="truncate max-w-[160px]">
                                    {opt.nome}
                                  </span>
                                  {etapa.pulavel && !hasMultiple && (
                                    <span className="inline-flex items-center text-[9px] opacity-70">
                                      <SkipForward className="h-3 w-3" />
                                    </span>
                                  )}
                                </button>
                              </Tooltip>
                            );
                          };

                          return (
                            <React.Fragment key={etapa.id || etapaIdx}>
                              {hasMultiple ? (
                                <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-950/30 p-1">
                                  {(etapa.opcoes || []).map((opt, oIdx) => (
                                    <React.Fragment key={opt.id || oIdx}>
                                      {renderOptionButton(opt)}
                                      {oIdx < etapa.opcoes.length - 1 && (
                                        <span className="px-1 text-[9px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                          OU
                                        </span>
                                      )}
                                    </React.Fragment>
                                  ))}
                                  {etapa.pulavel && (
                                    <Tooltip
                                      content="Esta etapa é pulável"
                                      className="inline-flex"
                                    >
                                      <span className="inline-flex items-center gap-0.5 rounded-md bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 text-[9px] font-semibold text-zinc-600 dark:text-zinc-300">
                                        <SkipForward className="h-2.5 w-2.5" />
                                        Pulável
                                      </span>
                                    </Tooltip>
                                  )}
                                </div>
                              ) : (
                                (etapa.opcoes || []).map((opt) =>
                                  renderOptionButton(opt)
                                )
                              )}

                              {etapaIdx < trilhaState.etapas.length - 1 && (
                                <ChevronRight
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    isStagePassed
                                      ? "text-emerald-500"
                                      : "text-zinc-300 dark:text-zinc-700"
                                  }`}
                                />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>

                      {/* Ações globais disponíveis a qualquer momento: Suspenso | Cancelado Interno | Cancelado Cliente (+ Concluído fallback se trilha não tiver etapa Concluído) */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-dashed border-zinc-200/70 dark:border-zinc-800/70">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mr-1">
                          A qualquer momento:
                        </span>

                        {!trilhaState.hasConcluidoInEtapas && (
                          <Tooltip
                            content={
                              isStepperLockedForAssume
                                ? analistasTratando.length === 0
                                  ? "Clique em Assumir Tratativa para liberar"
                                  : "Apenas quem assumiu a tratativa ou possui permissão de controle de status pode alterar"
                                : isSavedFinalOutcome
                                ? "Solicitação finalizada"
                                : trilhaState.canReachGlobalConcluido
                                ? "Finalizar solicitação como Concluído"
                                : "Complete as etapas obrigatórias da trilha antes de concluir"
                            }
                            className="inline-flex"
                          >
                            <button
                              type="button"
                              disabled={
                                updatingStatus ||
                                isStepperLockedForAssume ||
                                isSavedFinalOutcome ||
                                !trilhaState.canReachGlobalConcluido
                              }
                              onClick={() =>
                                setSelectedTarget({
                                  kind: "global",
                                  status: "concluído",
                                })
                              }
                              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition ${
                                updatingStatus ||
                                isStepperLockedForAssume ||
                                isSavedFinalOutcome ||
                                !trilhaState.canReachGlobalConcluido
                                  ? "cursor-not-allowed opacity-55"
                                  : "cursor-pointer"
                              } ${
                                effectiveGlobalActive === "concluído"
                                  ? getTrilhaColorConfig("emerald")
                                      .activeStepClass
                                  : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 text-zinc-600 dark:text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-700 dark:hover:text-emerald-300"
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Concluído</span>
                            </button>
                          </Tooltip>
                        )}

                        {GLOBAL_EXCEPTION_ACTIONS.map((action) => {
                          const ActionIcon = action.icon;
                          const isSuspAction = action.id === "suspenso";
                          const isActive = effectiveGlobalActive === action.id;
                          const isSavedThis =
                            trilhaState.globalStatus === action.id;
                          const canSelectAction = isSuspAction
                            ? trilhaState.canSuspend || isSavedThis
                            : trilhaState.canCancel;
                          const isDisabled =
                            updatingStatus ||
                            isStepperLockedForAssume ||
                            (isSavedFinalOutcome && !isSavedThis) ||
                            !canSelectAction;
                          const colorCfg = getTrilhaColorConfig(action.cor);

                          return (
                            <Tooltip
                              key={action.id}
                              content={
                                isStepperLockedForAssume
                                  ? analistasTratando.length === 0
                                    ? "Clique em Assumir Tratativa para liberar"
                                    : "Apenas quem assumiu a tratativa ou possui permissão de controle de status pode alterar"
                                  : action.label
                              }
                              className="inline-flex"
                            >
                              <button
                                type="button"
                                disabled={isDisabled}
                                onClick={() => {
                                  if (isSavedThis) {
                                    setSelectedTarget(null);
                                    return;
                                  }
                                  setSelectedTarget({
                                    kind: "global",
                                    status: action.id,
                                  });
                                }}
                                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] leading-tight transition whitespace-nowrap ${
                                  isDisabled
                                    ? "cursor-not-allowed opacity-55"
                                    : "cursor-pointer"
                                } ${
                                  isActive
                                    ? colorCfg.activeStepClass
                                    : `border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 text-zinc-600 dark:text-zinc-400 ${colorCfg.hoverStepClass} hover:text-zinc-900 dark:hover:text-zinc-100`
                                }`}
                              >
                                <ActionIcon className="h-3.5 w-3.5 shrink-0" />
                                <span className="hidden sm:inline">
                                  {action.label}
                                </span>
                                <span className="sm:hidden">
                                  {action.shortLabel}
                                </span>
                              </button>
                            </Tooltip>
                          );
                        })}
                      </div>
                    </div>

                    {/* Linha condicional: Tipo de conclusão (obrigatório quando houver opções configuradas) + Botões de confirmação */}
                    {(isConclusaoRequiredSelect ||
                      hasPendingStatusChange) && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                        {isConclusaoRequiredSelect ? (
                          <div className="w-full sm:max-w-xs space-y-1">
                            <SearchableSelect
                              value={selectedConclusao}
                              onValueChange={(val) =>
                                setSelectedConclusao(val || "")
                              }
                              options={tiposConclusaoParaTarget.map(
                                (tipo) => ({
                                  value: tipo,
                                  label: tipo,
                                })
                              )}
                              placeholder="Selecione o tipo de conclusão *"
                              searchPlaceholder="Buscar tipo de conclusão..."
                              emptyMessage="Nenhum tipo encontrado."
                              disabled={updatingStatus || isSavedFinalOutcome}
                              icon={CheckCircle2}
                              className={`h-8 text-xs ${
                                isMissingRequiredConclusao
                                  ? "border-amber-500/70 ring-1 ring-amber-500/30"
                                  : "border-emerald-500/40"
                              }`}
                            />
                            {isMissingRequiredConclusao && (
                              <p className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                Selecione um tipo de conclusão para confirmar.
                              </p>
                            )}
                          </div>
                        ) : selectedTarget?.kind === "option" &&
                          trilhaState.isPersonalizada ? (
                          <div className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>Altera status principal para:</span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                getStatusMacroConfig(selectedTarget.statusMacro)
                                  .badgeClass
                              }`}
                            >
                              {
                                getStatusMacroConfig(selectedTarget.statusMacro)
                                  .label
                              }
                            </span>
                          </div>
                        ) : (
                          <div />
                        )}

                        {hasPendingStatusChange && (
                          <div className="flex items-center justify-end gap-2 shrink-0">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={updatingStatus}
                              onClick={() => {
                                setSelectedTarget(null);
                                setSelectedConclusao(savedConclusao);
                              }}
                              className="h-8 px-2.5 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                            >
                              <RotateCcw className="h-3.5 w-3.5 mr-1" />
                              Desfazer
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                handleUpdateTicketStatus({ assumir: false })
                              }
                              disabled={
                                updatingStatus || isMissingRequiredConclusao
                              }
                              className="h-8 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-zinc-950 text-xs font-semibold disabled:opacity-50"
                            >
                              {updatingStatus ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                              ) : (
                                <Check className="h-3.5 w-3.5 mr-1.5" />
                              )}
                              Confirmar status
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Caixa de mensagens: no desktop ocupa todo espaço disponível sem gerar segunda scroll na página */}
                <div
                  ref={chatScrollContainerRef}
                  data-tour="tratativa-detalhe-chat"
                  onScroll={() => {
                    if (contextMenu) setContextMenu(null);
                  }}
                  className="bg-zinc-100/70 dark:bg-zinc-950/60 p-3 sm:p-4 space-y-2.5 h-[380px] sm:h-[440px] lg:h-auto lg:flex-1 lg:min-h-0 overflow-y-auto overscroll-contain scroll-smooth"
                >
                  {checkpoints.length === 0 ? (
                    <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 mb-2">
                        <MessageSquare className="h-5 w-5" />
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        Nenhuma atualização registrada
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mt-1">
                        Insira o primeiro checkpoint abaixo com texto, arquivos
                        ou áudio. Clique com o botão direito em qualquer
                        mensagem para responder, copiar ou criar um marco.
                      </p>
                    </div>
                  ) : (
                    checkpoints.map((cp, cpIdx) => {
                      const isDeleted = Boolean(cp?.excluido);
                      if (isDeleted && !canAdminTicket) {
                        return null;
                      }
                      const isRevealed =
                        isDeleted && Boolean(revealedDeletedIds[cp.id]);

                      const prevCp =
                        cpIdx > 0 ? checkpoints[cpIdx - 1] : null;
                      const showDaySep =
                        !prevCp ||
                        getDayKey(prevCp.criadoEm) !== getDayKey(cp.criadoEm);

                      if (isSystemCheckpoint(cp)) {
                        const sysCfg = getSystemLogConfig(cp.eventoTipo);
                        const SysIcon = sysCfg.icon;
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
                              className="flex w-full justify-center py-0.5"
                            >
                              <div
                                className={`inline-flex max-w-[92%] sm:max-w-[80%] items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium shadow-2xs ${sysCfg.pillClass}`}
                              >
                                <SysIcon className="h-3.5 w-3.5 shrink-0 opacity-85" />
                                <span className="text-center leading-snug break-words">
                                  {cp.texto}
                                </span>
                                {cp.criadoEm && (
                                  <span className="shrink-0 text-[10px] opacity-65 tabular-nums">
                                    • {formatTimeBr(cp.criadoEm)}
                                  </span>
                                )}
                              </div>
                            </motion.div>
                          </React.Fragment>
                        );
                      }

                      const sameAuthorAsPrev =
                        Boolean(prevCp) &&
                        !prevCp.excluido &&
                        !isDeleted &&
                        !isSystemCheckpoint(prevCp) &&
                        !isSystemCheckpoint(cp) &&
                        (prevCp.autorUid || prevCp.autorNome) ===
                          (cp.autorUid || cp.autorNome) &&
                        !showDaySep &&
                        new Date(cp.criadoEm).getTime() -
                          new Date(prevCp.criadoEm).getTime() <
                          5 * 60 * 1000;
                      const showHeader = !sameAuthorAsPrev;
                      const isMine =
                        Boolean(usuarioAtual?.uid) &&
                        cp.autorUid === usuarioAtual.uid;
                      const isHighlighted = highlightedCheckpointId === cp.id;
                      const marcoCfg = cp.marco
                        ? getMarcoColorConfig(cp.marco.cor)
                        : null;
                      const origemInfo = getAutorOrigemBadge(cp);
                      const isInternal = origemInfo.key === "interno";
                      const alignRight = isMine || isInternal;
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
                            dotClass: "bg-emerald-500",
                          }
                        : userColorMap.get(authorKey) || USER_CHAT_PALETTE[0];

                      // Bolha verde esmeralda para as próprias mensagens; demais internos à direita e externos/clientes à esquerda
                      const bubbleColorClasses = isDeleted
                        ? "border-dashed border-red-500/45 bg-red-500/[0.06] dark:bg-red-950/25"
                        : isMine
                        ? "border-emerald-500/35 dark:border-emerald-500/30 border-r-4 border-r-emerald-500 bg-emerald-600/15 dark:bg-emerald-700/35"
                        : alignRight
                        ? `${authorColor.cardAccentRight} border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90`
                        : `${authorColor.cardAccent} border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90`;

                      if (isDeleted && !isRevealed) {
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
                                alignRight ? "justify-end" : "justify-start"
                              }`}
                            >
                              <Tooltip
                                content="Clique para alternar a exibição desta mensagem excluída"
                                className="inline-flex"
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleRevealDeleted(cp.id)}
                                  className="inline-flex items-center gap-2 rounded-xl border border-dashed border-red-500/40 bg-red-500/[0.05] hover:bg-red-500/10 px-3 py-1.5 text-xs text-red-700 dark:text-red-300 transition cursor-pointer"
                                >
                                  <EyeOff className="h-3.5 w-3.5 shrink-0 opacity-80" />
                                  <span className="italic font-medium">
                                    Mensagem excluída e invisível
                                  </span>
                                  <span className="text-[10px] font-semibold opacity-70">
                                    • Clique para ver
                                  </span>
                                </button>
                              </Tooltip>
                            </motion.div>
                          </React.Fragment>
                        );
                      }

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
                              alignRight ? "justify-end" : "justify-start"
                            }`}
                          >
                            <div
                              onContextMenu={(e) =>
                                handleMessageContextMenu(e, cp)
                              }
                              className={`group relative w-fit min-w-[180px] max-w-[90%] md:max-w-[75%] rounded-2xl border px-3.5 py-2.5 transition-all duration-200 shadow-xs select-text ${
                                isHighlighted
                                  ? "ring-2 ring-emerald-500 border-emerald-500 bg-emerald-500/20"
                                  : alignRight
                                  ? `${bubbleColorClasses} rounded-tr-md`
                                  : `${bubbleColorClasses} rounded-tl-md`
                              }`}
                            >
                              {/* Faixa superior para mensagem excluída revelada ao admin */}
                              {isDeleted && (
                                <Tooltip
                                  content="Clique para ocultar novamente"
                                  className="mb-2 block w-full"
                                >
                                  <div
                                    onClick={() => toggleRevealDeleted(cp.id)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        toggleRevealDeleted(cp.id);
                                      }
                                    }}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-700 dark:text-red-300 cursor-pointer hover:bg-red-500/15 transition"
                                  >
                                    <span className="inline-flex items-center gap-1.5 font-medium italic">
                                      <Eye className="h-3.5 w-3.5 shrink-0" />
                                      Mensagem excluída e invisível • Clique
                                      para ocultar
                                    </span>
                                    <div className="flex items-center gap-2">
                                      {cp.excluidoPorNome && (
                                        <span className="text-[10px] opacity-80">
                                          por {cp.excluidoPorNome}
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        disabled={
                                          deletingCheckpointId === cp.id
                                        }
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleRestoreCheckpoint(cp.id);
                                        }}
                                        className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition disabled:opacity-50"
                                      >
                                        <RotateCcw className="h-2.5 w-2.5" />
                                        Restaurar
                                      </button>
                                    </div>
                                  </div>
                                </Tooltip>
                              )}

                              {/* Botão rápido de exclusão no hover (apenas admin_tickets_geral em mensagens ativas) */}
                              {canAdminTicket && !isDeleted && (
                                <Tooltip
                                  content="Excluir mensagem (invisível para os demais usuários)"
                                  className="absolute -top-2.5 -right-2.5 z-10 inline-flex"
                                >
                                  <button
                                    type="button"
                                    disabled={deletingCheckpointId === cp.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSoftDeleteCheckpoint(cp.id);
                                    }}
                                    aria-label="Excluir mensagem"
                                    className="flex h-6 w-6 items-center justify-center rounded-full border border-red-500/40 bg-white dark:bg-zinc-900 text-red-600 dark:text-red-400 shadow-sm opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-red-500 hover:text-white transition cursor-pointer disabled:opacity-50"
                                  >
                                    {deletingCheckpointId === cp.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-3 w-3" />
                                    )}
                                  </button>
                                </Tooltip>
                              )}

                              {/* Badge de Marco se este checkpoint for um marco */}
                              {cp.marco && marcoCfg && (
                                <div className="mb-1 flex items-center justify-between">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${marcoCfg.badgeClass}`}
                                  >
                                    <Bookmark className="h-2.5 w-2.5 fill-current" />
                                    Marco: {cp.marco.titulo}
                                  </span>
                                </div>
                              )}

                              {/* Cabeçalho compacto do balão: Avatar colorido por usuário, Nome e Origem */}
                              {showHeader && (
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <div
                                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold border shrink-0 ${authorColor.avatarClass}`}
                                    >
                                      {(cp.autorNome || "A")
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

                                    {/* Badge de Origem: Interno | Cliente | Externo */}
                                    <span
                                      className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide ${origemInfo.badgeClass}`}
                                    >
                                      {origemInfo.label}
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Bloco de citação caso seja resposta a outro checkpoint */}
                              {cp.replyTo && cp.replyTo.id && (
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

                              {/* Texto do Checkpoint */}
                              {cp.texto && (
                                <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words [text-wrap:pretty] leading-relaxed">
                                  {cp.texto}
                                </p>
                              )}

                              {/* Imagens do Checkpoint (Miniatura padronizada + Carrossel para múltiplas imagens) */}
                              {cp.imagens &&
                                cp.imagens.length > 0 &&
                                (() => {
                                  const totalImgs = cp.imagens.length;
                                  const activeIdx = Math.min(
                                    activeImageByCheckpoint[cp.id] ?? 0,
                                    totalImgs - 1
                                  );
                                  const activeImg = cp.imagens[activeIdx];

                                  const goToCheckpointImg = (nextIdx) => {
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
                                        <Tooltip
                                          content="Clique para ampliar a imagem"
                                          className="block w-full"
                                        >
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
                                          >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                              src={activeImg.url}
                                              alt={
                                                activeImg.nome ||
                                                "Imagem do checkpoint"
                                              }
                                              className="h-44 w-full object-cover transition duration-200 group-hover/img:scale-105"
                                            />
                                          </button>
                                        </Tooltip>

                                        {totalImgs > 1 && (
                                          <>
                                            <Tooltip
                                              content="Imagem anterior"
                                              className="absolute left-2 top-1/2 -translate-y-1/2 inline-flex"
                                            >
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  goToCheckpointImg(
                                                    activeIdx - 1
                                                  );
                                                }}
                                                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-md backdrop-blur-xs transition hover:bg-black/85"
                                              >
                                                <ChevronLeft className="h-4 w-4" />
                                              </button>
                                            </Tooltip>

                                            <Tooltip
                                              content="Próxima imagem"
                                              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex"
                                            >
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  goToCheckpointImg(
                                                    activeIdx + 1
                                                  );
                                                }}
                                                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-md backdrop-blur-xs transition hover:bg-black/85"
                                              >
                                                <ChevronRight className="h-4 w-4" />
                                              </button>
                                            </Tooltip>

                                            <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                                              {activeIdx + 1} / {totalImgs}
                                            </span>
                                          </>
                                        )}
                                      </div>

                                      {totalImgs > 1 && (
                                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5">
                                          {cp.imagens.map((thumb, tIdx) => {
                                            const isSelectedThumb =
                                              tIdx === activeIdx;
                                            return (
                                              <Tooltip
                                                key={`${cp.id}_thumb_${tIdx}`}
                                                content={`Ver imagem ${
                                                  tIdx + 1
                                                }${
                                                  thumb.nome
                                                    ? `: ${thumb.nome}`
                                                    : ""
                                                }`}
                                                className="inline-flex shrink-0"
                                              >
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    goToCheckpointImg(tIdx)
                                                  }
                                                  className={`relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border transition ${
                                                    isSelectedThumb
                                                      ? "border-emerald-500 ring-2 ring-emerald-500/40 scale-105"
                                                      : "border-zinc-200 dark:border-zinc-800 opacity-65 hover:opacity-100"
                                                  }`}
                                                >
                                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                                  <img
                                                    src={thumb.url}
                                                    alt={
                                                      thumb.nome ||
                                                      `Miniatura ${tIdx + 1}`
                                                    }
                                                    className="h-11 w-11 object-cover"
                                                  />
                                                </button>
                                              </Tooltip>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}

                              {/* Arquivos Anexados de qualquer tipo (sem exibir o nome bruto do arquivo) */}
                              {cp.arquivos && cp.arquivos.length > 0 && (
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
                                      <Tooltip
                                        key={`${cp.id}_arq_${arqIdx}`}
                                        content="Abrir ou baixar anexo"
                                        className="block w-full"
                                      >
                                        <a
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
                                              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                                Documento anexado
                                              </p>
                                              <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                                {formatFileSize(arq.tamanho)}
                                              </span>
                                            </div>
                                          </div>
                                          <ExternalLink className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                        </a>
                                      </Tooltip>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Player de Áudio Personalizado do Checkpoint */}
                              {cp.audio && cp.audio.url && (
                                <CustomChatAudioPlayer
                                  src={cp.audio.url}
                                  tamanho={cp.audio.tamanho}
                                />
                              )}

                              {/* Rodapé enxuto apenas com horário */}
                              <div className="mt-1 flex items-center justify-end gap-1.5">
                                <span className="text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                  {formatTimeBr(cp.criadoEm)}
                                </span>
                              </div>

                              {/* Editor Inline de Marco para este checkpoint */}
                              {editingMarcoCheckpointId === cp.id && (
                                <div className="mt-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                                      <Bookmark className="h-3.5 w-3.5" />
                                      Configurar Marco na Linha do Tempo
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingMarcoCheckpointId(null)
                                      }
                                      className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>

                                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                    <Input
                                      value={editMarcoTitulo}
                                      onChange={(e) =>
                                        setEditMarcoTitulo(e.target.value)
                                      }
                                      placeholder="Ex.: Diagnóstico inicial, Aprovação do cliente..."
                                      className="h-8 text-xs flex-1 bg-white dark:bg-zinc-900"
                                    />

                                    <div className="flex items-center gap-1">
                                      {MARCO_CORES.map((c) => (
                                        <Tooltip
                                          key={c.id}
                                          content={c.label}
                                          className="inline-flex"
                                        >
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setEditMarcoCor(c.id)
                                            }
                                            className={`h-6 w-6 rounded-full border flex items-center justify-center transition ${
                                              editMarcoCor === c.id
                                                ? "ring-2 ring-zinc-900 dark:ring-white scale-110"
                                                : "opacity-60 hover:opacity-100"
                                            }`}
                                          >
                                            <span
                                              className={`h-3.5 w-3.5 rounded-full ${c.dotClass}`}
                                            />
                                          </button>
                                        </Tooltip>
                                      ))}
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                      <Button
                                        type="button"
                                        size="sm"
                                        onClick={() =>
                                          handleSaveCheckpointMarco(
                                            cp.id,
                                            false
                                          )
                                        }
                                        disabled={savingMarcoId === cp.id}
                                        className="h-8 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold text-xs"
                                      >
                                        {savingMarcoId === cp.id ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          "Salvar"
                                        )}
                                      </Button>

                                      {cp.marco && (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() =>
                                            handleSaveCheckpointMarco(
                                              cp.id,
                                              true
                                            )
                                          }
                                          disabled={savingMarcoId === cp.id}
                                          className="h-8 text-xs border-red-500/40 text-red-600 dark:text-red-400"
                                        >
                                          Remover
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        </React.Fragment>
                      );
                    })
                  )}
                </div>

                {/* COMPOSITOR DE CHECKPOINT (fixo na base da caixa de chat) */}
                {!podeDarAndamento ? (
                  <div className="shrink-0 p-3 border-t border-zinc-200/70 dark:border-zinc-800/80 bg-zinc-50/90 dark:bg-zinc-900/75">
                    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <p className="text-xs text-amber-900 dark:text-amber-200 leading-snug">
                          {analistasTratando.length === 0
                            ? "Assuma a tratativa deste ticket para enviar mensagens no chat e alterar o status."
                            : "Apenas quem assumiu a tratativa ou possui a permissão de controle de status (controlar_status_solicitacoes) pode enviar mensagens e alterar o status."}
                        </p>
                      </div>
                      {!isSavedFinalOutcome && !usuarioJaAssumiu && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            handleUpdateTicketStatus({ assumir: true })
                          }
                          disabled={updatingStatus}
                          className="h-7 px-2.5 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-semibold text-xs shrink-0"
                        >
                          {updatingStatus ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                          ) : analistasTratando.length > 0 ? (
                            <UserPlus className="h-3.5 w-3.5 mr-1" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 mr-1" />
                          )}
                          {analistasTratando.length > 0
                            ? "Assumir também"
                            : "Assumir Tratativa"}
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                <form
                  onSubmit={handleSendCheckpoint}
                  className="shrink-0 p-3 border-t border-zinc-200/70 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/75 space-y-2"
                >
                  {/* Banner de Resposta ativa */}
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

                  {/* Pré-visualização de Arquivos e Áudio selecionados */}
                  {(selectedFilePreviews.length > 0 || audioSelecionado) && (
                    <div className="flex items-center gap-2 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-2">
                      {selectedFilePreviews.map((item, idx) =>
                        item.isImage && item.previewUrl ? (
                          <div
                            key={`${item.name}_${idx}`}
                            className="group/preview relative flex h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-900"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.previewUrl}
                              alt={item.name}
                              className="h-14 w-14 object-cover"
                            />
                            <Tooltip
                              content="Remover arquivo"
                              className="absolute top-1 right-1 inline-flex"
                            >
                              <button
                                type="button"
                                onClick={() => handleRemoveSelectedFile(idx)}
                                className="flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600 transition"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </Tooltip>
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
                            <Tooltip
                              content="Remover arquivo"
                              className="inline-flex shrink-0"
                            >
                              <button
                                type="button"
                                onClick={() => handleRemoveSelectedFile(idx)}
                                className="text-zinc-400 hover:text-red-500"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </Tooltip>
                          </div>
                        )
                      )}

                      {audioSelecionado && (
                        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 shrink-0">
                          <Volume2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span className="max-w-[180px] truncate font-semibold">
                            Áudio pronto ({formatFileSize(audioSelecionado.size)})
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
                      <Tooltip
                        content="Anexar arquivos, documentos, imagens ou áudio"
                        className="inline-flex shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={sendingCheckpoint || isRecordingAudio}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition"
                        >
                          <Paperclip className="h-4 w-4" />
                        </button>
                      </Tooltip>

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
                            htmlFor="checkpoint-textarea"
                            className="sr-only"
                          >
                            Inserir checkpoint
                          </Label>
                          <textarea
                            id="checkpoint-textarea"
                            rows={1}
                            value={textoMensagem}
                            onChange={(e) => setTextoMensagem(e.target.value)}
                            onPaste={handlePasteClipboard}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleSendCheckpoint();
                              }
                            }}
                            placeholder="Digite uma mensagem ou cole um arquivo (Ctrl+V)..."
                            className="w-full max-h-28 min-h-[32px] resize-none bg-transparent px-1 py-1 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none leading-snug"
                          />
                        </div>
                      )}

                      <Tooltip
                        content={
                          isRecordingAudio
                            ? "Concluir gravação de áudio"
                            : "Gravar áudio no microfone"
                        }
                        className="inline-flex shrink-0"
                      >
                        <button
                          type="button"
                          onClick={
                            isRecordingAudio
                              ? handleStopAudioRecording
                              : handleStartAudioRecording
                          }
                          disabled={sendingCheckpoint}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
                            isRecordingAudio
                              ? "bg-red-600 text-white animate-pulse"
                              : "text-zinc-500 hover:bg-zinc-200/70 hover:text-emerald-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-emerald-400"
                          }`}
                        >
                          <Mic className="h-4 w-4" />
                        </button>
                      </Tooltip>
                    </div>

                    <Tooltip
                      content="Enviar checkpoint"
                      className="inline-flex shrink-0"
                    >
                      <button
                        type="submit"
                        disabled={sendingCheckpoint || isRecordingAudio}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-md transition disabled:opacity-50"
                      >
                        {sendingCheckpoint ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4 translate-x-0.5" />
                        )}
                      </button>
                    </Tooltip>
                  </div>
                </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MENU DE CONTEXTO (CLIQUE COM O BOTÃO DIREITO NA MENSAGEM) */}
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

            {podeDarAndamento && (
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

            <button
              type="button"
              onClick={() => {
                handleStartEditMarco(contextMenu.checkpoint);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 transition"
            >
              <Bookmark className="h-3.5 w-3.5 text-amber-500" />
              <span>
                {contextMenu.checkpoint.marco
                  ? "Editar / Remover Marco"
                  : "Criar Marco"}
              </span>
            </button>

            {canAdminTicket &&
              (contextMenu.checkpoint.excluido ? (
                <button
                  type="button"
                  onClick={() => {
                    handleRestoreCheckpoint(contextMenu.checkpoint.id);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Restaurar mensagem</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    handleSoftDeleteCheckpoint(contextMenu.checkpoint.id);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 transition"
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  <span>Excluir mensagem</span>
                </button>
              ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de visualização ampliada de imagem (com carrossel/rolagem entre imagens da mensagem) */}
      <AnimatePresence>
        {zoomGallery &&
          Array.isArray(zoomGallery.images) &&
          zoomGallery.images.length > 0 && (() => {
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
                role="dialog"
                aria-modal="true"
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
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-zinc-200 truncate">
                        {currentZoomImg.nome || "Visualização de Imagem"}
                      </span>
                      {totalZoom > 1 && (
                        <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-[11px] font-bold text-amber-300 shrink-0">
                          {currentZoomIdx + 1} de {totalZoom}
                        </span>
                      )}
                    </div>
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
                        <Tooltip
                          content="Imagem anterior"
                          className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex"
                        >
                          <button
                            type="button"
                            onClick={() => navigateZoom(-1)}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white border border-zinc-700 hover:bg-amber-500 hover:text-zinc-950 transition"
                          >
                            <ChevronLeft className="h-5 w-5" />
                          </button>
                        </Tooltip>
                        <Tooltip
                          content="Próxima imagem"
                          className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex"
                        >
                          <button
                            type="button"
                            onClick={() => navigateZoom(1)}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white border border-zinc-700 hover:bg-amber-500 hover:text-zinc-950 transition"
                          >
                            <ChevronRight className="h-5 w-5" />
                          </button>
                        </Tooltip>
                      </>
                    )}
                  </div>

                  {/* Miniaturas de navegação rápida no modal */}
                  {totalZoom > 1 && (
                    <div className="flex items-center justify-center gap-2 overflow-x-auto py-1">
                      {zoomGallery.images.map((imgItem, idx) => (
                        <button
                          key={`zoom_thumb_${idx}`}
                          type="button"
                          onClick={() =>
                            setZoomGallery((prev) =>
                              prev ? { ...prev, index: idx } : null
                            )
                          }
                          className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg border transition ${
                            idx === currentZoomIdx
                              ? "border-amber-500 ring-2 ring-amber-500/40"
                              : "border-zinc-800 opacity-50 hover:opacity-100"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={imgItem.url}
                            alt={imgItem.nome || `Miniatura ${idx + 1}`}
                            className="h-12 w-12 object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              </motion.div>
            );
          })()}
      </AnimatePresence>

      {/* Sheet de Pagamentos do Ticket */}
      <Sheet open={pagamentosOpen} onOpenChange={setPagamentosOpen}>
        <SheetContent
          onClose={() => setPagamentosOpen(false)}
          className="w-full sm:max-w-2xl lg:w-[min(92vw,48rem)] lg:max-w-3xl overflow-y-auto"
        >
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              Pagamentos — {ticket.protocolo || `#${ticket.id}`}
            </SheetTitle>
            <SheetDescription>
              {ticket.clienteNome} • {ticket.solicitacaoNome}
              {ticket.uenNome ? ` • UEN ${ticket.uenNome}` : ""}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 py-5">
            <PagamentosPanel
              key={ticket.id}
              origem={PAGAMENTO_ORIGENS.TICKET}
              referenciaId={ticket.id}
              statusKey={`${ticket.statusTicket || ""}-${
                ticket.pagamentoLiberado ? "1" : "0"
              }`}
              title="Solicitações de Pagamento"
              onCountChange={setPagamentosCount}
              onPaymentCreated={(_pag, meta) => {
                if (meta?.liberacaoConsumida) {
                  setTicket((prev) =>
                    prev ? { ...prev, pagamentoLiberado: false } : prev
                  );
                }
              }}
              onLiberacaoChanged={(info) => {
                setTicket((prev) =>
                  prev
                    ? {
                        ...prev,
                        pagamentoLiberado: Boolean(info?.pagamentoLiberado),
                        pagamentoLiberadoPorNome:
                          info?.pagamentoLiberadoPorNome || null,
                        pagamentoLiberadoEm: info?.pagamentoLiberadoEm || null,
                      }
                    : prev
                );
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* Sheet de Edição Administrativa (permissão estrita: admin_tickets_geral) */}
      {canAdminTicket && (
        <TicketAdminEditSheet
          open={adminEditOpen}
          onOpenChange={setAdminEditOpen}
          ticket={ticket}
          ticketId={ticket.id}
          apiFetch={apiFetch}
          onSaved={(updatedTicket) => {
            setTicket(updatedTicket);
            setSelectedTarget(null);
            setSelectedConclusao(updatedTicket?.statusConclusao || "");
          }}
          onToast={showToast}
        />
      )}
    </div>
  );
}
