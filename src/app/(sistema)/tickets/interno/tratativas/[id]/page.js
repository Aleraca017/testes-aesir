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
  Pencil,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useApiAuth } from "@/components/providers/api-auth-provider";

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

      {/* Barras de onda interativas + Tempo */}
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

      {/* Seletor de velocidade (1x / 1.5x / 2x) */}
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

const STEPPER_FLOW_STEPS = [
  {
    id: "pendente",
    label: "Pendente",
    order: 0,
    icon: Clock,
  },
  {
    id: "análise",
    label: "Análise",
    order: 1,
    icon: Search,
  },
  {
    id: "campo",
    label: "Campo",
    order: 2,
    icon: MapPin,
  },
];

const STEPPER_OUTCOMES = [
  {
    id: "concluído",
    label: "Concluído",
    shortLabel: "Concluído",
    icon: CheckCircle2,
  },
  {
    id: "cancelado interno",
    label: "Cancelado Interno",
    shortLabel: "Cancel. Interno",
    icon: Ban,
  },
  {
    id: "cancelado cliente",
    label: "Cancelado Cliente",
    shortLabel: "Cancel. Cliente",
    icon: UserX,
  },
];

function normalizeTicketStatus(rawStatus) {
  const norm = String(rawStatus || "pendente")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (!norm || norm === "pendente" || norm === "aberto") {
    return "pendente";
  }
  if (
    norm.includes("analise") ||
    norm.includes("tratativa") ||
    norm.includes("andamento")
  ) {
    return "análise";
  }
  if (norm.includes("campo")) {
    return "campo";
  }
  if (
    norm === "concluido" ||
    norm === "concluida" ||
    norm === "finalizado"
  ) {
    return "concluído";
  }
  if (norm.includes("cancelad") && norm.includes("cliente")) {
    return "cancelado cliente";
  }
  if (norm.includes("cancelad") && norm.includes("interno")) {
    return "cancelado interno";
  }
  if (norm.includes("cancelad")) {
    return "cancelado interno";
  }
  return "pendente";
}

const MESSAGE_EDIT_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 horas

function isWithinMessageEditWindow(criadoEmIso) {
  if (!criadoEmIso) return false;
  const createdMs = new Date(criadoEmIso).getTime();
  if (Number.isNaN(createdMs)) return false;
  return Date.now() - createdMs <= MESSAGE_EDIT_WINDOW_MS;
}

const STATUS_STAGE_META = {
  pendente: {
    id: "pendente",
    label: "Pendente",
    description: "Aguardando assunção do analista",
    icon: Clock,
    colorClass: "text-amber-600 dark:text-amber-400",
  },
  análise: {
    id: "análise",
    label: "Análise",
    description: "Em tratativa e análise interna",
    icon: Search,
    colorClass: "text-blue-600 dark:text-blue-400",
  },
  campo: {
    id: "campo",
    label: "Campo",
    description: "Encaminhado para atuação em campo",
    icon: MapPin,
    colorClass: "text-indigo-600 dark:text-indigo-400",
  },
  concluído: {
    id: "concluído",
    label: "Concluído",
    description: "Solicitação finalizada com sucesso",
    icon: CheckCircle2,
    colorClass: "text-emerald-600 dark:text-emerald-400",
  },
  "cancelado interno": {
    id: "cancelado interno",
    label: "Cancelado Interno",
    description: "Cancelamento realizado pela equipe interna",
    icon: Ban,
    colorClass: "text-red-600 dark:text-red-400",
  },
  "cancelado cliente": {
    id: "cancelado cliente",
    label: "Cancelado Cliente",
    description: "Cancelamento solicitado pelo cliente",
    icon: UserX,
    colorClass: "text-red-600 dark:text-red-400",
  },
};

function getAllowedStageTransitions(savedStatusNorm, canControlStatus) {
  const forwardMap = {
    pendente: [],
    análise: ["campo", "concluído", "cancelado interno", "cancelado cliente"],
    campo: ["concluído", "cancelado interno", "cancelado cliente"],
    concluído: [],
    "cancelado interno": [],
    "cancelado cliente": [],
  };

  const forwardIds = forwardMap[savedStatusNorm] || [];
  const forwardOptions = forwardIds
    .map((id) => STATUS_STAGE_META[id])
    .filter(Boolean);

  if (!canControlStatus) {
    return { forwardOptions, rollbackOptions: [] };
  }

  const allIds = [
    "pendente",
    "análise",
    "campo",
    "concluído",
    "cancelado interno",
    "cancelado cliente",
  ];
  const rollbackOptions = allIds
    .filter((id) => id !== savedStatusNorm && !forwardIds.includes(id))
    .map((id) => STATUS_STAGE_META[id])
    .filter(Boolean);

  return { forwardOptions, rollbackOptions };
}

