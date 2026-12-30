"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Ticket,
  FilePlus2,
  History,
  ClipboardList,
  Users,
  Clock,
  FileQuestion,
  Type,
  AlignLeft,
  Calendar,
  Link as LinkIcon,
  MapPin,
  Map as MapIcon,
  Network,
  ListChecks,
  CheckCircle2,
  Send,
  Layers,
  RotateCcw,
  Paperclip,
  Upload,
  FileText,
  Trash2,
  Search,
  Eye,
  ArrowLeft,
  UserCheck,
  User,
  MessageSquare,
  Radio,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Reply,
  X,
  Ban,
  AlertCircle,
  AlertTriangle,
  PauseCircle,
  Filter,
  RefreshCw,
  Tag,
  Copy,
  Check,
  CheckCheck,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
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
import {
  resolveTicketStatusDisplay,
  getTrilhaColorConfig,
  normalizeGlobalStatus,
} from "@/lib/solicitacao-trilha";
import {
  ComercialTourBar,
  useComercialDriverTour,
} from "@/components/comercial/comercial-tour-bar";
import { MockUfCidadeSelect } from "@/components/comercial/mock-uf-cidade-select";
import { createInitialTicketsMockState } from "@/lib/comercial-mock-data";

const TABS = [
  {
    id: "cliente-nova",
    label: "Nova Solicitação",
    icon: FilePlus2,
  },
  {
    id: "cliente-historico",
    label: "Meus Tickets",
    icon: History,
  },
];

const TIPO_RESPOSTA_META = {
  texto_curto: {
    label: "Texto Curto",
    icon: Type,
    placeholder: "Digite sua resposta...",
  },
  texto_longo: {
    label: "Texto Longo",
    icon: AlignLeft,
    placeholder: "Descreva os detalhes com clareza...",
  },
  data: { label: "Data", icon: Calendar, placeholder: "" },
  link: { label: "Link / URL", icon: LinkIcon, placeholder: "https://..." },
};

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

const PERIODO_FILTRO_OPTIONS = [
  { value: "", label: "Todo o período" },
  { value: "hoje", label: "Hoje" },
  { value: "7dias", label: "Últimos 7 dias" },
  { value: "30dias", label: "Últimos 30 dias" },
];

const STATUS_FILTRO_OPTIONS = [
  { value: "pendente", label: "Pendente" },
  { value: "em_andamento", label: "Em Andamento" },
  { value: "concluído", label: "Concluído" },
  { value: "cancelado", label: "Cancelado" },
];

function getMarcoColorConfig(corId) {
  return MARCO_CORES.find((c) => c.id === corId) || MARCO_CORES[0];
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

function formatDayLabel(isoStr, nowMs) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "";
  const now = new Date(nowMs);
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(nowMs - 24 * 60 * 60 * 1000);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const targetKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (targetKey === todayKey) return "Hoje";
  if (targetKey === yesterdayKey) return "Ontem";
  return d.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
}

