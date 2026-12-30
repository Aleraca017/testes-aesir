"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Ticket,
  ArrowLeft,
  Clock,
  UserCheck,
  Users,
  UserX,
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
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Download,
  Film,
  FileText,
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
  Lock,
  AlertTriangle,
  GitBranch,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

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

// Paleta de cores para diferenciar visualmente múltiplos participantes no chat (mesmo padrão da tratativa interna)
const USER_CHAT_PALETTE = [
  {
    id: "sky",
    cardBorder: "border-sky-500/35 dark:border-sky-500/30",
    cardAccent: "border-l-4 border-l-sky-500",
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
    cardBg: "bg-lime-500/[0.04] dark:bg-lime-500/[0.07]",
    avatarClass:
      "bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/40",
    nameClass: "text-lime-700 dark:text-lime-300",
    dotClass: "bg-lime-500",
  },
];

const CLIENT_STEPPER_STEPS = [
  { id: "pendente", label: "Pendente", order: 0, icon: Clock },
  { id: "análise", label: "Análise", order: 1, icon: Search },
  { id: "campo", label: "Campo", order: 2, icon: MapPin },
  { id: "concluído", label: "Concluído", order: 3, icon: CheckCircle2 },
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
    label: "Atendimento",
    badgeClass:
      "border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  };
}

function getClientStatusBadgeInfo(ticket) {
  const st = ticket?.statusCliente || "pendente";
  const label = ticket?.statusExibicao || "Pendente";

  if (st === "concluído") {
    return {
      label,
      className:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }

  if (st === "cancelado") {
    return {
      label: "Cancelado",
      className:
        "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
    };
  }

  if (st === "campo") {
    return {
      label: "Campo",
      className:
        "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    };
  }

  if (st === "análise") {
    return {
      label: "Análise",
      className:
        "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    };
  }

  return {
    label: label || "Pendente",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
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

const DOCUMENT_ONLY_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "exe",
  "msi",
  "bat",
  "cmd",
  "sh",
  "zip",
  "rar",
  "7z",
  "tar",
  "gz",
  "csv",
  "txt",
  "rtf",
  "json",
  "xml",
  "html",
  "htm",
  "md",
]);

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
  "bmp",
  "jfif",
  "ico",
  "svg",
]);

const VIDEO_EXTENSIONS = new Set([
  "mp4",
  "m4v",
  "mov",
  "webm",
  "ogv",
  "mkv",
  "avi",
  "3gp",
  "mpeg",
  "mpg",
]);

const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "ogg",
  "oga",
  "opus",
  "m4a",
  "aac",
  "flac",
  "wma",
  "amr",
  "weba",
]);

function extractFileExtension(nameOrPath) {
  if (typeof nameOrPath !== "string" || !nameOrPath.trim()) return "";
  let clean = nameOrPath.trim().split("?")[0].split("#")[0];
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // mantém string original se já estiver decodificada
  }
  const lastSegment = clean.split("/").pop() || clean;
  const lastDot = lastSegment.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === lastSegment.length - 1) return "";
  return lastSegment.slice(lastDot + 1).toLowerCase();
}

/**
 * Classifica rigidamente qualquer arquivo/anexo em:
 * - "image": apenas imagens reais (com preview visual)
 * - "video": apenas vídeos reais (com preview visual)
 * - "audio": áudios reais como mp3, wav, ogg, m4a, gravações (player de áudio)
 * - "document": pdf, docx, xlsx, exe e quaisquer outros documentos (sem preview, apenas download)
 */
function classifyMediaItem(item, { defaultCategory = "document" } = {}) {
  const mime = String(item?.tipo || item?.type || "")
    .trim()
    .toLowerCase();
  const ext =
    extractFileExtension(item?.nome || item?.name || "") ||
    extractFileExtension(item?.storagePath || "") ||
    extractFileExtension(item?.url || "");

  if (DOCUMENT_ONLY_EXTENSIONS.has(ext)) return "document";
  if (mime.startsWith("audio/") || AUDIO_EXTENSIONS.has(ext)) return "audio";
  if (mime.startsWith("video/") || VIDEO_EXTENSIONS.has(ext)) return "video";
  if (mime.startsWith("image/") || IMAGE_EXTENSIONS.has(ext)) return "image";
  if (defaultCategory === "audio") return "audio";
  return "document";
}

function getDisplayExtension(item) {
  const ext =
    extractFileExtension(item?.nome || item?.name || "") ||
    extractFileExtension(item?.storagePath || "") ||
    extractFileExtension(item?.url || "");
  return ext ? ext.toUpperCase().slice(0, 5) : "ARQ";
}

function partitionCheckpointMedia(cp) {
  const images = [];
  const videos = [];
  const audios = [];
  const documents = [];
  const seenUrls = new Set();

  const pushUnique = (targetArr, item) => {
    if (!item || !item.url) return;
    if (seenUrls.has(item.url)) return;
    seenUrls.add(item.url);
    targetArr.push(item);
  };

  const routeItem = (item, defaultCategory = "document") => {
    if (!item || !item.url) return;
    const cat = classifyMediaItem(item, { defaultCategory });
    if (cat === "image") pushUnique(images, item);
    else if (cat === "video") pushUnique(videos, item);
    else if (cat === "audio") pushUnique(audios, item);
    else pushUnique(documents, item);
  };

  if (Array.isArray(cp?.imagens)) {
    cp.imagens.forEach((item) => routeItem(item, "document"));
  }
  if (Array.isArray(cp?.videos)) {
    cp.videos.forEach((item) => routeItem(item, "document"));
  }
  if (Array.isArray(cp?.arquivos)) {
    cp.arquivos.forEach((item) => routeItem(item, "document"));
  }
  if (Array.isArray(cp?.audios)) {
    cp.audios.forEach((item) => routeItem(item, "audio"));
  }
  if (cp?.audio && cp.audio.url) {
    routeItem(cp.audio, "audio");
  }

  return { images, videos, audios, documents };
}

const WAVEFORM_BARS = [
  28, 52, 38, 70, 48, 86, 60, 42, 76, 92, 54, 34, 66, 82, 46, 58, 88, 62, 38,
  72, 50, 64, 40, 32,
];