function getStatusBadgeInfo(ticket) {
  const rawStatus = (ticket?.statusTicket || "pendente").trim();
  const normalized = normalizeTicketStatus(rawStatus);
  const rawConclusao = (ticket?.statusConclusao || "").trim();

  if (normalized === "concluído") {
    const label = rawConclusao ? `Concluído - ${rawConclusao}` : "Concluído";
    return {
      label,
      className:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }

  if (normalized === "cancelado interno" || normalized === "cancelado cliente") {
    return {
      label: rawStatus,
      className:
        "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
    };
  }

  if (normalized === "campo") {
    return {
      label: "Campo",
      className:
        "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    };
  }

  if (normalized === "análise") {
    return {
      label: "Análise",
      className:
        "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    };
  }

  return {
    label: rawStatus || "Pendente",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  };
}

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

  // Bloco de notas interno e Painel de Marcos (retráteis na coluna esquerda; no mobile sobrepõem em modal)
  const [marcosOpen, setMarcosOpen] = useState(false);
  const [notepadOpen, setNotepadOpen] = useState(false);
  const [notepadText, setNotepadText] = useState("");
  const [savingNotepad, setSavingNotepad] = useState(false);
  const [notepadSavedAt, setNotepadSavedAt] = useState(null);

  // Menu de contexto do botão direito nas mensagens (Copiar texto, Copiar imagem, Responder, Criar/Editar Marco)
  const [contextMenu, setContextMenu] = useState(null); // { x, y, checkpoint }

  // Atualização de status / assumir ticket
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState("pendente");
  const [selectedConclusao, setSelectedConclusao] = useState("");
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const statusDropdownRef = useRef(null);

  // Edição e exclusão de mensagens do chat
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editMessageText, setEditMessageText] = useState("");
  const [savingMessageEditId, setSavingMessageEditId] = useState(null);
  const [deletingMessageId, setDeletingMessageId] = useState(null);
  const [confirmDeleteCheckpoint, setConfirmDeleteCheckpoint] = useState(null);

  // Estados do Chat (SSE Checkpoints)
  const [checkpoints, setCheckpoints] = useState([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [sseError, setSseError] = useState("");
  const [highlightedCheckpointId, setHighlightedCheckpointId] = useState(null);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const [newMessagesCount, setNewMessagesCount] = useState(0);
  const isNearBottomRef = useRef(true);
  const prevCheckpointsCountRef = useRef(0);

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

  // Fecha o menu de contexto do botão direito ao clicar fora, rolar ou apertar Esc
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

  // Fecha o dropdown de etapa ao clicar fora ou apertar Esc
  useEffect(() => {
    if (!statusDropdownOpen) return;
    const handleMouseDown = (e) => {
      if (
        statusDropdownRef.current &&
        !statusDropdownRef.current.contains(e.target)
      ) {
        setStatusDropdownOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setStatusDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [statusDropdownOpen]);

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
        setUsuarioAtual(data.usuario || null);
        setNotepadText(data.ticket?.blocoNotasInterno || "");
        setSelectedStatus(normalizeTicketStatus(data.ticket?.statusTicket));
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

  // 2. Conexão SSE em tempo real para o Chat de Checkpoints (enviando Bearer token via apiFetch)
  useEffect(() => {
    if (!ticketId) return;

    const abortController = new AbortController();
    let reconnectTimeout = null;
    let isUnmounted = false;

    async function connectChatSse() {
      try {
        setSseError("");
        const response = await apiFetch(
          `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}/chat`,
          {
            method: "GET",
            headers: {
              Accept: "text/event-stream",
            },
            signal: abortController.signal,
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
  }, [ticketId, apiFetch]);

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
  // caso o usuário esteja lendo mensagens antigas acima, avisa com o contador de novas mensagens.
  useEffect(() => {
    if (checkpoints.length === 0) {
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
        Boolean(usuarioAtual?.uid) && lastCp?.autorUid === usuarioAtual.uid;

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
  }, [checkpoints, usuarioAtual?.uid]);

  // Limpa gravação de áudio caso o componente desmonte
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Lista todos os checkpoints que possuem Marco definido
  const marcosDoChat = useMemo(() => {
    return checkpoints.filter(
      (cp) =>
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

  // Assumir tratativa ou atualizar status via Stepper
  const handleUpdateTicketStatus = async ({
    assumir = false,
    statusOverride = null,
  } = {}) => {
    if (!ticketId || updatingStatus) return;

    const targetStatusRaw =
      statusOverride ||
      (assumir && normalizeTicketStatus(selectedStatus) === "pendente"
        ? "análise"
        : selectedStatus);

    const normalizedNext = normalizeTicketStatus(targetStatusRaw);
    const isConcluido = normalizedNext === "concluído";
    const hasTipos =
      Array.isArray(ticket?.tiposConclusaoModelo) &&
      ticket.tiposConclusaoModelo.length > 0;

    if (
      !assumir &&
      isConcluido &&
      hasTipos &&
      !(selectedConclusao || "").trim()
    ) {
      showToast("Selecione o tipo de conclusão antes de confirmar.");
      return;
    }

    setUpdatingStatus(true);
    try {
      const payload = {
        statusTicket: normalizedNext,
        statusConclusao: isConcluido && hasTipos ? selectedConclusao : null,
        assumirTratativa: assumir,
      };

      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (res.ok) {
        const finalStatus = data.statusTicket || normalizedNext;
        setTicket((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            statusTicket: finalStatus,
            statusConclusao:
              data.statusConclusao !== undefined
                ? data.statusConclusao
                : isConcluido
                ? selectedConclusao || null
                : null,
            tratadoPorUid: data.tratadoPorUid || prev.tratadoPorUid,
            tratadoPorNome: data.tratadoPorNome || prev.tratadoPorNome,
            ultimaAtualizacao:
              data.ultimaAtualizacao || prev.ultimaAtualizacao,
          };
        });
        setSelectedStatus(normalizeTicketStatus(finalStatus));
        if (!isConcluido) {
          setSelectedConclusao("");
        }
        showToast(
          assumir
            ? "Você assumiu a tratativa deste ticket!"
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
          return exists
            ? sortCheckpointsChronologically(prev)
            : sortCheckpointsChronologically([...prev, data.checkpoint]);
        });
      }

      // Sincroniza estado local caso o backend tenha promovido de Pendente para Análise no primeiro checkpoint
      if (ticket && normalizeTicketStatus(ticket.statusTicket) === "pendente") {
        setTicket((prev) =>
          prev
            ? {
                ...prev,
                statusTicket: "análise",
                tratadoPorUid: prev.tratadoPorUid || usuarioAtual?.uid || null,
                tratadoPorNome:
                  prev.tratadoPorNome || usuarioAtual?.nome || null,
              }
            : prev
        );
        if (normalizeTicketStatus(selectedStatus) === "pendente") {
          setSelectedStatus("análise");
        }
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

  // Abrir edição de texto de um checkpoint
  const handleStartEditMessage = (cp) => {
    setEditingMessageId(cp.id);
    setEditMessageText(cp.texto || "");
  };

  // Salvar edição de texto de um checkpoint
  const handleSaveMessageEdit = async (cp) => {
    if (!ticketId || !cp?.id || savingMessageEditId) return;
    const trimmed = editMessageText.trim();
    const hasMedia =
      (Array.isArray(cp.imagens) && cp.imagens.length > 0) ||
      (Array.isArray(cp.arquivos) && cp.arquivos.length > 0) ||
      Boolean(cp.audio);

    if (!trimmed && !hasMedia) {
      showToast("O texto da mensagem não pode ficar vazio.");
      return;
    }

    setSavingMessageEditId(cp.id);
    try {
      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}/chat`,
        {
          method: "PATCH",
          body: JSON.stringify({
            checkpointId: cp.id,
            texto: trimmed,
          }),
        }
      );
      const data = await res.json();
      if (res.ok) {
        setCheckpoints((prev) =>
          prev.map((item) =>
            item.id === cp.id
              ? {
                  ...item,
                  texto: data.texto ?? trimmed,
                  editado: true,
                  editadoEm: data.editadoEm || new Date().toISOString(),
                  editadoPorUid: data.editadoPorUid || usuarioAtual?.uid || null,
                  editadoPorNome:
                    data.editadoPorNome || usuarioAtual?.nome || "Analista",
                }
              : item
          )
        );
        setEditingMessageId(null);
        setEditMessageText("");
        showToast("Mensagem editada com sucesso!");
      } else {
        showToast(data?.error || "Não foi possível editar a mensagem.");
      }
    } catch {
      showToast("Falha de conexão ao editar mensagem.");
    } finally {
      setSavingMessageEditId(null);
    }
  };

  // Excluir mensagem do chat (exige permissão editar_mensagem_full)
  const handleConfirmDeleteMessage = async () => {
    const cp = confirmDeleteCheckpoint;
    if (!ticketId || !cp?.id || deletingMessageId) return;

    setDeletingMessageId(cp.id);
    try {
      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(
          ticketId
        )}/chat?checkpointId=${encodeURIComponent(cp.id)}`,
        {
          method: "DELETE",
        }
      );
      const data = await res.json();
      if (res.ok) {
        setCheckpoints((prev) =>
          prev.map((item) =>
            item.id === cp.id
              ? {
                  ...item,
                  texto: "",
                  imagens: [],
                  arquivos: [],
                  audio: null,
                  replyTo: null,
                  marco: null,
                  excluido: true,
                  excluidoEm: data.excluidoEm || new Date().toISOString(),
                  excluidoPorUid:
                    data.excluidoPorUid || usuarioAtual?.uid || null,
                  excluidoPorNome:
                    data.excluidoPorNome || usuarioAtual?.nome || "Analista",
                }
              : item
          )
        );
        if (editingMessageId === cp.id) {
          setEditingMessageId(null);
          setEditMessageText("");
        }
        setConfirmDeleteCheckpoint(null);
        showToast("Mensagem marcada como excluída.");
      } else {
        showToast(data?.error || "Não foi possível excluir a mensagem.");
      }
    } catch {
      showToast("Falha de conexão ao excluir mensagem.");
    } finally {
      setDeletingMessageId(null);
    }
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

  const canControlStatus = Boolean(
    usuarioAtual?.permissoes?.controlar_status_solicitacoes
  );
  const canEditMessageFull = Boolean(
    usuarioAtual?.permissoes?.editar_mensagem_full
  );

  const statusInfo = getStatusBadgeInfo(ticket);
  const savedNormalizedStatus = normalizeTicketStatus(ticket.statusTicket);
  const currentSelectedNorm = normalizeTicketStatus(selectedStatus);
  const isConcluidoSelect = currentSelectedNorm === "concluído";
  const hasTiposConclusao =
    Array.isArray(ticket.tiposConclusaoModelo) &&
    ticket.tiposConclusaoModelo.length > 0;
  const isMissingRequiredConclusao =
    isConcluidoSelect && hasTiposConclusao && !(selectedConclusao || "").trim();
  const activeFlowIndex = STEPPER_FLOW_STEPS.findIndex(
    (s) => s.id === currentSelectedNorm
  );
  const isSavedFinalOutcome = STEPPER_OUTCOMES.some(
    (o) => o.id === savedNormalizedStatus
  );
  const isStepperLockedForAssume =
    !ticket.tratadoPorUid || savedNormalizedStatus === "pendente";
  const savedConclusao = ticket.statusConclusao || "";
  const hasPendingStatusChange =
    currentSelectedNorm !== savedNormalizedStatus ||
    (isConcluidoSelect &&
      hasTiposConclusao &&
      (selectedConclusao || "") !== savedConclusao);
  const { forwardOptions, rollbackOptions } = getAllowedStageTransitions(
    savedNormalizedStatus,
    canControlStatus
  );
  const canOpenStageDropdown =
    (!isStepperLockedForAssume || canControlStatus) &&
    (forwardOptions.length > 0 || rollbackOptions.length > 0);
  const selectedStageMeta = STATUS_STAGE_META[currentSelectedNorm];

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

                <div className="flex items-center gap-1.5">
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
                    title="Exibir ou ocultar linha do tempo de Marcos"
                  >
                    <Bookmark className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                    Marcos ({marcosDoChat.length})
                  </Button>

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
                    title="Exibir ou ocultar bloco de notas interno"
                  >
                    <StickyNote className="h-3.5 w-3.5 mr-1 text-amber-500" />
                    Notas
                    {notepadText.trim().length > 0 && (
                      <span className="ml-1.5 h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                    )}
                  </Button>
                </div>
              </div>

              {/* Card Principal: Identificação, Resumo (Categoria/Abertura/Status/Criador) e Stepper de Status */}
              <div className="shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 p-3.5 sm:p-4 space-y-3 shadow-xs">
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
                    <p
                      className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate"
                      title={ticket.categoria || ticket.solicitacaoNome}
                    >
                      {ticket.categoria || ticket.solicitacaoNome}
                    </p>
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
                    <span
                      className={`inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${statusInfo.className}`}
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                      <span className="truncate">{statusInfo.label}</span>
                    </span>
                  </div>

                  <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                      <User className="w-3 h-3 text-amber-500 shrink-0" />{" "}
                      Criador
                    </span>
                    <p
                      className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate"
                      title={
                        ticket.criadoPorNome ||
                        ticket.criadoPorEmail ||
                        "Usuário Cliente"
                      }
                    >
                      {ticket.criadoPorNome ||
                        ticket.criadoPorEmail ||
                        "Usuário Cliente"}
                    </p>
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
                        <button
                          type="button"
                          onClick={() => setMarcosOpen(false)}
                          className="p-1 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
                          title="Fechar marcos"
                        >
                          <X className="w-4 h-4" />
                        </button>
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

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setNotepadOpen(false)}
                          className="h-7 w-7 p-0 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                          title="Fechar bloco de notas"
                        >
                          <X className="h-4 w-4" />
                        </Button>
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
              <div className="shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 flex flex-col overflow-hidden shadow-xs">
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
                                {item.pergunta || `Campo ${idx + 1}`}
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
                                <button
                                  key={anexo.id || index}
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

            {/* ════════════════════════════════════════════════════════════
                COLUNA DIREITA: HISTÓRICO DA CONVERSA (CHAT FIXO COM SCROLL INTERNO)
            ════════════════════════════════════════════════════════════ */}
            <div className="flex-1 min-w-0 w-full lg:h-full flex flex-col min-h-0">
              <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 overflow-hidden shadow-xs">
                {/* Header do Chat: Título + SSE + Analista tratando + Assumir + Stepper de Status */}
                <div className="relative z-20 shrink-0 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/70 space-y-2.5">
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
                          ? "Tempo Real (SSE Ativo)"
                          : sseError || "Conectando SSE..."}
                      </span>
                    </div>

                    {/* Analista que está tratando + botão Assumir Tratativa */}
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
                          Analista:
                        </span>
                        <span className="font-semibold truncate max-w-[180px]">
                          {ticket.tratadoPorNome || "Aguardando assunção"}
                        </span>
                      </span>

                      {(!isSavedFinalOutcome || canControlStatus) &&
                        (!ticket.tratadoPorUid ||
                          ticket.tratadoPorUid !== usuarioAtual?.uid) && (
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
                            ) : (
                              <UserCheck className="h-3.5 w-3.5 mr-1" />
                            )}
                            Assumir Tratativa
                          </Button>
                        )}
                    </div>
                  </div>

                  {/* Controle de Etapa da Tratativa: indicador visual + botão único com dropdown de próxima etapa */}
                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Etapa da tratativa
                      </span>
                      {isStepperLockedForAssume && !canControlStatus ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          <Lock className="h-3 w-3" />
                          Assuma a tratativa para ir para Análise
                        </span>
                      ) : isSavedFinalOutcome && !canControlStatus ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                          <Lock className="h-3 w-3" />
                          Etapa finalizada
                        </span>
                      ) : hasPendingStatusChange ? (
                        <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          Alteração pendente de confirmação
                        </span>
                      ) : canControlStatus ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="h-3 w-3" />
                          Controle de status habilitado
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                          Use o botão ao lado para avançar a etapa
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      {/* Trilha visual somente leitura: Pendente > Análise > Campo (> Desfecho) */}
                      <div className="flex-1 flex items-center gap-1 min-w-0 overflow-x-auto pb-0.5 sm:pb-0">
                        {STEPPER_FLOW_STEPS.map((step, idx) => {
                          const StepIcon = step.icon;
                          const isActive = currentSelectedNorm === step.id;
                          const isCompletedByProgress =
                            (activeFlowIndex > idx && activeFlowIndex !== -1) ||
                            (currentSelectedNorm === "concluído" && idx <= 2);

                          let pillClass =
                            "border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 text-zinc-500 dark:text-zinc-500";

                          if (isActive && step.id === "pendente") {
                            pillClass =
                              "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30 font-semibold";
                          } else if (isActive && step.id === "análise") {
                            pillClass =
                              "border-blue-500/60 bg-blue-500/15 text-blue-800 dark:text-blue-300 ring-1 ring-blue-500/30 font-semibold";
                          } else if (isActive && step.id === "campo") {
                            pillClass =
                              "border-indigo-500/60 bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 ring-1 ring-indigo-500/30 font-semibold";
                          } else if (isCompletedByProgress) {
                            pillClass =
                              "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
                          }

                          return (
                            <React.Fragment key={step.id}>
                              <div
                                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs shrink-0 ${pillClass}`}
                              >
                                {isCompletedByProgress ? (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                ) : (
                                  <StepIcon className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span>{step.label}</span>
                              </div>

                              {idx < STEPPER_FLOW_STEPS.length - 1 && (
                                <ChevronRight
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    isCompletedByProgress
                                      ? "text-emerald-500"
                                      : "text-zinc-300 dark:text-zinc-700"
                                  }`}
                                />
                              )}
                            </React.Fragment>
                          );
                        })}

                        {STEPPER_OUTCOMES.some(
                          (o) => o.id === currentSelectedNorm
                        ) &&
                          (() => {
                            const outcomeMeta =
                              STATUS_STAGE_META[currentSelectedNorm];
                            const OutcomeIcon =
                              outcomeMeta?.icon || CheckCircle2;
                            const isConcluido =
                              currentSelectedNorm === "concluído";
                            return (
                              <>
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                                <div
                                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shrink-0 ${
                                    isConcluido
                                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500/30"
                                      : "border-red-500/60 bg-red-500/15 text-red-700 dark:text-red-300 ring-1 ring-red-500/30"
                                  }`}
                                >
                                  <OutcomeIcon className="h-3.5 w-3.5 shrink-0" />
                                  <span>
                                    {outcomeMeta?.label || currentSelectedNorm}
                                  </span>
                                </div>
                              </>
                            );
                          })()}
                      </div>

                      {/* Botão único de controle com dropdown de próxima etapa */}
                      <div ref={statusDropdownRef} className="relative shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={updatingStatus || !canOpenStageDropdown}
                          onClick={() =>
                            setStatusDropdownOpen((prev) => !prev)
                          }
                          className={`h-8 px-3 text-xs font-semibold gap-1.5 ${
                            hasPendingStatusChange
                              ? "border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                              : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                          }`}
                        >
                          {hasPendingStatusChange && selectedStageMeta ? (
                            <>
                              <span>Etapa: {selectedStageMeta.label}</span>
                            </>
                          ) : (
                            <span>
                              {canControlStatus
                                ? "Alterar etapa"
                                : "Próxima etapa"}
                            </span>
                          )}
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${
                              statusDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </Button>

                        <AnimatePresence>
                          {statusDropdownOpen && canOpenStageDropdown && (
                            <motion.div
                              initial={{ opacity: 0, y: -6, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: -6, scale: 0.98 }}
                              transition={{ duration: 0.12 }}
                              className="absolute right-0 mt-1.5 z-40 w-64 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1.5 shadow-xl"
                            >
                              {forwardOptions.length > 0 && (
                                <div className="space-y-0.5">
                                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                    Próximas etapas
                                  </div>
                                  {forwardOptions.map((opt) => {
                                    const OptIcon = opt.icon;
                                    const isSelected =
                                      currentSelectedNorm === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                          setSelectedStatus(opt.id);
                                          if (opt.id !== "concluído") {
                                            setSelectedConclusao("");
                                          }
                                          setStatusDropdownOpen(false);
                                        }}
                                        className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                                          isSelected
                                            ? "bg-zinc-100 dark:bg-zinc-900"
                                            : "hover:bg-zinc-100/80 dark:hover:bg-zinc-900/80"
                                        }`}
                                      >
                                        <OptIcon
                                          className={`h-4 w-4 mt-0.5 shrink-0 ${opt.colorClass}`}
                                        />
                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                                              {opt.label}
                                            </span>
                                            {isSelected && (
                                              <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                            )}
                                          </div>
                                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
                                            {opt.description}
                                          </p>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {rollbackOptions.length > 0 && (
                                <div
                                  className={`space-y-0.5 ${
                                    forwardOptions.length > 0
                                      ? "mt-1.5 pt-1.5 border-t border-zinc-200 dark:border-zinc-800"
                                      : ""
                                  }`}
                                >
                                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                    <RotateCcw className="h-3 w-3" />
                                    Controle de status
                                  </div>
                                  {rollbackOptions.map((opt) => {
                                    const OptIcon = opt.icon;
                                    const isSelected =
                                      currentSelectedNorm === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                          setSelectedStatus(opt.id);
                                          if (opt.id !== "concluído") {
                                            setSelectedConclusao("");
                                          }
                                          setStatusDropdownOpen(false);
                                        }}
                                        className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                                          isSelected
                                            ? "bg-zinc-100 dark:bg-zinc-900"
                                            : "hover:bg-zinc-100/80 dark:hover:bg-zinc-900/80"
                                        }`}
                                      >
                                        <OptIcon
                                          className={`h-4 w-4 mt-0.5 shrink-0 ${opt.colorClass}`}
                                        />
                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                                              {opt.label}
                                            </span>
                                            {isSelected && (
                                              <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                            )}
                                          </div>
                                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
                                            {opt.description}
                                          </p>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    {/* Linha condicional: Tipo de conclusão (obrigatório quando houver opções configuradas) + Botões de confirmação */}
                    {((isConcluidoSelect && hasTiposConclusao) ||
                      hasPendingStatusChange) && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                        {isConcluidoSelect && hasTiposConclusao ? (
                          <div className="w-full sm:max-w-xs space-y-1">
                            <SearchableSelect
                              value={selectedConclusao}
                              onValueChange={(val) =>
                                setSelectedConclusao(val || "")
                              }
                              options={ticket.tiposConclusaoModelo.map(
                                (tipo) => ({
                                  value: tipo,
                                  label: tipo,
                                })
                              )}
                              placeholder="Selecione o tipo de conclusão *"
                              searchPlaceholder="Buscar tipo de conclusão..."
                              emptyMessage="Nenhum tipo encontrado."
                              disabled={
                                updatingStatus ||
                                (isSavedFinalOutcome && !canControlStatus)
                              }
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
                                setSelectedStatus(savedNormalizedStatus);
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
                <div className="relative flex-1 min-h-0 flex flex-col">
                  <div
                    ref={chatScrollContainerRef}
                    onScroll={handleChatScroll}
                    className="bg-zinc-100/70 dark:bg-zinc-950/60 p-3 sm:p-4 space-y-2.5 h-[380px] sm:h-[440px] lg:h-auto lg:flex-1 lg:min-h-0 overflow-y-auto overscroll-contain"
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
                      const prevCp =
                        cpIdx > 0 ? checkpoints[cpIdx - 1] : null;
                      const showDaySep =
                        !prevCp ||
                        getDayKey(prevCp.criadoEm) !== getDayKey(cp.criadoEm);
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
                        Boolean(usuarioAtual?.uid) &&
                        cp.autorUid === usuarioAtual.uid;
                      const isHighlighted = highlightedCheckpointId === cp.id;
                      const marcoCfg = cp.marco
                        ? getMarcoColorConfig(cp.marco.cor)
                        : null;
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
                            dotClass: "bg-emerald-500",
                          }
                        : userColorMap.get(authorKey) || USER_CHAT_PALETTE[0];

                      // Bolha verde esmeralda não tão forte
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
                              title="Clique com o botão direito para opções da mensagem"
                              className={`group relative w-fit min-w-[180px] max-w-[90%] md:max-w-[75%] rounded-2xl border px-3.5 py-2.5 transition-all duration-200 shadow-xs select-text ${
                                isHighlighted
                                  ? "ring-2 ring-emerald-500 border-emerald-500 bg-emerald-500/20"
                                  : isMine
                                  ? `${bubbleColorClasses} rounded-tr-md`
                                  : `${bubbleColorClasses} rounded-tl-md`
                              }`}
                            >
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

                              {/* Mensagem Soft-Deleted ou Texto / Editor Inline */}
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
                              ) : editingMessageId === cp.id ? (
                                <div className="mt-1 space-y-2 min-w-[240px]">
                                  <textarea
                                    value={editMessageText}
                                    onChange={(e) =>
                                      setEditMessageText(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (
                                        e.key === "Enter" &&
                                        !e.shiftKey
                                      ) {
                                        e.preventDefault();
                                        handleSaveMessageEdit(cp);
                                      } else if (e.key === "Escape") {
                                        setEditingMessageId(null);
                                        setEditMessageText("");
                                      }
                                    }}
                                    rows={3}
                                    autoFocus
                                    placeholder="Digite o novo texto da mensagem..."
                                    className="w-full rounded-lg border border-emerald-500/40 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-y"
                                  />
                                  <div className="flex items-center justify-end gap-1.5">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      disabled={savingMessageEditId === cp.id}
                                      onClick={() => {
                                        setEditingMessageId(null);
                                        setEditMessageText("");
                                      }}
                                      className="h-7 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                                    >
                                      Cancelar
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={savingMessageEditId === cp.id}
                                      onClick={() => handleSaveMessageEdit(cp)}
                                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                                    >
                                      {savingMessageEditId === cp.id ? (
                                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                      ) : (
                                        <Check className="h-3 w-3 mr-1" />
                                      )}
                                      Salvar
                                    </Button>
                                  </div>
                                </div>
                              ) : (
                                cp.texto && (
                                  <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words [text-wrap:pretty] leading-relaxed">
                                    {cp.texto}
                                  </p>
                                )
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
                                              "Imagem do checkpoint"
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
                                              className="absolute left-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-md backdrop-blur-xs transition hover:bg-black/85"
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
                                              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-md backdrop-blur-xs transition hover:bg-black/85"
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
                                          {cp.imagens.map((thumb, tIdx) => {
                                            const isSelectedThumb =
                                              tIdx === activeIdx;
                                            return (
                                              <button
                                                key={`${cp.id}_thumb_${tIdx}`}
                                                type="button"
                                                onClick={() =>
                                                  goToCheckpointImg(tIdx)
                                                }
                                                className={`relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border transition ${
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
                                      <a
                                        key={`${cp.id}_arq_${arqIdx}`}
                                        href={arq.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center justify-between gap-2.5 rounded-lg border border-emerald-500/25 bg-black/5 dark:bg-black/25 px-2.5 py-1.5 text-xs transition hover:border-emerald-500/50 hover:bg-emerald-500/10"
                                        title="Abrir ou baixar anexo"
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

                              {/* Rodapé enxuto com indicador de edição e horário */}
                              <div className="mt-1 flex items-center justify-end gap-1.5">
                                {cp.editado && (
                                  <span
                                    title={
                                      cp.editadoEm
                                        ? `Editado por ${
                                            cp.editadoPorNome || "Analista"
                                          } em ${formatDateTimeBr(
                                            cp.editadoEm
                                          )}`
                                        : "Mensagem editada"
                                    }
                                    className="text-[10px] italic text-zinc-500 dark:text-zinc-400"
                                  >
                                    (editado)
                                  </span>
                                )}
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
                                        <button
                                          key={c.id}
                                          type="button"
                                          onClick={() => setEditMarcoCor(c.id)}
                                          className={`h-6 w-6 rounded-full border flex items-center justify-center transition ${
                                            editMarcoCor === c.id
                                              ? "ring-2 ring-zinc-900 dark:ring-white scale-110"
                                              : "opacity-60 hover:opacity-100"
                                          }`}
                                          title={c.label}
                                        >
                                          <span
                                            className={`h-3.5 w-3.5 rounded-full ${c.dotClass}`}
                                          />
                                        </button>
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

                {/* COMPOSITOR DE CHECKPOINT (fixo na base da caixa de chat) */}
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
                              className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600 transition"
                              title="Remover arquivo"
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
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={sendingCheckpoint || isRecordingAudio}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition"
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
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-md transition disabled:opacity-50"
                      title="Enviar checkpoint"
                    >
                      {sendingCheckpoint ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4 translate-x-0.5" />
                      )}
                    </button>
                  </div>
                </form>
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

            {(() => {
              const cp = contextMenu.checkpoint;
              if (cp.excluido) return null;
              const isMine =
                Boolean(usuarioAtual?.uid) && cp.autorUid === usuarioAtual.uid;
              const within2Hours = isWithinMessageEditWindow(cp.criadoEm);
              const canEditMsg = canEditMessageFull || (isMine && within2Hours);

              if (canEditMsg) {
                return (
                  <button
                    type="button"
                    onClick={() => {
                      handleStartEditMessage(cp);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
                  >
                    <Pencil className="h-3.5 w-3.5 text-blue-500" />
                    <span>Editar mensagem</span>
                  </button>
                );
              }

              if (isMine && !within2Hours) {
                return (
                  <div
                    title="O prazo de 2 horas para edição desta mensagem expirou"
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 dark:text-zinc-500 cursor-not-allowed"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>Edição expirada (&gt; 2h)</span>
                  </div>
                );
              }

              return null;
            })()}

            {canEditMessageFull && !contextMenu.checkpoint.excluido && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteCheckpoint(contextMenu.checkpoint);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 transition"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-500" />
                <span>Excluir mensagem</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de confirmação para excluir mensagem do chat (editar_mensagem_full) */}
      <AnimatePresence>
        {confirmDeleteCheckpoint && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!deletingMessageId) setConfirmDeleteCheckpoint(null);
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
                  <Trash2 className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Excluir mensagem do chat
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Tem certeza que deseja excluir esta mensagem de{" "}
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      {confirmDeleteCheckpoint.autorNome}
                    </span>
                    ? Essa ação não pode ser desfeita.
                  </p>
                </div>
              </div>

              {confirmDeleteCheckpoint.texto && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 line-clamp-3">
                  {confirmDeleteCheckpoint.texto}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={Boolean(deletingMessageId)}
                  onClick={() => setConfirmDeleteCheckpoint(null)}
                  className="h-8 px-3 text-xs"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={Boolean(deletingMessageId)}
                  onClick={handleConfirmDeleteMessage}
                  className="h-8 px-3 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                >
                  {deletingMessageId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Confirmar exclusão
                </Button>
              </div>
            </motion.div>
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
                        <button
                          type="button"
                          onClick={() => navigateZoom(-1)}
                          className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white border border-zinc-700 hover:bg-amber-500 hover:text-zinc-950 transition"
                          title="Imagem anterior"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateZoom(1)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white border border-zinc-700 hover:bg-amber-500 hover:text-zinc-950 transition"
                          title="Próxima imagem"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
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
    </div>
  );
}