function getInitials(nome) {
  const parts = String(nome || "U")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function buildContextualAnalystReply(ticket, clientText, filesCount) {
  const textLower = String(clientText || "").toLowerCase();
  const solId = ticket?.solicitacaoId;

  if (filesCount > 0 && !clientText.trim()) {
    return "Recebi os arquivos por aqui! Vou validar os documentos anexados e já atualizo o andamento da tratativa com você.";
  }

  if (
    textLower.includes("bo") ||
    textLower.includes("boletim") ||
    textLower.includes("criminal")
  ) {
    return "Combinado! Já incluí essa orientação na checagem de B.O.s e registros criminais. Assim que o levantamento consolidar, envio o retorno aqui.";
  }

  if (solId === "mod_recuperacao_ativos") {
    if (
      textLower.includes("retirada") ||
      textLower.includes("transportadora") ||
      textLower.includes("guincho") ||
      textLower.includes("entrega")
    ) {
      return "Perfeito! Deixe o contato da transportadora de prontidão. Nosso agente em campo está finalizando a formalização no local para liberar a retirada com segurança.";
    }
    if (filesCount > 0 || textLower.includes("contrato") || textLower.includes("nota")) {
      return "Documentação recebida! Isso reforça a comprovação de propriedade e agiliza a abordagem com o possuidor do equipamento.";
    }
    return "Anotado! Já repassei sua atualização para o agente responsável em campo e seguimos acompanhando a recuperação do ativo em tempo real.";
  }

  if (solId === "mod_background_check") {
    return "Recebido! Estou cruzando essa informação adicional com os apontamentos societários, financeiros e processuais para concluir sua análise crítica.";
  }

  if (solId === "mod_levantamento_info") {
    return "Certo! Vou cruzar esses dados na nossa base investigativa para confirmar o endereço atual e eventuais novos vínculos do alvo.";
  }

  if (solId === "mod_levantamento_bo_criminal") {
    return "Perfeito! Já direcionei esse ponto para a verificação de boletins de ocorrência e processos criminais nas comarcas envolvidas.";
  }

  return "Recebido! Já alinhei essas informações com o time responsável e sigo te atualizando diretamente por aqui.";
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return "0 KB";
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function deriveClientStatusFields(ticket) {
  const norm = normalizeGlobalStatus(ticket?.status || "pendente");
  const display = resolveTicketStatusDisplay(
    ticket,
    ticket?.trilhaStatusSnapshot
  );

  let statusCliente = "pendente";
  if (norm === "cancelado interno" || norm === "cancelado cliente") {
    statusCliente = "cancelado";
  } else if (norm === "concluído") {
    statusCliente = "concluído";
  } else if (norm === "suspenso") {
    statusCliente = "suspenso";
  } else if (
    norm === "em tratativa" ||
    norm === "em andamento" ||
    norm === "campo"
  ) {
    statusCliente = norm === "campo" ? "campo" : "em tratativa";
  }

  const isCancelado = statusCliente === "cancelado";
  const isSuspenso = statusCliente === "suspenso";
  const isFinalizado = statusCliente === "concluído" || isCancelado;

  return {
    statusCliente,
    statusLabel: display.label,
    statusCor: display.cor,
    badgeClass: display.className,
    dotClass: display.dotClass,
    isCancelado,
    isSuspenso,
    isFinalizado,
    podeCancelar: !isFinalizado,
  };
}

export function TicketsMockView() {
  const [mockState, setMockState] = useState(() =>
    createInitialTicketsMockState()
  );
  const [anchorNowMs, setAnchorNowMs] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState("cliente-nova");

  // --- Aba 1: Nova Solicitação (espelho clientes-aesir/tickets/cliente/nova) ---
  const [novaTime, setNovaTime] = useState("Gestão de Ativos");
  const [novaSolicId, setNovaSolicId] = useState("mod_recuperacao_ativos");
  const [novaTitulo, setNovaTitulo] = useState("");
  const [novaUf, setNovaUf] = useState("SP");
  const [novaCidade, setNovaCidade] = useState("Campinas");
  const [novaRespostas, setNovaRespostas] = useState({});
  const [novaAnexos, setNovaAnexos] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [ultimoCriado, setUltimoCriado] = useState(null);
  const protocolCounterRef = useRef(107);

  // --- Aba 2: Meus Tickets (espelho clientes-aesir/tickets/cliente/historico + chat-view) ---
  const [cliSearch, setCliSearch] = useState("");
  const [cliFiltroTime, setCliFiltroTime] = useState("");
  const [cliFiltroCategoria, setCliFiltroCategoria] = useState("");
  const [cliFiltroStatus, setCliFiltroStatus] = useState("");
  const [cliFiltroPeriodo, setCliFiltroPeriodo] = useState("");
  const [cliViewMode, setCliViewMode] = useState("list"); // "list" | "detail"
  const [cliActiveTicketId, setCliActiveTicketId] = useState("TVG-2026-0104");
  const [syncingList, setSyncingList] = useState(false);

  // --- Sala do Ticket (ClienteTicketChatView) ---
  const [marcosOpen, setMarcosOpen] = useState(false);
  const [dadosExpandidos, setDadosExpandidos] = useState(false);
  const [cliChatInput, setCliChatInput] = useState("");
  const [cliChatFiles, setCliChatFiles] = useState([]);
  const [cliReplyTo, setCliReplyTo] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [typingTicketId, setTypingTicketId] = useState(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState("");

  const chatScrollRef = useRef(null);
  const chatFileInputRef = useRef(null);
  const timersRef = useRef([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => clearTimeout(id));
    };
  }, []);

  const modelos = mockState.modelos;
  const tickets = mockState.tickets;

  const modeloSelecionado = useMemo(
    () => modelos.find((m) => m.id === novaSolicId) || null,
    [modelos, novaSolicId]
  );

  const handleAddArquivosAnexos = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setNovaAnexos((prev) => {
      const next = [...prev];
      for (const f of files) {
        if (next.length >= 10) {
          toast.info("Limite de 10 anexos por solicitação atingido.");
          break;
        }
        next.push({
          id: `${f.name}-${Date.now()}-${next.length}`,
          name: f.name,
          size: f.size || 65536,
          type: f.type || "application/octet-stream",
        });
      }
      return next;
    });
  };

  const handleLimparFormulario = () => {
    setNovaTitulo("");
    setNovaRespostas({});
    setNovaAnexos([]);
  };

  const handleSubmitNovaSolicitacao = (e) => {
    e.preventDefault();
    if (!modeloSelecionado || !novaTitulo.trim()) {
      toast.warning("Preencha o título da solicitação");
      return;
    }

    const perguntas = modeloSelecionado.perguntas || [];
    for (let i = 0; i < perguntas.length; i++) {
      if (perguntas[i].obrigatorio && !(novaRespostas[i] || "").trim()) {
        toast.warning("Campo obrigatório", {
          description: `Preencha: "${perguntas[i].titulo}"`,
        });
        return;
      }
    }

    if (modeloSelecionado.resources?.estadoCidade && (!novaUf || !novaCidade)) {
      toast.warning("Selecione Estado e Cidade");
      return;
    }

    const num = protocolCounterRef.current;
    protocolCounterRef.current += 1;
    const protocolo = `TVG-2026-0${num}`;
    const nowMs = Date.now();
    setAnchorNowMs(nowMs);
    const nowIso = new Date(nowMs).toISOString();

    const novoTicket = {
      id: protocolo,
      protocolo,
      clienteId: mockState.cliente.id,
      clienteNome: mockState.cliente.nome,
      clienteCor: mockState.cliente.corSistema,
      timeCliente: novaTime || "Gestão de Ativos",
      solicitacaoId: modeloSelecionado.id,
      solicitacaoNome: modeloSelecionado.nome,
      categoria: modeloSelecionado.nome,
      titulo: novaTitulo.trim(),
      cidadeUf: modeloSelecionado.resources?.estadoCidade
        ? `${novaCidade} - ${novaUf}`
        : "-",
      uf: novaUf,
      cidade: novaCidade,
      slaHoras: modeloSelecionado.sla,
      uenNome: modeloSelecionado.uenNome,
      diretoriaNome: modeloSelecionado.diretoriaNome,
      criadoPorUid: mockState.usuarioClienteAtual.uid,
      criadoPorNome: mockState.usuarioClienteAtual.nome,
      criadoPorEmail: mockState.usuarioClienteAtual.email,
      tratadoPorUid: null,
      tratadoPorNome: null,
      dataAbertura: nowIso,
      ultimaAtualizacao: nowIso,
      status: "pendente",
      substatusId: "pendente",
      substatusNome: "Pendente",
      substatusCor: "amber",
      statusMacro: "pendente",
      trilhaStatusSnapshot: modeloSelecionado.trilhaStatus,
      tiposConclusaoModelo: modeloSelecionado.tiposConclusao,
      tiposConclusaoSubstatusModelo: {},
      tipoConclusao: "",
      respostas: perguntas.map((p, idx) => ({
        id: `r_${idx}`,
        titulo: p.titulo,
        pergunta: p.titulo,
        tipoResposta: p.tipoResposta,
        resposta: (novaRespostas[idx] || "").trim() || "-",
      })),
      anexos: novaAnexos.map((f, idx) => ({
        id: `anx_${idx}_${Date.now()}`,
        nome: f.name,
        tipo: f.type,
        tamanho: f.size,
        url: "#anexo",
      })),
      checkpoints: [
        {
          id: `cp_${Date.now()}`,
          autorUid: mockState.usuarioClienteAtual.uid,
          autorNome: mockState.usuarioClienteAtual.nome,
          autorRole: "cliente",
          autorOrigem: "cliente",
          autorTimeCliente: novaTime || "Gestão de Ativos",
          texto: `Solicitação aberta via Portal do Cliente: ${novaTitulo.trim()}`,
          criadoEm: nowIso,
          marco: null,
          imagens: [],
          arquivos: [],
        },
      ],
    };

    setMockState((prev) => ({
      ...prev,
      tickets: [novoTicket, ...prev.tickets],
    }));
    setUltimoCriado(novoTicket);
    setCliActiveTicketId(novoTicket.id);
    setNovaTitulo("");
    setNovaRespostas({});
    setNovaAnexos([]);

    toast.success("Solicitação aberta com sucesso!", {
      description: `Protocolo ${protocolo} registrado e disponível em Meus Tickets.`,
    });
  };

  // --- Dados derivados Meus Tickets ---
  const cliResumo = useMemo(() => {
    const acc = { total: 0, emAndamento: 0, concluidos: 0, cancelados: 0 };
    for (const t of tickets) {
      acc.total += 1;
      const derived = deriveClientStatusFields(t);
      if (derived.isCancelado) acc.cancelados += 1;
      else if (derived.statusCliente === "concluído") acc.concluidos += 1;
      else acc.emAndamento += 1;
    }
    return acc;
  }, [tickets]);

  const opcoesTimesFiltro = useMemo(() => {
    const set = new Set(tickets.map((t) => t.timeCliente).filter(Boolean));
    return Array.from(set).map((t) => ({ value: t, label: t }));
  }, [tickets]);

  const opcoesTiposFiltro = useMemo(() => {
    const set = new Set(tickets.map((t) => t.solicitacaoNome).filter(Boolean));
    return Array.from(set).map((n) => ({ value: n, label: n }));
  }, [tickets]);

  const cliFilteredTickets = useMemo(() => {
    const q = cliSearch.trim().toLocaleLowerCase("pt-BR");
    const todayStart = new Date(anchorNowMs);
    todayStart.setHours(0, 0, 0, 0);

    return tickets.filter((t) => {
      const derived = deriveClientStatusFields(t);

      if (cliFiltroTime && t.timeCliente !== cliFiltroTime) return false;
      if (cliFiltroCategoria && t.solicitacaoNome !== cliFiltroCategoria) {
        return false;
      }

      if (cliFiltroStatus) {
        if (cliFiltroStatus === "em_andamento") {
          if (derived.isFinalizado) return false;
        } else if (cliFiltroStatus === "concluído") {
          if (derived.statusCliente !== "concluído") return false;
        } else if (cliFiltroStatus === "cancelado") {
          if (!derived.isCancelado) return false;
        } else if (cliFiltroStatus === "pendente") {
          if (derived.statusCliente !== "pendente") return false;
        }
      }

      if (cliFiltroPeriodo && t.dataAbertura) {
        const openedMs = new Date(t.dataAbertura).getTime();
        if (cliFiltroPeriodo === "hoje" && openedMs < todayStart.getTime()) {
          return false;
        }
        if (
          cliFiltroPeriodo === "7dias" &&
          openedMs < anchorNowMs - 7 * 24 * 60 * 60 * 1000
        ) {
          return false;
        }
        if (
          cliFiltroPeriodo === "30dias" &&
          openedMs < anchorNowMs - 30 * 24 * 60 * 60 * 1000
        ) {
          return false;
        }
      }

      if (q) {
        const hay = `${t.protocolo} ${t.titulo} ${t.solicitacaoNome} ${t.cidadeUf} ${t.timeCliente}`.toLocaleLowerCase(
          "pt-BR"
        );
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    tickets,
    anchorNowMs,
    cliSearch,
    cliFiltroTime,
    cliFiltroCategoria,
    cliFiltroStatus,
    cliFiltroPeriodo,
  ]);

  const temFiltrosAtivos = Boolean(
    cliSearch ||
      cliFiltroTime ||
      cliFiltroCategoria ||
      cliFiltroStatus ||
      cliFiltroPeriodo
  );

  const cliActiveTicket = useMemo(
    () => tickets.find((t) => t.id === cliActiveTicketId) || tickets[0] || null,
    [tickets, cliActiveTicketId]
  );

  useEscapeToClose(
    Boolean(cancelModalOpen && cliActiveTicket),
    () => setCancelModalOpen(false)
  );

  const cliActiveDerived = useMemo(
    () => (cliActiveTicket ? deriveClientStatusFields(cliActiveTicket) : null),
    [cliActiveTicket]
  );

  const cliActiveMessagesCount = cliActiveTicket?.checkpoints?.length || 0;

  useEffect(() => {
    if (
      activeTab !== "cliente-historico" ||
      cliViewMode !== "detail" ||
      !chatScrollRef.current
    ) {
      return;
    }
    const el = chatScrollRef.current;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: "smooth",
    });
  }, [
    activeTab,
    cliViewMode,
    cliActiveTicketId,
    cliActiveMessagesCount,
    typingTicketId,
  ]);

  const marcosDoTicket = useMemo(() => {
    if (!cliActiveTicket?.checkpoints) return [];
    return cliActiveTicket.checkpoints.filter((cp) => cp.marco?.titulo);
  }, [cliActiveTicket]);

  const handleSincronizarTickets = () => {
    setSyncingList(true);
    setAnchorNowMs(Date.now());
    const tid = setTimeout(() => {
      setSyncingList(false);
      toast.success("Lista sincronizada em tempo real");
    }, 350);
    timersRef.current.push(tid);
  };

  const handleSendClienteMessage = (e) => {
    e?.preventDefault();
    if (!cliActiveTicket) return;
    if (!cliChatInput.trim() && cliChatFiles.length === 0) return;

    const targetTicketId = cliActiveTicket.id;
    const clientText = cliChatInput.trim();
    const sentFilesCount = cliChatFiles.length;
    const nowIso = new Date().toISOString();
    const novoCp = {
      id: `cp_cli_${Date.now()}`,
      autorUid: mockState.usuarioClienteAtual.uid,
      autorNome: mockState.usuarioClienteAtual.nome,
      autorRole: "cliente",
      autorOrigem: "cliente",
      autorTimeCliente: cliActiveTicket.timeCliente || "Gestão de Ativos",
      texto: clientText,
      criadoEm: nowIso,
      marco: null,
      replyTo: cliReplyTo,
      imagens: [],
      arquivos: cliChatFiles.map((f, idx) => ({
        id: `cf_${idx}_${Date.now()}`,
        nome: f.name,
        tamanho: f.size,
      })),
    };

    setMockState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) =>
        t.id === targetTicketId
          ? {
              ...t,
              ultimaAtualizacao: nowIso,
              checkpoints: [...t.checkpoints, novoCp],
            }
          : t
      ),
    }));
    setCliChatInput("");
    setCliChatFiles([]);
    setCliReplyTo(null);

    // Resposta conversacional em tempo real da equipe Odeen enquanto o ticket está aberto
    if (!cliActiveDerived?.isFinalizado) {
      setTypingTicketId(targetTicketId);
      const replyTimer = setTimeout(() => {
        const replyIso = new Date().toISOString();
        const respostaAnalista = {
          id: `cp_op_${Date.now()}`,
          autorUid:
            cliActiveTicket.tratadoPorUid || mockState.usuarioInternoAtual.uid,
          autorNome:
            cliActiveTicket.tratadoPorNome ||
            mockState.usuarioInternoAtual.nome,
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto: buildContextualAnalystReply(
            cliActiveTicket,
            clientText,
            sentFilesCount
          ),
          criadoEm: replyIso,
          marco: null,
          replyTo: novoCp.texto
            ? {
                id: novoCp.id,
                autorNome: novoCp.autorNome,
                texto: novoCp.texto,
              }
            : null,
          imagens: [],
          arquivos: [],
        };

        setTypingTicketId((curr) => (curr === targetTicketId ? null : curr));
        setMockState((prev) => ({
          ...prev,
          tickets: prev.tickets.map((t) =>
            t.id === targetTicketId
              ? {
                  ...t,
                  tratadoPorUid:
                    t.tratadoPorUid || mockState.usuarioInternoAtual.uid,
                  tratadoPorNome:
                    t.tratadoPorNome || mockState.usuarioInternoAtual.nome,
                  status: t.status === "pendente" ? "em tratativa" : t.status,
                  substatusNome:
                    t.status === "pendente"
                      ? "Análise & Levantamento"
                      : t.substatusNome,
                  substatusCor:
                    t.status === "pendente" ? "blue" : t.substatusCor,
                  statusMacro:
                    t.status === "pendente" ? "em andamento" : t.statusMacro,
                  ultimaAtualizacao: replyIso,
                  checkpoints: [...t.checkpoints, respostaAnalista],
                }
              : t
          ),
        }));
      }, 1150);
      timersRef.current.push(replyTimer);
    }
  };

  const handleConfirmCancelTicket = (e) => {
    e.preventDefault();
    if (!cliActiveTicket || !cliActiveDerived?.podeCancelar) return;
    const targetTicketId = cliActiveTicket.id;
    const nowIso = new Date().toISOString();
    const motivo = motivoCancelamento.trim();

    const cancelCp = {
      id: `cp_cancel_${Date.now()}`,
      autorUid: mockState.usuarioClienteAtual.uid,
      autorNome: mockState.usuarioClienteAtual.nome,
      autorRole: "cliente",
      autorOrigem: "cliente",
      autorTimeCliente: cliActiveTicket.timeCliente || "Gestão de Ativos",
      texto: motivo
        ? `Solicitação cancelada pelo cliente. Motivo: ${motivo}`
        : "Solicitação cancelada pelo cliente.",
      criadoEm: nowIso,
      marco: {
        titulo: "Solicitação cancelada pelo cliente",
        cor: "red",
      },
      imagens: [],
      arquivos: [],
    };

    setMockState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) =>
        t.id === targetTicketId
          ? {
              ...t,
              status: "cancelado cliente",
              substatusNome: "Cancelado pelo Cliente",
              substatusCor: "red",
              statusMacro: "cancelado",
              ultimaAtualizacao: nowIso,
              checkpoints: [...t.checkpoints, cancelCp],
            }
          : t
      ),
    }));

    setCancelModalOpen(false);
    setMotivoCancelamento("");
    toast.info(`Solicitação ${cliActiveTicket.protocolo} cancelada.`);
  };

  const handleCopyText = (cp) => {
    if (!cp?.texto || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    navigator.clipboard.writeText(cp.texto).then(() => {
      setCopiedId(cp.id);
      const tid = setTimeout(() => setCopiedId(null), 1500);
      timersRef.current.push(tid);
    });
  };

  const handleResetMock = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
    const now = Date.now();
    const fresh = createInitialTicketsMockState(now);
    setAnchorNowMs(now);
    setMockState(fresh);
    setUltimoCriado(null);
    setTypingTicketId(null);
    setCliActiveTicketId("TVG-2026-0104");
    setCliViewMode("list");
    setMarcosOpen(false);
    setDadosExpandidos(false);
    setCancelModalOpen(false);
    setMotivoCancelamento("");
    toast.info("Dados restaurados para o estado inicial.");
  };

  // --- Tour guiado alinhado 100% ao Portal do Cliente (clientes-aesir) ---
  const allTourSteps = useMemo(
    () => [
      {
        id: "tk-tabs",
        tab: "cliente-nova",
        shortLabel: "Abas do módulo",
        element: '[data-tour="tk-tabs"]',
        title: "Tickets no Portal do Cliente",
        description:
          "Você alterna entre Nova Solicitação para abrir demandas da base Odeen e Meus Tickets para acompanhar tudo em tempo real.",
        instruction:
          "Qualquer solicitação aberta aqui aparece imediatamente em Meus Tickets.",
        side: "bottom",
        align: "start",
      },
      {
        id: "tk-nova-params",
        tab: "cliente-nova",
        shortLabel: "Time e Serviços",
        element: '[data-tour="tk-nova-params"]',
        title: "1. Time e catálogo de serviços Odeen",
        description:
          "Escolha seu time e o serviço do contrato: Recuperação de Ativos Diversos, Background Check, Levantamento de Informações ou Levantamento de B.O.s e Criminais.",
        side: "right",
        align: "start",
      },
      {
        id: "tk-nova-form",
        tab: "cliente-nova",
        shortLabel: "Formulário e anexos",
        element: '[data-tour="tk-nova-form"]',
        title: "2. Campos específicos e anexos",
        description:
          "O formulário adapta os campos ao serviço escolhido (CPF/CNPJ, patrimônio, cenário, UF/Cidade e envio de até 10 documentos ou evidências).",
        side: "left",
        align: "start",
      },
      {
        id: "tk-cli-kpis",
        tab: "cliente-historico",
        cliMode: "list",
        shortLabel: "Resumo em tempo real",
        element: '[data-tour="tk-cli-kpis"]',
        title: "3. Indicadores em Meus Tickets",
        description:
          "Veja rapidamente quantos chamados estão em aberto, concluídos ou cancelados. Clique nos cards para filtrar a lista na hora.",
        side: "bottom",
        align: "start",
      },
      {
        id: "tk-cli-table",
        tab: "cliente-historico",
        cliMode: "list",
        shortLabel: "Lista e filtros",
        element: '[data-tour="tk-cli-table"]',
        title: "4. Filtros e acompanhamento",
        description:
          "Filtre por protocolo, time, categoria, status ou período e clique em qualquer linha para abrir os detalhes e conversar com a equipe.",
        side: "top",
        align: "center",
      },
      {
        id: "tk-cli-stepper",
        tab: "cliente-historico",
        cliMode: "detail",
        cliTicketId: "TVG-2026-0104",
        shortLabel: "Status e cancelamento",
        element: '[data-tour="tk-cli-stepper"]',
        title: "5. Status em tempo real e cancelamento",
        description:
          "Confira a etapa da trilha atualizada pela equipe, os dados enviados na abertura, os marcos do atendimento e cancele o pedido caso precise encerrar.",
        side: "right",
        align: "start",
      },
      {
        id: "tk-cli-chat",
        tab: "cliente-historico",
        cliMode: "detail",
        cliTicketId: "TVG-2026-0104",
        marcosOpen: true,
        shortLabel: "Chat bidirecional",
        element: '[data-tour="tk-cli-chat"]',
        title: "6. Chat direto com a equipe Odeen",
        description:
          "Converse naturalmente com o analista responsável: o time interno responde à esquerda e o time do cliente fica à direita, com citação, anexos e Marcos.",
        instruction:
          "Experimente enviar uma mensagem no chat para receber a resposta do analista em tempo real.",
        side: "left",
        align: "center",
      },
    ],
    []
  );

  const handlePrepareStep = useCallback(async (step) => {
    if (step?.tab) {
      setActiveTab(step.tab);
    }
    if (step?.cliMode) {
      setCliViewMode(step.cliMode);
    }
    if (step?.cliTicketId) {
      setCliActiveTicketId(step.cliTicketId);
    }
    if (typeof step?.marcosOpen === "boolean") {
      setMarcosOpen(step.marcosOpen);
    }
  }, []);

  const { startTour } = useComercialDriverTour({
    steps: allTourSteps,
    onPrepareStep: handlePrepareStep,
  });

  const handleStartTabTour = () => {
    const idx = allTourSteps.findIndex((s) => s.tab === activeTab);
    startTour(idx >= 0 ? idx : 0);
  };

  const activeTabMeta = TABS.find((t) => t.id === activeTab);

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1520px] mx-auto">
      <ComercialTourBar
        moduloNome="Tickets"
        resumoExplicativo="Abra novas solicitações e acompanhe cada atendimento em tempo real pelo portal Meus Tickets."
        steps={allTourSteps}
        activeTabLabel={activeTabMeta?.label}
        onStartFullTour={() => startTour(0)}
        onStartTabTour={handleStartTabTour}
        onJumpToStep={(idx) => startTour(idx)}
        onResetMock={handleResetMock}
      />

      {/* Navegação entre Nova Solicitação e Meus Tickets */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div
          data-tour="tk-tabs"
          className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900/80 p-1 self-start"
        >
          {TABS.map((tab) => {
            const TabIcon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer",
                  isActive
                    ? "bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs border border-zinc-200/80 dark:border-zinc-800"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
                )}
              >
                <TabIcon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          {mockState.cliente.nome} &bull; {mockState.usuarioClienteAtual.nome}
        </span>
      </div>

      <AnimatePresence mode="wait">
        {/* ════════════════════════════════════════════════════════════
            TELA 1: NOVA SOLICITAÇÃO (clientes-aesir/tickets/cliente/nova)
        ════════════════════════════════════════════════════════════ */}
        {activeTab === "cliente-nova" && (
          <motion.div
            key="tab-cliente-nova"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            {/* Cabeçalho espelhado de clientes-aesir */}
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-xl bg-zinc-900/5 dark:bg-zinc-100/10 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                  <FilePlus2 className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                    Nova Solicitação
                  </h1>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Preencha os parâmetros e os dados do pedido para acionar nossa equipe.
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCliViewMode("list");
                  setActiveTab("cliente-historico");
                }}
              >
                <History className="h-4 w-4 mr-1.5" />
                Meus Tickets ({tickets.length})
              </Button>
            </div>

            <AnimatePresence>
              {ultimoCriado && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-950 dark:text-emerald-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold">
                        Solicitação aberta com sucesso! Protocolo:{" "}
                        <span className="font-mono underline">
                          {ultimoCriado.protocolo}
                        </span>
                      </p>
                      <p className="text-xs opacity-85">
                        {ultimoCriado.titulo} &bull; SLA {ultimoCriado.slaHoras}h
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setCliActiveTicketId(ultimoCriado.id);
                        setCliViewMode("detail");
                        setActiveTab("cliente-historico");
                      }}
                    >
                      <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
                      Ver em &ldquo;Meus Tickets&rdquo;
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setUltimoCriado(null)}
                    >
                      Fechar aviso
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Coluna Esquerda: Seleção de Time e Solicitação */}
              <Card
                data-tour="tk-nova-params"
                className="lg:col-span-5 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-2xs"
              >
                <CardHeader className="pb-4 border-b border-zinc-100 dark:border-zinc-900">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                    <ClipboardList className="h-4 w-4 text-zinc-500" />
                    <span>Parâmetros da Solicitação</span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Selecione o time e o tipo de solicitação liberado para o seu contrato.
                  </p>
                </CardHeader>

                <CardContent className="pt-5 space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="flex items-center gap-2 text-xs font-semibold">
                        <Users className="h-4 w-4 text-zinc-500" />
                        Time Solicitante
                      </Label>
                      {novaTime === mockState.usuarioClienteAtual.timeCliente && (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Time do seu Usuário
                        </span>
                      )}
                    </div>
                    <SearchableSelect
                      value={novaTime}
                      onValueChange={(v) => setNovaTime(v || "")}
                      options={mockState.cliente.times.map((t) => ({
                        value: t,
                        label: t,
                      }))}
                      placeholder="Selecione um time..."
                      searchPlaceholder="Buscar time..."
                      icon={Users}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="flex items-center gap-2 text-xs font-semibold">
                      <ClipboardList className="h-4 w-4 text-zinc-500" />
                      Tipo de Solicitação
                    </Label>
                    <SearchableSelect
                      value={novaSolicId}
                      onValueChange={(v) => {
                        setNovaSolicId(v || "");
                        setNovaRespostas({});
                      }}
                      options={modelos.map((m) => ({
                        value: m.id,
                        label: m.nome,
                        description: `${m.uenNome} • SLA ${m.sla}h`,
                      }))}
                      placeholder="Selecione uma solicitação..."
                      searchPlaceholder="Buscar solicitação permitida..."
                      icon={ClipboardList}
                    />
                  </div>

                  {modeloSelecionado && (
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          {modeloSelecionado.nome}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 shrink-0">
                          <Clock className="h-3 w-3 text-zinc-500" />
                          SLA {modeloSelecionado.sla}h
                        </span>
                      </div>

                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        {modeloSelecionado.descricao}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="inline-flex items-center gap-1 rounded bg-zinc-200/70 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          <FileQuestion className="h-3 w-3" />
                          {modeloSelecionado.perguntas?.length || 0} pergunta(s)
                        </span>
                        {modeloSelecionado.resources?.estadoCidade && (
                          <span className="inline-flex items-center gap-1 rounded bg-zinc-200/70 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            <MapPin className="h-3 w-3" />
                            Estado e Cidade
                          </span>
                        )}
                        {modeloSelecionado.resources?.mapaInterativo && (
                          <span className="inline-flex items-center gap-1 rounded bg-zinc-200/70 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            <MapIcon className="h-3 w-3" />
                            Mapa Interativo
                          </span>
                        )}
                        {modeloSelecionado.resources?.yggdrasil && (
                          <span className="inline-flex items-center gap-1 rounded bg-zinc-200/70 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            <Network className="h-3 w-3" />
                            Yggdrasil
                          </span>
                        )}
                        {modeloSelecionado.resources?.checklistInicial && (
                          <span className="inline-flex items-center gap-1 rounded bg-zinc-200/70 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            <ListChecks className="h-3 w-3" />
                            Checklist Inicial
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Coluna Direita: Formulário Dinâmico e Anexos */}
              <div className="lg:col-span-7">
                <Card
                  data-tour="tk-nova-form"
                  className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-2xs"
                >
                  {!modeloSelecionado ? (
                    <CardContent className="py-16 text-center space-y-2">
                      <Layers className="h-7 w-7 text-zinc-400 mx-auto" />
                      <p className="text-sm font-semibold">
                        Selecione um tipo de solicitação ao lado
                      </p>
                      <p className="text-xs text-zinc-500">
                        Os campos específicos do formulário aparecerão aqui automaticamente.
                      </p>
                    </CardContent>
                  ) : (
                    <>
                      <CardHeader className="pb-4 border-b border-zinc-100 dark:border-zinc-900">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                              {modeloSelecionado.nome}
                            </h2>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {modeloSelecionado.uenNome} &bull; SLA{" "}
                              {modeloSelecionado.sla}h
                            </p>
                          </div>
                        </div>
                      </CardHeader>

                      <CardContent className="pt-5">
                        <form
                          onSubmit={handleSubmitNovaSolicitacao}
                          className="space-y-5"
                        >
                          <div className="space-y-2">
                            <Label
                              htmlFor="ticket-titulo"
                              className="text-xs font-semibold"
                            >
                              Título da Solicitação *
                            </Label>
                            <Input
                              id="ticket-titulo"
                              value={novaTitulo}
                              onChange={(e) => setNovaTitulo(e.target.value)}
                              placeholder="Ex.: Gerador 150 kVA inadimplente ou BGC de fornecedor/condutor"
                              required
                            />
                          </div>

                          {modeloSelecionado.resources?.estadoCidade && (
                            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 bg-zinc-50/60 dark:bg-zinc-900/40">
                              <MockUfCidadeSelect
                                uf={novaUf}
                                cidade={novaCidade}
                                onUfChange={setNovaUf}
                                onCidadeChange={setNovaCidade}
                                required
                                ufLabel="Estado (UF)"
                                cidadeLabel="Cidade da Ocorrência"
                              />
                            </div>
                          )}

                          <div className="space-y-4">
                            {(modeloSelecionado.perguntas || []).map(
                              (perg, idx) => {
                                const meta =
                                  TIPO_RESPOSTA_META[perg.tipoResposta] ||
                                  TIPO_RESPOSTA_META.texto_curto;
                                const PIcon = meta.icon;
                                const val = novaRespostas[idx] || "";
                                return (
                                  <div key={idx} className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <Label className="text-xs font-semibold">
                                        {perg.titulo}
                                        {perg.obrigatorio ? " *" : ""}
                                      </Label>
                                      <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                                        <PIcon className="h-3 w-3" />
                                        {meta.label}
                                      </span>
                                    </div>

                                    {perg.tipoResposta === "texto_longo" ? (
                                      <textarea
                                        rows={3}
                                        value={val}
                                        onChange={(e) =>
                                          setNovaRespostas((prev) => ({
                                            ...prev,
                                            [idx]: e.target.value,
                                          }))
                                        }
                                        placeholder={meta.placeholder}
                                        className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-2xs dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
                                      />
                                    ) : perg.tipoResposta === "data" ? (
                                      <Input
                                        type="date"
                                        value={val}
                                        onChange={(e) =>
                                          setNovaRespostas((prev) => ({
                                            ...prev,
                                            [idx]: e.target.value,
                                          }))
                                        }
                                      />
                                    ) : (
                                      <Input
                                        type={
                                          perg.tipoResposta === "link"
                                            ? "url"
                                            : "text"
                                        }
                                        value={val}
                                        onChange={(e) =>
                                          setNovaRespostas((prev) => ({
                                            ...prev,
                                            [idx]: e.target.value,
                                          }))
                                        }
                                        placeholder={meta.placeholder}
                                      />
                                    )}
                                  </div>
                                );
                              }
                            )}
                          </div>

                          {/* Anexos com Drag & Drop espelhado do clientes-aesir */}
                          <div className="space-y-3 pt-2">
                            <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
                              <div className="flex items-center gap-2">
                                <Paperclip className="h-4 w-4 text-zinc-500" />
                                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                  Anexos da Solicitação
                                </h3>
                                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                  {novaAnexos.length}
                                </span>
                              </div>
                              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                Opcional &bull; Até 10 arquivos (máx. 15 MB cada)
                              </span>
                            </div>

                            <label
                              onDragOver={(e) => {
                                e.preventDefault();
                                setIsDraggingFiles(true);
                              }}
                              onDragLeave={() => setIsDraggingFiles(false)}
                              onDrop={(e) => {
                                e.preventDefault();
                                setIsDraggingFiles(false);
                                handleAddArquivosAnexos(e.dataTransfer.files);
                              }}
                              className={cn(
                                "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-all cursor-pointer",
                                isDraggingFiles
                                  ? "border-zinc-900 bg-zinc-100/80 dark:border-zinc-100 dark:bg-zinc-900/70"
                                  : "border-zinc-200 bg-zinc-50/40 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/30 dark:hover:border-zinc-700 dark:hover:bg-zinc-900/60"
                              )}
                            >
                              <input
                                type="file"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  handleAddArquivosAnexos(e.target.files);
                                  e.target.value = "";
                                }}
                              />
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 shadow-2xs dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 mb-2">
                                <Upload className="h-4 w-4" />
                              </div>
                              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                Clique para selecionar arquivos ou arraste e solte aqui
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Imagens, PDFs, documentos ou planilhas complementares à solicitação.
                              </p>
                            </label>

                            {novaAnexos.map((anx, idx) => (
                              <div
                                key={anx.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs shadow-2xs dark:border-zinc-800 dark:bg-zinc-950"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                    <FileText className="h-4 w-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                      {anx.name}
                                    </p>
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                      {formatFileSize(anx.size)}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNovaAnexos((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
                                  }
                                  title="Remover anexo"
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={handleLimparFormulario}
                            >
                              <RotateCcw className="h-4 w-4 mr-1.5" />
                              Limpar Campos
                            </Button>

                            <Button type="submit">
                              <Send className="h-4 w-4 mr-1.5" />
                              Abrir Solicitação
                            </Button>
                          </div>
                        </form>
                      </CardContent>
                    </>
                  )}
                </Card>
              </div>
            </div>
          </motion.div>
        )}

        {/* ════════════════════════════════════════════════════════════
            TELA 2: MEUS TICKETS (clientes-aesir/tickets/cliente/historico + chat-view)
        ════════════════════════════════════════════════════════════ */}
        {activeTab === "cliente-historico" && (
          <motion.div
            key={`tab-cliente-hist-${cliViewMode}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-5"
          >
            {cliViewMode === "list" ? (
              <>
                {/* Cabeçalho espelhado de clientes-aesir/tickets/cliente/historico */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <Radio className="h-3 w-3 animate-pulse text-emerald-500" />
                        Tempo Real
                      </span>
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
                      <History className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
                      Meus Tickets
                    </h1>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">
                      Acompanhe em tempo real o andamento dos seus tickets abertos, converse com os analistas e gerencie cancelamentos.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      onClick={() => setActiveTab("cliente-nova")}
                    >
                      <FilePlus2 className="h-4 w-4 mr-1.5" />
                      Nova Solicitação
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleSincronizarTickets}
                      disabled={syncingList}
                    >
                      <RefreshCw
                        className={cn(
                          "h-4 w-4 mr-1.5",
                          syncingList && "animate-spin"
                        )}
                      />
                      Sincronizar
                    </Button>
                  </div>
                </div>

                {/* Cards de Resumo clicáveis */}
                <div
                  data-tour="tk-cli-kpis"
                  className="grid grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  {[
                    {
                      key: "",
                      label: "Total de Solicitações",
                      value: cliResumo.total,
                      icon: Ticket,
                      accent: "text-zinc-700 dark:text-zinc-300",
                      activeRing:
                        "border-zinc-900 dark:border-zinc-100 ring-1 ring-zinc-900/20 dark:ring-zinc-100/20",
                    },
                    {
                      key: "em_andamento",
                      label: "Em Aberto / Andamento",
                      value: cliResumo.emAndamento,
                      icon: Clock,
                      accent: "text-amber-600 dark:text-amber-400",
                      activeRing:
                        "border-amber-500/60 ring-1 ring-amber-500/30 bg-amber-500/5",
                    },
                    {
                      key: "concluído",
                      label: "Concluídas",
                      value: cliResumo.concluidos,
                      icon: CheckCircle2,
                      accent: "text-emerald-600 dark:text-emerald-400",
                      activeRing:
                        "border-emerald-500/60 ring-1 ring-emerald-500/30 bg-emerald-500/5",
                    },
                    {
                      key: "cancelado",
                      label: "Canceladas",
                      value: cliResumo.cancelados,
                      icon: Ban,
                      accent: "text-red-600 dark:text-red-400",
                      activeRing:
                        "border-red-500/60 ring-1 ring-red-500/30 bg-red-500/5",
                    },
                  ].map((c) => {
                    const CIcon = c.icon;
                    const isSelected = cliFiltroStatus === c.key;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() =>
                          setCliFiltroStatus((prev) =>
                            prev === c.key ? "" : c.key
                          )
                        }
                        className={cn(
                          "flex items-center justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer bg-white dark:bg-zinc-950 hover:border-zinc-300 dark:hover:border-zinc-700",
                          isSelected
                            ? c.activeRing
                            : "border-zinc-200/80 dark:border-zinc-800/80"
                        )}
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
                            {c.label}
                          </p>
                          <p className="text-2xl font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                            {c.value}
                          </p>
                        </div>
                        <div
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900",
                            c.accent
                          )}
                        >
                          <CIcon className="h-5 w-5" />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Painel de Filtros */}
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
                            value={cliSearch}
                            onChange={(e) => setCliSearch(e.target.value)}
                            placeholder="Buscar por protocolo, título, cidade..."
                            className="pl-8 h-8 text-xs"
                          />
                        </div>

                        {temFiltrosAtivos && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setCliSearch("");
                              setCliFiltroTime("");
                              setCliFiltroCategoria("");
                              setCliFiltroStatus("");
                              setCliFiltroPeriodo("");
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-zinc-500">Time</Label>
                        <SearchableSelect
                          value={cliFiltroTime}
                          onValueChange={(val) => setCliFiltroTime(val || "")}
                          options={opcoesTimesFiltro}
                          placeholder="Todos os times..."
                          searchPlaceholder="Buscar time..."
                          clearOptionLabel="Todos os times"
                          clearOptionValue=""
                          allowClear
                          icon={Users}
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-zinc-500">
                          Tipo de Solicitação
                        </Label>
                        <SearchableSelect
                          value={cliFiltroCategoria}
                          onValueChange={(val) =>
                            setCliFiltroCategoria(val || "")
                          }
                          options={opcoesTiposFiltro}
                          placeholder="Todos os tipos..."
                          searchPlaceholder="Buscar tipo..."
                          clearOptionLabel="Todos os tipos"
                          clearOptionValue=""
                          allowClear
                          icon={ClipboardList}
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-zinc-500">Status</Label>
                        <SearchableSelect
                          value={cliFiltroStatus}
                          onValueChange={(val) => setCliFiltroStatus(val || "")}
                          options={STATUS_FILTRO_OPTIONS}
                          placeholder="Todos os status..."
                          searchPlaceholder="Buscar status..."
                          clearOptionLabel="Todos os status"
                          clearOptionValue=""
                          allowClear
                          icon={CheckCircle2}
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-zinc-500">
                          Período
                        </Label>
                        <SearchableSelect
                          value={cliFiltroPeriodo}
                          onValueChange={(val) => setCliFiltroPeriodo(val || "")}
                          options={PERIODO_FILTRO_OPTIONS.filter(
                            (o) => o.value !== ""
                          )}
                          placeholder="Todo o período..."
                          searchPlaceholder="Buscar período..."
                          clearOptionLabel="Todo o período"
                          clearOptionValue=""
                          allowClear
                          icon={Calendar}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Tabela de Solicitações em Tempo Real */}
                <Card
                  data-tour="tk-cli-table"
                  className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm"
                >
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          Solicitações
                        </span>
                        <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                          Clique em um ticket para abrir os detalhes e o chat em tempo real
                        </span>
                      </div>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Encontradas: <strong>{cliFilteredTickets.length}</strong>
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-0">
                    {cliFilteredTickets.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800 px-4">
                        <Ticket className="h-8 w-8 text-zinc-400 mb-2" />
                        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                          Nenhuma solicitação encontrada
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
                          Ajuste os filtros ou abra uma nova solicitação.
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-x-auto">
                        <Table>
                          <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                            <TableRow>
                              <TableHead className="whitespace-nowrap">
                                Protocolo
                              </TableHead>
                              <TableHead className="whitespace-nowrap">
                                Solicitação
                              </TableHead>
                              <TableHead className="whitespace-nowrap">
                                Time
                              </TableHead>
                              <TableHead className="whitespace-nowrap">
                                Localidade
                              </TableHead>
                              <TableHead className="whitespace-nowrap">
                                Atendimento
                              </TableHead>
                              <TableHead className="whitespace-nowrap">
                                Abertura
                              </TableHead>
                              <TableHead className="whitespace-nowrap">
                                Última Atualização
                              </TableHead>
                              <TableHead className="whitespace-nowrap">
                                Status
                              </TableHead>
                              <TableHead className="text-right whitespace-nowrap">
                                Tratativa
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {cliFilteredTickets.map((ticket) => {
                              const derived = deriveClientStatusFields(ticket);
                              const anexosCount = ticket.anexos?.length || 0;
                              return (
                                <TableRow
                                  key={ticket.id}
                                  onClick={() => {
                                    setCliActiveTicketId(ticket.id);
                                    setCliViewMode("detail");
                                  }}
                                  className="cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60 transition-colors"
                                >
                                  <TableCell className="align-middle whitespace-nowrap">
                                    <div className="space-y-0.5">
                                      <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 block">
                                        {ticket.protocolo}
                                      </span>
                                      {anexosCount > 0 && (
                                        <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                                          <Paperclip className="h-2.5 w-2.5" />
                                          {anexosCount} anexo(s)
                                        </span>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell className="align-middle">
                                    <div className="space-y-0.5 max-w-xs">
                                      <p className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                        {ticket.titulo}
                                      </p>
                                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                        {ticket.solicitacaoNome}
                                        {ticket.criadoPorNome
                                          ? ` • Por ${ticket.criadoPorNome}`
                                          : ""}
                                      </p>
                                    </div>
                                  </TableCell>
                                  <TableCell className="align-middle whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                      <Users className="h-3 w-3 text-zinc-400" />
                                      {ticket.timeCliente}
                                    </span>
                                  </TableCell>
                                  <TableCell className="align-middle whitespace-nowrap text-xs text-zinc-700 dark:text-zinc-300">
                                    {ticket.cidadeUf && ticket.cidadeUf !== "-" ? (
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="h-3 w-3 text-zinc-400 shrink-0" />
                                        {ticket.cidadeUf}
                                      </span>
                                    ) : (
                                      "-"
                                    )}
                                  </TableCell>
                                  <TableCell className="align-middle whitespace-nowrap text-xs">
                                    {ticket.tratadoPorNome ? (
                                      <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
                                        <UserCheck className="h-3 w-3 text-emerald-500 shrink-0" />
                                        {ticket.tratadoPorNome}
                                      </span>
                                    ) : (
                                      <span className="text-zinc-400 text-[11px]">
                                        Aguardando
                                      </span>
                                    )}
                                  </TableCell>
                                  <TableCell className="align-middle whitespace-nowrap text-[11px] text-zinc-500">
                                    {formatDateTimeBr(ticket.dataAbertura)}
                                  </TableCell>
                                  <TableCell className="align-middle whitespace-nowrap text-[11px] text-zinc-500">
                                    {formatDateTimeBr(ticket.ultimaAtualizacao)}
                                  </TableCell>
                                  <TableCell className="align-middle whitespace-nowrap">
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                                        derived.badgeClass
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          "h-1.5 w-1.5 rounded-full",
                                          derived.dotClass || "bg-current"
                                        )}
                                      />
                                      {derived.statusLabel}
                                    </span>
                                  </TableCell>
                                  <TableCell className="align-middle text-right whitespace-nowrap">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-2.5 text-xs"
                                    >
                                      <Eye className="h-3.5 w-3.5 mr-1" />
                                      Visualizar
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            ) : (
              cliActiveTicket &&
              cliActiveDerived && (
                /* ════════════════════════════════════════════════════════
                   SALA DO TICKET (clientes-aesir/components/tickets/cliente-ticket-chat-view.jsx)
                ════════════════════════════════════════════════════════ */
                <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100vh-220px)] lg:min-h-[600px]">
                  {/* Coluna Esquerda: Identificação, Cancelamento, Marcos e Dados Enviados */}
                  <div className="w-full lg:w-[410px] xl:w-[440px] lg:shrink-0 flex flex-col gap-3 min-h-0 lg:overflow-y-auto pr-1">
                    {/* Barra Superior */}
                    <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setCliViewMode("list")}
                          className="h-8 px-2 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                          Voltar
                        </Button>

                        <span className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          <Ticket className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          {cliActiveTicket.protocolo}
                        </span>
                      </div>

                      {marcosDoTicket.length > 0 && (
                        <Button
                          type="button"
                          variant={marcosOpen ? "default" : "outline"}
                          size="sm"
                          onClick={() => setMarcosOpen((prev) => !prev)}
                          className={
                            marcosOpen
                              ? "h-8 px-2.5 bg-emerald-500/20 border border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-semibold text-xs hover:bg-emerald-500/30"
                              : "h-8 px-2.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200 hover:border-emerald-500/40 text-xs"
                          }
                        >
                          <Bookmark className="h-3.5 w-3.5 mr-1 text-emerald-500" />
                          Marcos ({marcosDoTicket.length})
                        </Button>
                      )}
                    </div>

                    {/* Card Principal do Chamado */}
                    <div
                      data-tour="tk-cli-stepper"
                      className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 p-4 space-y-3 shadow-xs shrink-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 px-2 py-0.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                cliActiveTicket.clienteCor || "#3b82f6",
                            }}
                          />
                          <span>
                            {cliActiveTicket.clienteNome}
                            {cliActiveTicket.timeCliente
                              ? ` (${cliActiveTicket.timeCliente})`
                              : ""}
                          </span>
                        </span>

                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Atualizado:{" "}
                          <strong className="text-zinc-800 dark:text-zinc-200">
                            {formatDateTimeBr(
                              cliActiveTicket.ultimaAtualizacao
                            )}
                          </strong>
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug">
                          {cliActiveTicket.titulo}
                        </h2>
                        {cliActiveTicket.cidadeUf &&
                          cliActiveTicket.cidadeUf !== "-" && (
                            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <MapPin className="h-3 w-3 shrink-0 text-zinc-400" />
                              <span>{cliActiveTicket.cidadeUf}</span>
                            </div>
                          )}
                      </div>

                      {/* Grade 2x2 espelhada de cliente-ticket-chat-view.jsx */}
                      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800">
                        <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                            <Tag className="w-3 h-3 text-emerald-500 shrink-0" />
                            Categoria
                          </span>
                          <p className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                            {cliActiveTicket.categoria ||
                              cliActiveTicket.solicitacaoNome}
                          </p>
                        </div>

                        <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                            <Clock className="w-3 h-3 text-emerald-500 shrink-0" />
                            Abertura
                          </span>
                          <p className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                            {formatDateTimeBr(cliActiveTicket.dataAbertura)}
                          </p>
                        </div>

                        <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-1">
                            <AlertCircle className="w-3 h-3 text-emerald-500 shrink-0" />
                            Status atual
                          </span>
                          <span
                            className={cn(
                              "inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                              cliActiveDerived.badgeClass
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 shrink-0 rounded-full",
                                cliActiveDerived.dotClass || "bg-current"
                              )}
                            />
                            <span className="truncate">
                              {cliActiveDerived.statusLabel}
                            </span>
                          </span>
                        </div>

                        <div className="bg-zinc-50/70 dark:bg-zinc-950/60 px-2.5 py-2">
                          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                            <User className="w-3 h-3 text-emerald-500 shrink-0" />
                            Solicitante
                          </span>
                          <p className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                            {cliActiveTicket.criadoPorNome || "Solicitante"}
                          </p>
                        </div>
                      </div>

                      {cliActiveDerived.podeCancelar ? (
                        <div className="pt-2 flex items-center justify-between gap-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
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
                      ) : cliActiveDerived.isCancelado ? (
                        <div className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                          <Ban className="h-3.5 w-3.5 shrink-0" />
                          <span className="font-medium">
                            Esta solicitação está cancelada.
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {/* Painel Retrátil: Marcos do Atendimento (somente leitura) */}
                    <AnimatePresence>
                      {marcosOpen && marcosDoTicket.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{ duration: 0.2 }}
                          className="flex flex-col rounded-2xl border border-emerald-500/30 dark:border-emerald-500/25 bg-white dark:bg-zinc-900/70 p-3.5 lg:max-h-[250px] min-h-0 overflow-hidden shrink-0"
                        >
                          <div className="flex items-center justify-between mb-2.5 shrink-0">
                            <h3 className="text-sm font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-2">
                              <Bookmark className="w-4 h-4 text-emerald-500" />
                              Marcos do atendimento ({marcosDoTicket.length})
                            </h3>
                            <button
                              type="button"
                              onClick={() => setMarcosOpen(false)}
                              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5">
                            <div
                              onClick={() =>
                                chatScrollRef.current?.scrollTo({
                                  top: 0,
                                  behavior: "smooth",
                                })
                              }
                              className="relative pl-4 border-l border-zinc-300 dark:border-zinc-800 pb-1 cursor-pointer hover:border-emerald-400 transition-colors"
                            >
                              <div className="absolute w-2 h-2 bg-emerald-400 rounded-full -left-[4.5px] top-1.5 ring-4 ring-white dark:ring-zinc-900" />
                              <p className="text-[11px] text-zinc-500 mb-1">
                                {formatDateTimeBr(cliActiveTicket.dataAbertura)}
                              </p>
                              <div className="bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2 flex items-center gap-2">
                                <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                <p className="text-xs font-medium">
                                  Abertura da solicitação
                                </p>
                              </div>
                            </div>

                            {marcosDoTicket.map((cp, idx) => {
                              const cfg = getMarcoColorConfig(cp.marco.cor);
                              return (
                                <div
                                  key={cp.id}
                                  onClick={() => {
                                    const el = document.getElementById(
                                      `cli-msg-${cp.id}`
                                    );
                                    el?.scrollIntoView({
                                      behavior: "smooth",
                                      block: "center",
                                    });
                                  }}
                                  className="relative pl-4 border-l border-zinc-300 dark:border-zinc-800 pb-1 cursor-pointer hover:border-emerald-400 transition-colors"
                                >
                                  <div
                                    className={cn(
                                      "absolute w-2 h-2 rounded-full -left-[4.5px] top-1.5 ring-4 ring-white dark:ring-zinc-900",
                                      cfg.dotClass
                                    )}
                                  />
                                  <p className="text-[11px] text-zinc-500 mb-1">
                                    {formatDateTimeBr(cp.criadoEm)}
                                  </p>
                                  <div className="bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2.5 space-y-1">
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                        cfg.badgeClass
                                      )}
                                    >
                                      #{idx + 1} &bull; {cp.marco.titulo}
                                    </span>
                                    {cp.texto && (
                                      <p className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2">
                                        {cp.texto}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Card Retrátil: Dados e Anexos Enviados */}
                    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/50 flex flex-col overflow-hidden shadow-xs shrink-0">
                      <div className="px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-4 w-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                              Dados e Anexos Enviados
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {cliActiveTicket.respostas?.length || 0} campo(s)
                              &bull; {cliActiveTicket.anexos?.length || 0}{" "}
                              anexo(s)
                            </p>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setDadosExpandidos((prev) => !prev)}
                          className="h-7 px-2 text-xs text-zinc-500 shrink-0"
                        >
                          {dadosExpandidos ? (
                            <>
                              Recolher <ChevronUp className="h-3.5 w-3.5 ml-1" />
                            </>
                          ) : (
                            <>
                              Expandir{" "}
                              <ChevronDown className="h-3.5 w-3.5 ml-1" />
                            </>
                          )}
                        </Button>
                      </div>

                      {dadosExpandidos && (
                        <div className="p-4 space-y-3 text-xs">
                          {(cliActiveTicket.respostas || []).map((r, idx) => (
                            <div
                              key={r.id || idx}
                              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-2.5 space-y-0.5"
                            >
                              <p className="text-[11px] font-semibold text-zinc-500">
                                {r.titulo || r.pergunta}
                              </p>
                              <p className="text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words">
                                {r.resposta || "-"}
                              </p>
                            </div>
                          ))}

                          {(cliActiveTicket.anexos || []).length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <p className="text-[11px] font-semibold text-zinc-500">
                                Anexos ({cliActiveTicket.anexos.length})
                              </p>
                              {cliActiveTicket.anexos.map((a) => (
                                <div
                                  key={a.id}
                                  className="flex items-center justify-between rounded-lg border border-zinc-200 dark:border-zinc-800 px-2.5 py-2"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FileText className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                    <span className="font-medium truncate">
                                      {a.nome}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-zinc-500 shrink-0">
                                    {formatFileSize(a.tamanho)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Coluna Direita: Chat de Tratativas em Tempo Real */}
                  <div
                    data-tour="tk-cli-chat"
                    className="flex-1 min-h-0 flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-950 shadow-xs overflow-hidden"
                  >
                    {/* Header do Chat + Status Atual Somente Leitura */}
                    <div className="shrink-0 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/70 space-y-2.5">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                            <MessageSquare className="w-4 h-4 text-emerald-500" />
                            Chat de Tratativas
                          </span>

                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            <Radio className="h-3 w-3 animate-pulse text-emerald-500" />
                            Tempo Real
                          </span>
                        </div>

                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium",
                            cliActiveTicket.tratadoPorNome
                              ? "border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-950/60 text-zinc-800 dark:text-zinc-200"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          )}
                        >
                          <UserCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Analista:
                          </span>
                          <span className="font-semibold">
                            {cliActiveTicket.tratadoPorNome ||
                              "Aguardando atendimento"}
                          </span>
                        </span>
                      </div>

                      <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Status atual:
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold",
                              cliActiveDerived.badgeClass
                            )}
                          >
                            {cliActiveDerived.isCancelado ? (
                              <Ban className="h-3.5 w-3.5 shrink-0" />
                            ) : cliActiveDerived.isSuspenso ? (
                              <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                            ) : cliActiveDerived.statusCliente === "concluído" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <span
                                className={cn(
                                  "h-2 w-2 rounded-full shrink-0",
                                  cliActiveDerived.dotClass || "bg-current"
                                )}
                              />
                            )}
                            <span>{cliActiveDerived.statusLabel}</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[10px] text-zinc-500 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-blue-500" />
                            Time Interno (esq.)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            Time do Cliente (dir.)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Área Rolável de Mensagens (Esquerda = Time Interno, Direita = Time do Cliente) */}
                    <div
                      ref={chatScrollRef}
                      className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 bg-zinc-50/70 dark:bg-zinc-950/60"
                    >
                      {cliActiveTicket.checkpoints.map((cp, cpIdx) => {
                        const prevCp =
                          cpIdx > 0 ? cliActiveTicket.checkpoints[cpIdx - 1] : null;
                        const isClientTeam =
                          cp.autorOrigem === "cliente" ||
                          cp.autorRole === "cliente";
                        const isMine =
                          isClientTeam &&
                          Boolean(mockState.usuarioClienteAtual?.uid) &&
                          cp.autorUid === mockState.usuarioClienteAtual.uid;
                        const showDaySep =
                          !prevCp ||
                          getDayKey(prevCp.criadoEm) !== getDayKey(cp.criadoEm);
                        const prevIsClientTeam = prevCp
                          ? prevCp.autorOrigem === "cliente" ||
                            prevCp.autorRole === "cliente"
                          : null;
                        const sameAuthorAsPrev =
                          Boolean(prevCp) &&
                          !showDaySep &&
                          prevIsClientTeam === isClientTeam &&
                          (prevCp.autorUid || prevCp.autorNome) ===
                            (cp.autorUid || cp.autorNome) &&
                          new Date(cp.criadoEm).getTime() -
                            new Date(prevCp.criadoEm).getTime() <
                            5 * 60 * 1000;
                        const showHeader = !sameAuthorAsPrev;
                        const marcoCfg = cp.marco
                          ? getMarcoColorConfig(cp.marco.cor)
                          : null;

                        return (
                          <React.Fragment key={cp.id}>
                            {showDaySep && (
                              <div className="flex items-center gap-2 py-2 first:pt-0">
                                <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                                <span className="rounded-full border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-zinc-500 dark:text-zinc-400">
                                  {formatDayLabel(cp.criadoEm, anchorNowMs)}
                                </span>
                                <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                              </div>
                            )}

                            <div
                              id={`cli-msg-${cp.id}`}
                              className={cn(
                                "flex w-full items-end gap-2",
                                isClientTeam ? "justify-end" : "justify-start",
                                sameAuthorAsPrev ? "mt-1" : "mt-3.5 first:mt-0"
                              )}
                            >
                              {!isClientTeam && (
                                showHeader ? (
                                  <div
                                    className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border border-blue-500/35 bg-blue-500/15 text-[10px] font-bold text-blue-700 dark:text-blue-300"
                                    title={cp.autorNome}
                                  >
                                    {getInitials(cp.autorNome)}
                                  </div>
                                ) : (
                                  <div className="w-7 sm:w-8 shrink-0" aria-hidden="true" />
                                )
                              )}

                              <div
                                className={cn(
                                  "group relative w-fit min-w-[190px] max-w-[85%] sm:max-w-[76%] rounded-2xl border px-3.5 py-2.5 shadow-2xs transition-colors",
                                  isClientTeam
                                    ? cn(
                                        "border-emerald-500/30 bg-emerald-500/[0.09] dark:border-emerald-500/35 dark:bg-emerald-600/20",
                                        showHeader && "rounded-tr-xs"
                                      )
                                    : cn(
                                        "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900",
                                        showHeader && "rounded-tl-xs"
                                      )
                                )}
                              >
                                {showHeader && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                      <span
                                        className={cn(
                                          "text-xs font-bold truncate",
                                          isClientTeam
                                            ? "text-emerald-700 dark:text-emerald-300"
                                            : "text-blue-700 dark:text-blue-300"
                                        )}
                                      >
                                        {cp.autorNome}
                                      </span>
                                      <span
                                        className={cn(
                                          "text-[10px] rounded-full border px-1.5 py-0 font-medium shrink-0",
                                          isClientTeam
                                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                            : "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                                        )}
                                      >
                                        {isClientTeam
                                          ? isMine
                                            ? "Você • Cliente"
                                            : `Cliente • ${cp.autorTimeCliente || "Equipe"}`
                                          : cp.autorRoleLabel || "Time Interno • Odeen"}
                                      </span>
                                    </div>
                                  </div>
                                )}

                                {cp.replyTo && (
                                  <div
                                    onClick={() =>
                                      document
                                        .getElementById(`cli-msg-${cp.replyTo.id}`)
                                        ?.scrollIntoView({
                                          behavior: "smooth",
                                          block: "center",
                                        })
                                    }
                                    className="mb-1.5 rounded-lg border-l-2 border-emerald-500 bg-black/5 dark:bg-black/30 px-2.5 py-1.5 text-[11px] cursor-pointer hover:bg-black/10 dark:hover:bg-black/40 transition-colors"
                                  >
                                    <span className="font-semibold block text-emerald-700 dark:text-emerald-300">
                                      Em resposta a {cp.replyTo.autorNome}
                                    </span>
                                    <span className="text-zinc-600 dark:text-zinc-400 line-clamp-1">
                                      {cp.replyTo.texto}
                                    </span>
                                  </div>
                                )}

                                {cp.marco && marcoCfg && (
                                  <div className="mb-1.5">
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                        marcoCfg.badgeClass
                                      )}
                                    >
                                      <Bookmark className="h-2.5 w-2.5" />
                                      Marco: {cp.marco.titulo}
                                    </span>
                                  </div>
                                )}

                                {cp.texto && (
                                  <p className="text-xs sm:text-[13px] leading-relaxed text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words">
                                    {cp.texto}
                                  </p>
                                )}

                                {(cp.arquivos || []).length > 0 && (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {cp.arquivos.map((arq) => (
                                      <span
                                        key={arq.id}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white/90 dark:bg-zinc-950/70 px-2.5 py-1 text-[11px]"
                                      >
                                        <FileText className="h-3 w-3 text-emerald-500 shrink-0" />
                                        <span className="font-medium truncate max-w-[180px]">
                                          {arq.nome}
                                        </span>
                                        <span className="text-zinc-400 shrink-0">
                                          ({formatFileSize(arq.tamanho)})
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="mt-1 flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCliReplyTo({
                                        id: cp.id,
                                        autorNome: cp.autorNome,
                                        texto: cp.texto || "[Mídia anexada]",
                                      })
                                    }
                                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer transition-opacity"
                                    title="Responder mensagem"
                                  >
                                    <Reply className="h-3 w-3" />
                                  </button>
                                  {cp.texto && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopyText(cp)}
                                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer transition-opacity"
                                      title="Copiar texto"
                                    >
                                      {copiedId === cp.id ? (
                                        <Check className="h-3 w-3 text-emerald-500" />
                                      ) : (
                                        <Copy className="h-3 w-3" />
                                      )}
                                    </button>
                                  )}
                                  <span className="text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                    {formatTimeBr(cp.criadoEm)}
                                  </span>
                                  {isClientTeam && (
                                    <CheckCheck className="h-3 w-3 text-emerald-500 shrink-0" />
                                  )}
                                </div>
                              </div>

                              {isClientTeam && (
                                showHeader ? (
                                  <div
                                    className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/20 text-[10px] font-bold text-emerald-800 dark:text-emerald-200"
                                    title={cp.autorNome}
                                  >
                                    {getInitials(cp.autorNome)}
                                  </div>
                                ) : (
                                  <div className="w-7 sm:w-8 shrink-0" aria-hidden="true" />
                                )
                              )}
                            </div>
                          </React.Fragment>
                        );
                      })}

                      {typingTicketId === cliActiveTicket.id && (
                        <div className="flex w-full items-end gap-2 justify-start mt-3.5">
                          <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border border-blue-500/35 bg-blue-500/15 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                            {getInitials(
                              cliActiveTicket.tratadoPorNome ||
                                mockState.usuarioInternoAtual.nome
                            )}
                          </div>
                          <div className="rounded-2xl rounded-tl-xs border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 shadow-2xs flex items-center gap-2">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                              {cliActiveTicket.tratadoPorNome ||
                                mockState.usuarioInternoAtual.nome}{" "}
                              está digitando
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0ms]" />
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:150ms]" />
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:300ms]" />
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Rodapé / Compositor de Mensagem (bloqueado se cancelado/concluído) */}
                    {cliActiveDerived.isCancelado ||
                    cliActiveDerived.statusCliente === "concluído" ? (
                      <div className="shrink-0 px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 flex items-center gap-2 text-xs text-zinc-500">
                        <UserX className="h-4 w-4 shrink-0" />
                        <span>
                          Este atendimento foi encerrado (
                          {cliActiveDerived.statusLabel}). O histórico completo permanece disponível para consulta.
                        </span>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleSendClienteMessage}
                        className="shrink-0 p-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-2"
                      >
                        {cliReplyTo && (
                          <div className="flex items-center justify-between rounded-lg bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5 text-xs">
                            <span className="truncate">
                              Respondendo a{" "}
                              <strong>{cliReplyTo.autorNome}</strong>:{" "}
                              {cliReplyTo.texto}
                            </span>
                            <button
                              type="button"
                              onClick={() => setCliReplyTo(null)}
                              className="cursor-pointer ml-2"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        {cliChatFiles.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {cliChatFiles.map((f, idx) => (
                              <span
                                key={`${f.name}-${idx}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1 text-xs"
                              >
                                <Paperclip className="h-3 w-3 text-emerald-500" />
                                <span className="truncate max-w-[160px]">
                                  {f.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCliChatFiles((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
                                  }
                                  className="text-zinc-400 hover:text-red-500 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        <input
                          ref={chatFileInputRef}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            setCliChatFiles((prev) => [
                              ...prev,
                              ...files.map((f) => ({
                                name: f.name,
                                size: f.size || 32768,
                              })),
                            ]);
                            e.target.value = "";
                          }}
                        />

                        <div className="flex items-end gap-2">
                          <div className="flex-1 flex items-end gap-1.5 rounded-2xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950/70 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-emerald-500/30">
                            <button
                              type="button"
                              onClick={() => chatFileInputRef.current?.click()}
                              title="Anexar arquivos"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <Paperclip className="h-4 w-4" />
                            </button>
                            <textarea
                              rows={1}
                              value={cliChatInput}
                              onChange={(e) => setCliChatInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                  e.preventDefault();
                                  handleSendClienteMessage();
                                }
                              }}
                              placeholder="Digite uma mensagem para a equipe de atendimento..."
                              className="w-full max-h-28 min-h-[32px] resize-none bg-transparent px-1 py-1 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none leading-snug"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={
                              !cliChatInput.trim() && cliChatFiles.length === 0
                            }
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition disabled:opacity-50 cursor-pointer"
                            title="Enviar mensagem"
                          >
                            <Send className="h-4 w-4 translate-x-0.5" />
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de Confirmação de Cancelamento (espelhado de cliente-ticket-chat-view.jsx) */}
      <AnimatePresence>
        {cancelModalOpen && cliActiveTicket && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCancelModalOpen(false)}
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
                      {cliActiveTicket.protocolo}
                    </strong>{" "}
                    será encerrada com status <strong>Cancelado</strong>.
                  </p>
                </div>
              </div>

              <form onSubmit={handleConfirmCancelTicket} className="space-y-4">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="motivo-cancelamento-cliente"
                    className="text-xs font-semibold"
                  >
                    Motivo do cancelamento (opcional)
                  </Label>
                  <textarea
                    id="motivo-cancelamento-cliente"
                    rows={3}
                    maxLength={1000}
                    value={motivoCancelamento}
                    onChange={(e) => setMotivoCancelamento(e.target.value)}
                    placeholder="Informe brevemente o motivo caso queira registrar para a equipe..."
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCancelModalOpen(false)}
                  >
                    Voltar
                  </Button>
                  <Button type="submit" variant="destructive" size="sm">
                    <Ban className="h-3.5 w-3.5 mr-1.5" />
                    Confirmar Cancelamento
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