function CustomChatAudioPlayer({ src, tamanho, nome }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  const showAudioName =
    typeof nome === "string" &&
    nome.trim() &&
    !nome.trim().startsWith("gravacao_voz_");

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

      <button
        type="button"
        onClick={togglePlay}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-xs transition cursor-pointer"
        title={isPlaying ? "Pausar áudio" : "Reproduzir áudio"}
      >
        {isPlaying ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 fill-current translate-x-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        {showAudioName && (
          <p
            className="truncate text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 leading-tight"
            title={nome}
          >
            {nome}
          </p>
        )}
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
          title="Clique para avançar ou retroceder o áudio"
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
        className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
        title="Alterar velocidade de reprodução"
      >
        {playbackRate}x
      </button>
    </div>
  );
}

export function ClienteTicketChatView({
  ticketId,
  clienteIdParam = "",
  onBack,
  onTicketUpdated,
}) {
  const { apiFetch } = useApiAuth();

  // Estados gerais do ticket
  const [ticket, setTicket] = useState(null);
  const [usuarioAtual, setUsuarioAtual] = useState(null);
  const [loadingTicket, setLoadingTicket] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // Painéis retráteis da coluna esquerda
  const [dadosClienteExpandidos, setDadosClienteExpandidos] = useState(true);
  const [marcosOpen, setMarcosOpen] = useState(false);

  // Modal de confirmação de cancelamento
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState("");
  const [cancellingTicket, setCancellingTicket] = useState(false);

  // Menu de contexto do botão direito nas mensagens
  const [contextMenu, setContextMenu] = useState(null);

  // Estados do Chat (SSE)
  const [checkpoints, setCheckpoints] = useState([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [sseError, setSseError] = useState("");
  const [highlightedCheckpointId, setHighlightedCheckpointId] = useState(null);

  // Estados do Compositor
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

  // Feedback de cópia de imagem e modal de zoom
  const [copiedImageKey, setCopiedImageKey] = useState(null);
  const [zoomGallery, setZoomGallery] = useState(null);
  const [activeImageByCheckpoint, setActiveImageByCheckpoint] = useState({});

  const fileInputRef = useRef(null);
  const chatScrollContainerRef = useRef(null);
  const initialScrollDoneRef = useRef(false);
  const onTicketUpdatedRef = useRef(onTicketUpdated);

  useEffect(() => {
    onTicketUpdatedRef.current = onTicketUpdated;
  }, [onTicketUpdated]);

  const clienteQuerySuffix = clienteIdParam
    ? `?clienteId=${encodeURIComponent(clienteIdParam)}`
    : "";

  // Pré-visualização de arquivos selecionados no compositor (preview visual apenas para imagens e vídeos)
  const selectedFilePreviews = useMemo(() => {
    return arquivosSelecionados.map((file) => {
      const category = classifyMediaItem(file);
      const isImage = category === "image";
      const isVideo = category === "video";
      const isAudio = category === "audio";
      return {
        file,
        name: file.name,
        size: file.size,
        type: file.type || "application/octet-stream",
        category,
        isImage,
        isVideo,
        isAudio,
        previewUrl: isImage || isVideo ? URL.createObjectURL(file) : null,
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

  useEscapeToClose(cancelModalOpen, () => setCancelModalOpen(false), {
    enabled: !cancellingTicket,
  });
  useEscapeToClose(
    Boolean(
      zoomGallery &&
        Array.isArray(zoomGallery.images) &&
        zoomGallery.images.length > 0
    ),
    () => setZoomGallery(null)
  );
  useEscapeToClose(Boolean(contextMenu), () => setContextMenu(null));

  // Fecha menu de contexto ao clicar fora
  useEffect(() => {
    if (!contextMenu) return;
    const handleClose = () => setContextMenu(null);
    window.addEventListener("click", handleClose);
    return () => {
      window.removeEventListener("click", handleClose);
    };
  }, [contextMenu]);

  // 1. Carrega detalhes iniciais do ticket
  useEffect(() => {
    if (!ticketId) return;
    let active = true;
    initialScrollDoneRef.current = false;

    async function loadTicketDetails() {
      try {
        const res = await apiFetch(
          `/api/tickets/cliente/historico/${encodeURIComponent(
            ticketId
          )}${clienteQuerySuffix}`,
          {
            method: "GET",
            cache: "no-store",
          }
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
        setUsuarioAtual(data.usuario || null);
        setErrorMsg("");
      } catch {
        if (active) {
          setErrorMsg("Erro de comunicação ao buscar detalhes da solicitação.");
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
  }, [ticketId, clienteQuerySuffix, apiFetch]);

  // 2. Conexão SSE em tempo real (checkpoints + atualizações de status do ticket) enviando Bearer token via apiFetch
  useEffect(() => {
    if (!ticketId) return;

    const abortController = new AbortController();
    let reconnectTimeout = null;
    let isUnmounted = false;

    async function connectChatSse() {
      try {
        setSseError("");
        const response = await apiFetch(
          `/api/tickets/cliente/historico/${encodeURIComponent(
            ticketId
          )}/chat${clienteQuerySuffix}`,
          {
            method: "GET",
            headers: {
              Accept: "text/event-stream",
            },
            signal: abortController.signal,
          }
        );

        if (response.status === 403 || response.status === 404) {
          if (!isUnmounted) {
            setSseConnected(false);
            setSseError("Sem acesso ao canal em tempo real.");
          }
          return;
        }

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
                  setCheckpoints(parsed.checkpoints.filter((cp) => !cp?.excluido));
                }
              } catch {
                // ignora chunk malformado
              }
            } else if (eventType === "ticket" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                if (parsed.ticket) {
                  setTicket(parsed.ticket);
                  if (onTicketUpdatedRef.current) {
                    onTicketUpdatedRef.current(parsed.ticket);
                  }
                }
              } catch {
                // ignora chunk malformado
              }
            } else if (eventType === "error" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                if (parsed.message) {
                  setSseError(parsed.message);
                }
              } catch {
                // ignora
              }
            }
          }
        }

        if (!isUnmounted) {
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
      abortController.abort();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [ticketId, clienteQuerySuffix, apiFetch]);

  // Scroll inicial suave para o final do chat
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

  // Lista somente leitura dos marcos registrados no chat
  const marcosDoChat = useMemo(() => {
    return checkpoints.filter(
      (cp) =>
        !isSystemCheckpoint(cp) &&
        cp?.marco &&
        typeof cp.marco.titulo === "string" &&
        cp.marco.titulo.trim() !== ""
    );
  }, [checkpoints]);

  // Mapa dinâmico de cores por participante
  const userColorMap = useMemo(() => {
    const map = new Map();
    let paletteIndex = 0;

    for (const cp of checkpoints) {
      if (isSystemCheckpoint(cp)) continue;
      const authorKey = cp.autorUid || cp.autorNome || "anon";
      if (usuarioAtual?.uid && cp.autorUid === usuarioAtual.uid) {
        continue;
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

  // Cancelamento da solicitação pelo cliente (grava "cancelado cliente", exibe "Cancelado")
  const handleConfirmCancelTicket = async (e) => {
    if (e) e.preventDefault();
    if (!ticketId || cancellingTicket) return;

    setCancellingTicket(true);
    try {
      const res = await apiFetch(
        `/api/tickets/cliente/historico/${encodeURIComponent(
          ticketId
        )}${clienteQuerySuffix}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            acao: "cancelar",
            motivo: motivoCancelamento.trim(),
          }),
        }
      );
      const data = await res.json();

      if (!res.ok) {
        toast.error("Não foi possível cancelar", {
          description:
            data?.error || "Verifique o status atual da solicitação.",
        });
        return;
      }

      if (data.ticket) {
        setTicket(data.ticket);
        if (onTicketUpdatedRef.current) {
          onTicketUpdatedRef.current(data.ticket);
        }
      }

      setCancelModalOpen(false);
      setMotivoCancelamento("");
      toast.success("Solicitação cancelada", {
        description: "O status da sua solicitação foi atualizado para Cancelado.",
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível cancelar a solicitação no momento.",
      });
    } finally {
      setCancellingTicket(false);
    }
  };

  // Seleção de arquivos para o chat
  const handleSelectFiles = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const audioFiles = files.filter((f) => classifyMediaItem(f) === "audio");
    const otherFiles = files.filter((f) => classifyMediaItem(f) !== "audio");

    const remainingAudios = [...audioFiles];
    if (!audioSelecionado && remainingAudios.length > 0) {
      setAudioSelecionado(remainingAudios.shift());
    }

    const toAppend = [...otherFiles, ...remainingAudios];
    if (toAppend.length > 0) {
      setArquivosSelecionados((prev) => [...prev, ...toAppend].slice(0, 10));
    }
    e.target.value = "";
  };

  // Colar imagem ou arquivo via Ctrl+V
  const handlePasteClipboard = (e) => {
    const clipboardItems = Array.from(e.clipboardData?.items || []);
    if (!clipboardItems.length) return;

    const pastedFiles = [];
    for (const item of clipboardItems) {
      if (item.kind === "file") {
        const blob = item.getAsFile();
        if (blob) {
          if (classifyMediaItem(blob) === "image") {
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
      const pastedAudios = pastedFiles.filter(
        (f) => classifyMediaItem(f) === "audio"
      );
      const pastedOthers = pastedFiles.filter(
        (f) => classifyMediaItem(f) !== "audio"
      );

      if (!audioSelecionado && pastedAudios.length > 0) {
        setAudioSelecionado(pastedAudios.shift());
      }

      const toAppend = [...pastedOthers, ...pastedAudios];
      if (toAppend.length > 0) {
        setArquivosSelecionados((prev) => [...prev, ...toAppend].slice(0, 10));
      }

      toast.info(
        pastedFiles.length === 1
          ? "Arquivo colado da área de transferência!"
          : `${pastedFiles.length} arquivos colados da área de transferência!`
      );
    }
  };

  const handleRemoveSelectedFile = (index) => {
    setArquivosSelecionados((prev) => prev.filter((_, i) => i !== index));
  };

  // Gravação de áudio pelo microfone
  const handleStartAudioRecording = async () => {
    if (isRecordingAudio) return;
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        toast.error("Seu navegador não suporta gravação direta de áudio.");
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
      toast.error(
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

  // Enviar nova mensagem no chat de tratativas
  const handleSendCheckpoint = async (e) => {
    if (e) e.preventDefault();
    if (sendingCheckpoint || ticket?.isCancelado) return;

    const trimmedText = textoMensagem.trim();
    if (
      !trimmedText &&
      arquivosSelecionados.length === 0 &&
      !audioSelecionado
    ) {
      toast.info(
        "Digite uma mensagem, anexe um arquivo ou grave um áudio antes de enviar."
      );
      return;
    }

    setSendingCheckpoint(true);
    try {
      const formData = new FormData();
      const replyMedia = replyingTo ? partitionCheckpointMedia(replyingTo) : null;
      const payloadObj = {
        texto: trimmedText,
        replyTo: replyingTo
          ? {
              id: replyingTo.id,
              autorNome: replyingTo.autorNome,
              texto:
                replyingTo.texto ||
                (replyMedia?.images.length
                  ? "[Imagem anexada]"
                  : replyMedia?.videos.length
                  ? "[Vídeo anexado]"
                  : replyMedia?.audios.length
                  ? "[Áudio anexado]"
                  : replyMedia?.documents.length
                  ? `[Arquivo: ${replyMedia.documents[0].nome || "Anexo"}]`
                  : ""),
              temImagem: Boolean(replyMedia?.images.length),
              temArquivo: Boolean(
                replyMedia?.documents.length || replyMedia?.videos.length
              ),
              temAudio: Boolean(replyMedia?.audios.length),
            }
          : null,
      };

      formData.append("payload", JSON.stringify(payloadObj));

      if (audioSelecionado) {
        formData.append("audio", audioSelecionado);
      }

      for (const file of arquivosSelecionados) {
        const category = classifyMediaItem(file);
        if (category === "image") {
          formData.append("imagens", file);
        } else if (category === "audio") {
          formData.append("audio", file);
        } else {
          formData.append("arquivos", file);
        }
      }

      const res = await apiFetch(
        `/api/tickets/cliente/historico/${encodeURIComponent(
          ticketId
        )}/chat${clienteQuerySuffix}`,
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Não foi possível enviar a mensagem.");
        return;
      }

      setTextoMensagem("");
      setArquivosSelecionados([]);
      setAudioSelecionado(null);
      setReplyingTo(null);

      if (data.checkpoint) {
        setCheckpoints((prev) => {
          const exists = prev.some((c) => c.id === data.checkpoint.id);
          return exists ? prev : [...prev, data.checkpoint];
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
      toast.error("Falha de conexão ao enviar mensagem.");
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
      toast.success("Texto copiado para a área de transferência!");
    } catch {
      toast.error("Não foi possível copiar o texto.");
    }
  };

  // Menu de contexto ao clicar com o botão direito
  const handleMessageContextMenu = (e, cp) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 220;
    const menuHeight = 160;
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

  // Copiar imagem para área de transferência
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
        toast.success("Imagem copiada para a área de transferência!");
      } else {
        await navigator.clipboard.writeText(imgUrl);
        setCopiedImageKey(uniqueKey);
        toast.success("Link da imagem copiado para a área de transferência!");
      }
    } catch {
      try {
        await navigator.clipboard.writeText(imgUrl);
        setCopiedImageKey(uniqueKey);
        toast.success("URL da imagem copiada para a área de transferência!");
      } catch {
        toast.error("Não foi possível copiar a imagem.");
      }
    } finally {
      setTimeout(() => {
        setCopiedImageKey((prev) => (prev === uniqueKey ? null : prev));
      }, 2000);
    }
  };

  if (loadingTicket) {
    return (
      <div className="flex min-h-full lg:h-full w-full flex-col lg:overflow-hidden px-4 sm:px-6 py-4 gap-4 bg-zinc-50 dark:bg-zinc-950">
        <div className="flex items-center gap-3 text-zinc-500 dark:text-zinc-400 shrink-0">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
          <span className="text-sm font-medium">
            Carregando detalhes e chat em tempo real da solicitação...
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
      <div className="w-full px-4 sm:px-6 py-6 max-w-4xl mx-auto space-y-6">
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-6 w-6 text-red-500 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  Solicitação indisponível
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                  {errorMsg ||
                    "A solicitação não foi encontrada ou não está disponível para o seu acesso."}
                </p>
              </div>
            </div>
            <Button variant="outline" type="button" onClick={onBack}>
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Voltar ao Histórico
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const statusInfo = getClientStatusBadgeInfo(ticket);
  const currentStepOrder = CLIENT_STEPPER_STEPS.findIndex(
    (s) => s.id === ticket.statusCliente
  );

  return (
    <div className="min-h-full lg:h-full w-full flex flex-col lg:overflow-hidden overflow-x-hidden bg-zinc-50 dark:bg-zinc-950">
      <div className="flex-1 min-h-0 w-full">
        <div className="h-full px-3 sm:px-4 lg:px-5 py-3 lg:py-4 w-full max-w-[1850px] mx-auto">
          <div className="flex flex-col lg:flex-row lg:h-full gap-4 lg:gap-5 min-h-0 items-stretch">
            {/* ════════════════════════════════════════════════════════════
                COLUNA ESQUERDA: HEADER + INFORMAÇÕES + CANCELAR + MARCOS + DADOS
            ════════════════════════════════════════════════════════════ */}
            <div className="w-full lg:w-[410px] xl:w-[460px] 2xl:w-[500px] lg:shrink-0 lg:h-full flex flex-col gap-3 min-h-0 lg:overflow-y-auto overscroll-contain lg:pr-1">
              {/* Barra superior compacta */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onBack}
                    className="h-8 px-2 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                    Voltar
                  </Button>

                  <span
                    className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300 truncate max-w-[190px]"
                    title={`ID: ${ticket.id}`}
                  >
                    <Ticket className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    {ticket.protocolo || `#${ticket.id.slice(0, 8)}`}
                  </span>
                </div>

                {marcosDoChat.length > 0 && (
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
                    title="Exibir ou ocultar marcos da tratativa"
                  >
                    <Bookmark className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                    Marcos ({marcosDoChat.length})
                  </Button>
                )}
              </div>

              {/* Card Principal: Identificação, Resumo e Ação de Cancelar */}
              <div className="shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 p-3.5 sm:p-4 space-y-3 shadow-xs">
                {/* Cliente + Atualização */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 px-2 py-0.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: ticket.clienteCor || "#3b82f6" }}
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

                  {ticket.cidadeUf && ticket.cidadeUf !== "-" && (
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <MapPin className="h-3 w-3 shrink-0 text-zinc-400" />
                      <span>{ticket.cidadeUf}</span>
                    </div>
                  )}
                </div>

                {/* Grade 2x2: Categoria | Abertura | Status | Solicitante */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800">
                  <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                      <Tag className="w-3 h-3 text-emerald-500 shrink-0" />
                      Categoria
                    </span>
                    <p
                      className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate"
                      title={ticket.categoria || ticket.solicitacaoNome}
                    >
                      {ticket.categoria || ticket.solicitacaoNome}
                    </p>
                  </div>

                  <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                      <Clock className="w-3 h-3 text-emerald-500 shrink-0" />
                      Abertura
                    </span>
                    <p className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                      {formatDateTimeBr(ticket.dataAbertura)}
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
                        ticket.criadoPorNome ||
                        ticket.criadoPorEmail ||
                        "Cliente"
                      }
                    >
                      {ticket.criadoPorNome ||
                        ticket.criadoPorEmail ||
                        "Cliente"}
                    </p>
                  </div>
                </div>

                {/* Botão de Cancelar Solicitação (disponível enquanto não finalizada/cancelada) */}
                {ticket.podeCancelar ? (
                  <div className="pt-1 flex items-center justify-between gap-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Precisa encerrar este pedido?
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCancelModalOpen(true)}
                      className="h-8 px-3 text-xs border-red-500/35 text-red-600 hover:bg-red-500/10 hover:text-red-700 hover:border-red-500/50 dark:text-red-400 dark:hover:text-red-300"
                    >
                      <Ban className="h-3.5 w-3.5 mr-1.5" />
                      Cancelar Solicitação
                    </Button>
                  </div>
                ) : ticket.isCancelado ? (
                  <div className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                    <Ban className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-medium">
                      Esta solicitação está cancelada.
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Painel Retrátil: Marcos do Ticket (somente leitura) */}
              <AnimatePresence>
                {marcosOpen && marcosDoChat.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col shrink-0 max-lg:fixed max-lg:inset-3 max-lg:z-50"
                  >
                    <div
                      onClick={() => setMarcosOpen(false)}
                      className="fixed inset-0 -z-10 bg-black/60 backdrop-blur-xs lg:hidden"
                    />

                    <div className="flex flex-col rounded-2xl border border-emerald-500/30 dark:border-emerald-500/25 bg-white dark:bg-zinc-900/70 p-3.5 h-full lg:h-[260px] min-h-0 shadow-xl lg:shadow-none overflow-hidden">
                      <div className="flex items-center justify-between mb-2.5 shrink-0">
                        <h3 className="text-sm font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-2">
                          <Bookmark className="w-4 h-4 text-emerald-500" />
                          Marcos do atendimento ({marcosDoChat.length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => setMarcosOpen(false)}
                          className="p-1 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                          title="Fechar marcos"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 space-y-3">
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
                              Abertura da solicitação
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

              {/* Card Final da Coluna Esquerda: Dados Enviados e Anexos */}
              <div className="shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 flex flex-col overflow-hidden shadow-xs">
                <div className="shrink-0 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        Dados e Anexos Enviados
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

                    {ticket.anexos && ticket.anexos.length > 0 && (
                      <div className="space-y-2">
                        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          <Paperclip className="h-3.5 w-3.5 text-emerald-500" />
                          Anexos da solicitação ({ticket.anexos.length})
                        </span>

                        <div className="flex flex-wrap gap-2">
                          {ticket.anexos.map((anexo, index) => {
                            const category = classifyMediaItem(anexo);

                            if (category === "image" && anexo.url) {
                              return (
                                <button
                                  key={anexo.id || index}
                                  type="button"
                                  onClick={() => {
                                    const imageAnexos = ticket.anexos
                                      .filter(
                                        (a) =>
                                          classifyMediaItem(a) === "image" &&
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
                                  className="block relative group overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-emerald-400/60 transition-colors w-20 h-20 shrink-0 bg-black/40 cursor-pointer"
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

                            if (category === "video" && anexo.url) {
                              return (
                                <div
                                  key={anexo.id || index}
                                  className="w-full overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-black/90"
                                >
                                  <video
                                    src={anexo.url}
                                    controls
                                    preload="metadata"
                                    playsInline
                                    className="max-h-48 w-full object-contain bg-black"
                                  />
                                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-zinc-100/90 dark:bg-zinc-900/90 text-[11px]">
                                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                                      {anexo.nome || `Vídeo ${index + 1}`}
                                    </span>
                                    <span className="text-[10px] text-zinc-500 shrink-0">
                                      {formatFileSize(anexo.tamanho)}
                                    </span>
                                  </div>
                                </div>
                              );
                            }

                            if (category === "audio" && anexo.url) {
                              return (
                                <div key={anexo.id || index} className="w-full">
                                  <CustomChatAudioPlayer
                                    src={anexo.url}
                                    tamanho={anexo.tamanho}
                                    nome={anexo.nome}
                                  />
                                </div>
                              );
                            }

                            return (
                              <a
                                key={anexo.id || index}
                                href={anexo.url}
                                download={anexo.nome || ""}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2.5 px-3 py-2 bg-zinc-100/80 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 rounded-xl hover:border-emerald-400/60 transition-colors text-sm text-zinc-700 dark:text-zinc-300 w-full group"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-zinc-200/70 dark:bg-white/5 flex items-center justify-center shrink-0">
                                    <FileText className="w-4 h-4 text-zinc-500 dark:text-zinc-400 group-hover:text-emerald-400" />
                                  </div>
                                  <div className="flex flex-col overflow-hidden">
                                    <span className="truncate font-medium text-zinc-900 dark:text-zinc-200 text-xs">
                                      {anexo.nome || `Anexo ${index + 1}`}
                                    </span>
                                    <span className="text-[10px] text-zinc-500">
                                      {getDisplayExtension(anexo)} &bull;{" "}
                                      {formatFileSize(anexo.tamanho)}
                                    </span>
                                  </div>
                                </div>
                                <Download className="h-3.5 w-3.5 text-zinc-400 group-hover:text-emerald-500 shrink-0" />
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
                COLUNA DIREITA: CHAT DE TRATATIVAS EM TEMPO REAL (SSE)
            ════════════════════════════════════════════════════════════ */}
            <div className="flex-1 min-w-0 w-full lg:h-full flex flex-col min-h-[540px] lg:min-h-0">
              <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 overflow-hidden shadow-xs">
                {/* Header do Chat: Título + SSE + Analista + Andamento (Stepper somente leitura) */}
                <div className="relative z-20 shrink-0 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/70 space-y-2.5">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                        <MessageSquare className="w-4 h-4 text-emerald-500" />
                        Chat de Tratativas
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
                          : sseError || "Conectando..."}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          ticket.tratadoPorNome
                            ? "border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-950/60 text-zinc-800 dark:text-zinc-200"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {Array.isArray(ticket.tratadoPor) &&
                          ticket.tratadoPor.length > 1
                            ? "Analistas:"
                            : "Analista:"}
                        </span>
                        <span
                          className="font-semibold truncate max-w-[240px]"
                          title={ticket.tratadoPorNome || undefined}
                        >
                          {ticket.tratadoPorNome || "Aguardando atendimento"}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Acompanhamento de Etapa (Somente leitura para o cliente) */}
                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Andamento da solicitação
                      </span>
                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                        Atualização automática em tempo real
                      </span>
                    </div>

                    {ticket.isCancelado ? (
                      <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
                        <Ban className="h-4 w-4 shrink-0" />
                        <span>Status atual: Cancelado</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 min-w-0">
                        {CLIENT_STEPPER_STEPS.map((step, idx) => {
                          const StepIcon = step.icon;
                          const isActive = ticket.statusCliente === step.id;
                          const isCompleted =
                            currentStepOrder > idx && currentStepOrder !== -1;

                          let stepClass =
                            "border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 text-zinc-500 dark:text-zinc-500";

                          if (isActive && step.id === "pendente") {
                            stepClass =
                              "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30 font-semibold";
                          } else if (isActive && step.id === "análise") {
                            stepClass =
                              "border-blue-500/60 bg-blue-500/15 text-blue-800 dark:text-blue-300 ring-1 ring-blue-500/30 font-semibold";
                          } else if (isActive && step.id === "campo") {
                            stepClass =
                              "border-indigo-500/60 bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 ring-1 ring-indigo-500/30 font-semibold";
                          } else if (isActive && step.id === "concluído") {
                            stepClass =
                              "border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500/30 font-semibold";
                          } else if (isCompleted) {
                            stepClass =
                              "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
                          }

                          return (
                            <React.Fragment key={step.id}>
                              <div
                                className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs transition ${stepClass}`}
                              >
                                {isCompleted ? (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                ) : (
                                  <StepIcon className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span className="truncate">{step.label}</span>
                              </div>

                              {idx < CLIENT_STEPPER_STEPS.length - 1 && (
                                <ChevronRight
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    isCompleted
                                      ? "text-emerald-500"
                                      : "text-zinc-300 dark:text-zinc-700"
                                  }`}
                                />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Área Rolável de Mensagens (exatamente no padrão de tratativas/[id]/page.js) */}
                <div
                  ref={chatScrollContainerRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-4 space-y-2.5 bg-zinc-50/70 dark:bg-zinc-950/60"
                >
                  {checkpoints.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-14 px-4 space-y-2">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-400">
                        <MessageSquare className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                        Nenhuma mensagem registrada ainda
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
                        Envie uma mensagem abaixo com texto, arquivos, imagens
                        ou áudio para interagir em tempo real com a equipe de
                        atendimento. Clique com o botão direito em qualquer
                        mensagem para responder ou copiar.
                      </p>
                    </div>
                  ) : (
                    checkpoints.map((cp, cpIdx) => {
                      const prevCp = cpIdx > 0 ? checkpoints[cpIdx - 1] : null;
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
                      const authorKey = cp.autorUid || cp.autorNome || "anon";
                      const authorColor = isMine
                        ? {
                            avatarClass:
                              "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-500/40",
                            nameClass: "text-emerald-700 dark:text-emerald-400",
                            dotClass: "bg-emerald-500",
                          }
                        : userColorMap.get(authorKey) || USER_CHAT_PALETTE[0];

                      const bubbleColorClasses = isMine
                        ? "border-emerald-500/35 dark:border-emerald-500/30 border-r-4 border-r-emerald-500 bg-emerald-600/15 dark:bg-emerald-700/35"
                        : `${authorColor.cardAccent} border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90`;

                      const media = partitionCheckpointMedia(cp);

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
                              title="Clique com o botão direito para opções da mensagem"
                              className={`group relative w-fit min-w-[180px] max-w-[90%] md:max-w-[75%] rounded-2xl border px-3.5 py-2.5 transition-all duration-200 shadow-xs select-text ${
                                isHighlighted
                                  ? "ring-2 ring-emerald-500 border-emerald-500 bg-emerald-500/20"
                                  : isMine
                                  ? `${bubbleColorClasses} rounded-tr-md`
                                  : `${bubbleColorClasses} rounded-tl-md`
                              }`}
                            >
                              {/* Badge de Marco (somente leitura) */}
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

                              {/* Cabeçalho compacto do balão */}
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

                                    <span
                                      className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide ${origemInfo.badgeClass}`}
                                    >
                                      {origemInfo.label}
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Citação de resposta */}
                              {cp.replyTo && cp.replyTo.id && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    scrollToCheckpoint(cp.replyTo.id)
                                  }
                                  className="mb-1.5 w-full text-left rounded-lg border-l-3 border-emerald-500 bg-black/5 dark:bg-black/25 px-2.5 py-1 text-[11px] transition hover:bg-emerald-500/15 cursor-pointer"
                                >
                                  <span className="font-bold text-emerald-700 dark:text-emerald-300 block leading-tight">
                                    Em resposta a {cp.replyTo.autorNome}
                                  </span>
                                  <p className="text-zinc-600 dark:text-zinc-300 truncate">
                                    {cp.replyTo.texto || "[Mídia anexada]"}
                                  </p>
                                </button>
                              )}

                              {/* Texto */}
                              {cp.texto && (
                                <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words [text-wrap:pretty] leading-relaxed">
                                  {cp.texto}
                                </p>
                              )}

                              {/* Preview visual apenas para IMAGENS reais (carrossel para múltiplas imagens) */}
                              {media.images.length > 0 &&
                                (() => {
                                  const totalImgs = media.images.length;
                                  const activeIdx = Math.min(
                                    activeImageByCheckpoint[cp.id] ?? 0,
                                    totalImgs - 1
                                  );
                                  const activeImg = media.images[activeIdx];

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
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setZoomGallery({
                                              images: media.images.map((i) => ({
                                                url: i.url,
                                                nome: i.nome,
                                              })),
                                              index: activeIdx,
                                            })
                                          }
                                          className="relative block h-44 w-full overflow-hidden bg-zinc-900/20 cursor-pointer"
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
                                                goToCheckpointImg(
                                                  activeIdx - 1
                                                );
                                              }}
                                              className="absolute left-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-md backdrop-blur-xs transition hover:bg-black/85 cursor-pointer"
                                              title="Imagem anterior"
                                            >
                                              <ChevronLeft className="h-4 w-4" />
                                            </button>

                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                goToCheckpointImg(
                                                  activeIdx + 1
                                                );
                                              }}
                                              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-md backdrop-blur-xs transition hover:bg-black/85 cursor-pointer"
                                              title="Próxima imagem"
                                            >
                                              <ChevronRight className="h-4 w-4" />
                                            </button>

                                            <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                                              {activeIdx + 1} / {totalImgs}
                                            </span>
                                          </>
                                        )}
                                      </div>

                                      {totalImgs > 1 && (
                                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5">
                                          {media.images.map((thumb, tIdx) => {
                                            const isSelectedThumb =
                                              tIdx === activeIdx;
                                            return (
                                              <button
                                                key={`${cp.id}_thumb_${tIdx}`}
                                                type="button"
                                                onClick={() =>
                                                  goToCheckpointImg(tIdx)
                                                }
                                                className={`relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border transition cursor-pointer ${
                                                  isSelectedThumb
                                                    ? "border-emerald-500 ring-2 ring-emerald-500/40 scale-105"
                                                    : "border-zinc-200 dark:border-zinc-800 opacity-65 hover:opacity-100"
                                                }`}
                                                title={`Ver imagem ${
                                                  tIdx + 1
                                                }: ${thumb.nome || ""}`}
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
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}

                              {/* Preview visual apenas para VÍDEOS reais */}
                              {media.videos.length > 0 && (
                                <div className="mt-2 w-full max-w-[300px] sm:max-w-[340px] space-y-2">
                                  {media.videos.map((vid, vidIdx) => (
                                    <div
                                      key={`${cp.id}_vid_${vidIdx}`}
                                      className="overflow-hidden rounded-xl border border-emerald-500/25 dark:border-emerald-500/20 bg-black shadow-xs"
                                    >
                                      <video
                                        src={vid.url}
                                        controls
                                        preload="metadata"
                                        playsInline
                                        className="max-h-60 w-full bg-black object-contain"
                                      />
                                      <div className="flex items-center justify-between gap-2 bg-zinc-100/90 dark:bg-zinc-900/90 px-2.5 py-1.5 text-[11px]">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <Film className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                          <span
                                            className="truncate font-medium text-zinc-800 dark:text-zinc-200"
                                            title={vid.nome || "Vídeo anexado"}
                                          >
                                            {vid.nome || "Vídeo anexado"}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                          {vid.tamanho ? (
                                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                              {formatFileSize(vid.tamanho)}
                                            </span>
                                          ) : null}
                                          <a
                                            href={vid.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-zinc-500 hover:text-emerald-600 dark:text-zinc-400 dark:hover:text-emerald-400"
                                            title="Abrir vídeo em nova aba"
                                          >
                                            <ExternalLink className="h-3.5 w-3.5" />
                                          </a>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Áudios (MP3, WAV, OGG, M4A, gravações) renderizados sempre como player de áudio */}
                              {media.audios.length > 0 && (
                                <div className="mt-1.5 space-y-1.5">
                                  {media.audios.map((aud, audIdx) => (
                                    <CustomChatAudioPlayer
                                      key={`${cp.id}_aud_${audIdx}`}
                                      src={aud.url}
                                      tamanho={aud.tamanho}
                                      nome={aud.nome}
                                    />
                                  ))}
                                </div>
                              )}

                              {/* Documentos (PDF, DOCX, XLSX, EXE etc.): SEM preview, apenas anexo para download */}
                              {media.documents.length > 0 && (
                                <div className="mt-2 space-y-1.5">
                                  {media.documents.map((doc, docIdx) => {
                                    const ext = getDisplayExtension(doc);
                                    return (
                                      <a
                                        key={`${cp.id}_doc_${docIdx}`}
                                        href={doc.url}
                                        download={doc.nome || ""}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center justify-between gap-2.5 rounded-lg border border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-50/90 dark:bg-black/25 px-2.5 py-2 text-xs transition hover:border-emerald-500/50 hover:bg-emerald-500/10"
                                        title={`Baixar ${doc.nome || "arquivo"}`}
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span className="inline-flex h-7 min-w-10 px-1.5 items-center justify-center rounded-md bg-zinc-200/80 dark:bg-zinc-800 border border-zinc-300/80 dark:border-zinc-700 text-[10px] font-bold text-zinc-700 dark:text-zinc-200 shrink-0">
                                            {ext}
                                          </span>
                                          <div className="min-w-0">
                                            <p
                                              className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate max-w-[200px] sm:max-w-[240px]"
                                              title={doc.nome || "Arquivo anexado"}
                                            >
                                              {doc.nome || "Arquivo anexado"}
                                            </p>
                                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                              {formatFileSize(doc.tamanho)}
                                            </span>
                                          </div>
                                        </div>
                                        <Download className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                      </a>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Rodapé com ação rápida de responder (no hover) + horário */}
                              <div className="mt-1 flex items-center justify-end gap-2">
                                {!ticket.isCancelado && (
                                  <button
                                    type="button"
                                    onClick={() => setReplyingTo(cp)}
                                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 text-[10px] font-medium text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition cursor-pointer"
                                    title="Responder esta mensagem"
                                  >
                                    <Reply className="h-3 w-3" />
                                    Responder
                                  </button>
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

                {/* COMPOSITOR DE MENSAGEM (fixo na base da caixa de chat) */}
                {ticket.isCancelado ? (
                  <div className="shrink-0 px-4 py-3.5 border-t border-zinc-200/70 dark:border-zinc-800/80 bg-zinc-100/70 dark:bg-zinc-900/80 flex items-center justify-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <Lock className="h-3.5 w-3.5 text-red-500 shrink-0" />
                    <span>
                      Solicitação cancelada. O histórico da conversa permanece
                      disponível apenas para consulta.
                    </span>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSendCheckpoint}
                    className="shrink-0 p-3 border-t border-zinc-200/70 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/75 space-y-2"
                  >
                    {/* Banner de resposta ativa */}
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
                          className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    )}

                    {/* Pré-visualização no compositor: preview apenas para imagens e vídeos; áudios e documentos em chip compacto */}
                    {(selectedFilePreviews.length > 0 || audioSelecionado) && (
                      <div className="flex items-center gap-2 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-2">
                        {selectedFilePreviews.map((item, idx) =>
                          item.isImage && item.previewUrl ? (
                            <div
                              key={`${item.name}_${idx}`}
                              className="group/preview relative flex h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-900"
                              title={item.name}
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
                                className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600 transition cursor-pointer"
                                title="Remover imagem"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          ) : item.isVideo && item.previewUrl ? (
                            <div
                              key={`${item.name}_${idx}`}
                              className="group/preview relative flex h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700 bg-black"
                              title={item.name}
                            >
                              <video
                                src={item.previewUrl}
                                muted
                                preload="metadata"
                                playsInline
                                className="h-14 w-20 object-cover opacity-85"
                              />
                              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white">
                                  <Play className="h-3 w-3 fill-current translate-x-0.5" />
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveSelectedFile(idx)}
                                className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600 transition cursor-pointer"
                                title="Remover vídeo"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          ) : item.isAudio ? (
                            <div
                              key={`${item.name}_${idx}`}
                              className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 shrink-0"
                            >
                              <Volume2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                              <div className="max-w-[160px]">
                                <p className="truncate font-semibold">
                                  {item.name}
                                </p>
                                <span className="text-[10px] opacity-80">
                                  {formatFileSize(item.size)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveSelectedFile(idx)}
                                className="text-emerald-700 dark:text-emerald-300 hover:text-red-500 cursor-pointer"
                                title="Remover áudio"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div
                              key={`${item.name}_${idx}`}
                              className="flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs shrink-0"
                            >
                              <span className="inline-flex h-6 px-1.5 items-center justify-center rounded bg-zinc-200/80 dark:bg-zinc-800 text-[9px] font-bold text-zinc-700 dark:text-zinc-300 shrink-0">
                                {getDisplayExtension(item)}
                              </span>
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
                                className="text-zinc-400 hover:text-red-500 cursor-pointer"
                                title="Remover arquivo"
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
                              {audioSelecionado.name &&
                              !audioSelecionado.name.startsWith("gravacao_voz_")
                                ? `${audioSelecionado.name} (${formatFileSize(
                                    audioSelecionado.size
                                  )})`
                                : `Áudio pronto (${formatFileSize(
                                    audioSelecionado.size
                                  )})`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setAudioSelecionado(null)}
                              className="text-emerald-700 dark:text-emerald-300 hover:text-red-500 cursor-pointer"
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
                          disabled={sendingCheckpoint || isRecordingAudio}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition cursor-pointer"
                          title="Anexar arquivos, documentos, imagens ou áudio"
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
                                className="rounded-lg px-2 py-0.5 text-[11px] font-medium text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={handleStopAudioRecording}
                                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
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

                        <button
                          type="button"
                          onClick={
                            isRecordingAudio
                              ? handleStopAudioRecording
                              : handleStartAudioRecording
                          }
                          disabled={sendingCheckpoint}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
                            isRecordingAudio
                              ? "bg-red-600 text-white animate-pulse"
                              : "text-zinc-500 hover:bg-zinc-200/70 hover:text-emerald-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-emerald-400"
                          }`}
                          title={
                            isRecordingAudio
                              ? "Concluir gravação de áudio"
                              : "Gravar áudio no microfone"
                          }
                        >
                          <Mic className="h-4 w-4" />
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={sendingCheckpoint || isRecordingAudio}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-md transition disabled:opacity-50 cursor-pointer"
                        title="Enviar mensagem"
                      >
                        {sendingCheckpoint ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4 translate-x-0.5" />
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL DE CONFIRMAÇÃO DE CANCELAMENTO */}
      <AnimatePresence>
        {cancelModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !cancellingTicket && setCancelModalOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                    Cancelar solicitação?
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Ao confirmar, a solicitação{" "}
                    <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                      {ticket.protocolo}
                    </strong>{" "}
                    será encerrada com status <strong>Cancelado</strong> e esta
                    ação não poderá ser desfeita.
                  </p>
                </div>
              </div>

              <form onSubmit={handleConfirmCancelTicket} className="space-y-4">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="motivo-cancelamento-cliente"
                    className="text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                  >
                    Motivo do cancelamento (opcional)
                  </Label>
                  <textarea
                    id="motivo-cancelamento-cliente"
                    rows={3}
                    maxLength={1000}
                    value={motivoCancelamento}
                    onChange={(e) => setMotivoCancelamento(e.target.value)}
                    placeholder="Informe brevemente o motivo caso queira registrar para a equipe de atendimento..."
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={cancellingTicket}
                    onClick={() => setCancelModalOpen(false)}
                  >
                    Voltar
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    size="sm"
                    disabled={cancellingTicket}
                  >
                    {cancellingTicket ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                        Cancelando...
                      </>
                    ) : (
                      <>
                        <Ban className="h-3.5 w-3.5 mr-1.5" />
                        Confirmar Cancelamento
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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

            {!ticket.isCancelado && (
              <button
                type="button"
                onClick={() => {
                  setReplyingTo(contextMenu.checkpoint);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300 transition cursor-pointer"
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
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 text-zinc-500" />
                <span>Copiar texto</span>
              </button>
            )}

            {(() => {
              const ctxImages = partitionCheckpointMedia(
                contextMenu.checkpoint
              ).images;
              if (ctxImages.length === 0) return null;
              return (
                <button
                  type="button"
                  onClick={() => {
                    const cp = contextMenu.checkpoint;
                    const currentIdx = Math.min(
                      activeImageByCheckpoint[cp.id] ?? 0,
                      ctxImages.length - 1
                    );
                    handleCopyImage(
                      ctxImages[currentIdx].url,
                      `${cp.id}_img_${currentIdx}`
                    );
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition cursor-pointer"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-zinc-500" />
                  <span>Copiar imagem</span>
                </button>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL DE VISUALIZAÇÃO AMPLIADA DE IMAGEM (COM GALERIA) */}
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
                  (((prev.index + delta) % prev.images.length) +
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
                        <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[11px] font-bold text-emerald-300 shrink-0">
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
                        className="h-7 text-xs border-zinc-700 text-zinc-200 bg-zinc-900 hover:bg-zinc-800"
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
                        className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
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
                          className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white border border-zinc-700 hover:bg-emerald-500 hover:text-zinc-950 transition cursor-pointer"
                          title="Imagem anterior"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateZoom(1)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white border border-zinc-700 hover:bg-emerald-500 hover:text-zinc-950 transition cursor-pointer"
                          title="Próxima imagem"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
                      </>
                    )}
                  </div>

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
                          className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg border transition cursor-pointer ${
                            idx === currentZoomIdx
                              ? "border-emerald-500 ring-2 ring-emerald-500/40"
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
    </div>
  );
}
