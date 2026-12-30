"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  SquareKanban,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Clock,
  CheckCircle2,
  Eye,
  Wrench,
  Sparkles,
  GripVertical,
  ArrowRight,
  MessageSquare,
  User,
  Calendar,
  Bug,
  Lightbulb,
  Rocket,
  Layers,
  Check,
  X,
  Pencil,
  Trash2,
  Send,
  UserCheck,
  ShieldAlert,
  Flame,
  Flag,
  Inbox,
  LayoutGrid,
  FlaskConical,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Building2,
  Landmark,
  Link2,
  ExternalLink,
  Copy,
  Ban,
  Globe,
  CloudOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const COLUNAS_KANBAN = [
  {
    id: "pendentes",
    titulo: "Pendentes",
    subtitulo: "Aguardando avaliação e aprovação",
    icone: Clock,
    dotClass: "bg-amber-500",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400",
    headerBorderClass: "border-t-amber-500",
    dropHighlightClass:
      "border-amber-500/70 bg-amber-500/5 ring-2 ring-amber-500/25 dark:border-amber-400/60 dark:bg-amber-500/10",
    iconBoxClass:
      "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  },
  {
    id: "aprovadas",
    titulo: "Aprovadas",
    subtitulo: "Prontas para início do desenvolvimento",
    icone: Sparkles,
    dotClass: "bg-sky-500",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400",
    headerBorderClass: "border-t-sky-500",
    dropHighlightClass:
      "border-sky-500/70 bg-sky-500/5 ring-2 ring-sky-500/25 dark:border-sky-400/60 dark:bg-sky-500/10",
    iconBoxClass:
      "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
  },
  {
    id: "em_andamento",
    titulo: "Em Andamento",
    subtitulo: "Em tratativa pela equipe técnica",
    icone: Wrench,
    dotClass: "bg-indigo-500",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-400",
    headerBorderClass: "border-t-indigo-500",
    dropHighlightClass:
      "border-indigo-500/70 bg-indigo-500/5 ring-2 ring-indigo-500/25 dark:border-indigo-400/60 dark:bg-indigo-500/10",
    iconBoxClass:
      "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-400",
  },
  {
    id: "em_revisao",
    titulo: "Em Revisão",
    subtitulo: "Disponível em homologação para testes",
    icone: Eye,
    dotClass: "bg-purple-500",
    badgeClass:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-400",
    headerBorderClass: "border-t-purple-500",
    dropHighlightClass:
      "border-purple-500/70 bg-purple-500/5 ring-2 ring-purple-500/25 dark:border-purple-400/60 dark:bg-purple-500/10",
    iconBoxClass:
      "bg-purple-500/10 text-purple-700 dark:bg-purple-500/15 dark:text-purple-400",
  },
  {
    id: "concluidas",
    titulo: "Concluídas",
    subtitulo: "Entregues e finalizadas",
    icone: CheckCircle2,
    dotClass: "bg-emerald-500",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400",
    headerBorderClass: "border-t-emerald-500",
    dropHighlightClass:
      "border-emerald-500/70 bg-emerald-500/5 ring-2 ring-emerald-500/25 dark:border-emerald-400/60 dark:bg-emerald-500/10",
    iconBoxClass:
      "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
];

const COLUNAS_MAP = Object.fromEntries(COLUNAS_KANBAN.map((c) => [c.id, c]));

const PRIORIDADES = [
  {
    value: "baixa",
    label: "Baixa",
    icone: Flag,
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/90 dark:text-zinc-300",
  },
  {
    value: "media",
    label: "Média",
    icone: Flag,
    badgeClass:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400",
  },
  {
    value: "alta",
    label: "Alta",
    icone: Flame,
    badgeClass:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-400",
  },
  {
    value: "urgente",
    label: "Urgente",
    icone: Flame,
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400",
  },
];

const PRIORIDADES_MAP = Object.fromEntries(PRIORIDADES.map((p) => [p.value, p]));

const TIPOS_DEMANDA = [
  {
    value: "nova_funcionalidade",
    label: "Nova Funcionalidade",
    descricao: "Criação de novo recurso, tela ou fluxo no sistema",
    icone: Rocket,
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  {
    value: "melhoria",
    label: "Melhoria",
    descricao: "Evolução ou otimização de uma funcionalidade existente",
    icone: Lightbulb,
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400",
  },
  {
    value: "correcao_bug",
    label: "Correção de Bug",
    descricao: "Falha, erro inesperado ou comportamento incorreto",
    icone: Bug,
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400",
  },
  {
    value: "ajuste_layout",
    label: "Interface / Layout",
    descricao: "Ajustes visuais, usabilidade, responsividade ou temas",
    icone: LayoutGrid,
    badgeClass:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-400",
  },
  {
    value: "integracao_automacao",
    label: "Integração / Automação",
    descricao: "Webhooks, fluxos automatizados, APIs ou relatórios externos",
    icone: Layers,
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400",
  },
];

const TIPOS_DEMANDA_MAP = Object.fromEntries(
  TIPOS_DEMANDA.map((t) => [t.value, t])
);

const OPCOES_MODULOS = [
  { value: "Geral / Plataforma", label: "Geral / Plataforma" },
  { value: "Gerência", label: "Gerência" },
  { value: "Telecomunicações", label: "Telecomunicações" },
  { value: "Sindicâncias", label: "Sindicâncias" },
  { value: "Escalas", label: "Escalas" },
  { value: "Recrutamento", label: "Recrutamento" },
  { value: "Tickets", label: "Tickets" },
  { value: "RH", label: "RH" },
  { value: "Webmonitoramento", label: "Webmonitoramento" },
  { value: "Portal do Cliente", label: "Portal do Cliente" },
  { value: "Planner", label: "Planner" },
  { value: "Outro", label: "Outro" },
];

const SUGESTOES_MENSAGEM_POR_ETAPA = {
  aprovadas: [
    "Sua demanda foi aprovada e adicionada à fila de desenvolvimento.",
    "Demanda validada e priorizada para as próximas entregas.",
  ],
  em_andamento: [
    "Iniciamos o desenvolvimento desta demanda.",
    "Estamos atuando na implementação e ajustes solicitados.",
  ],
  em_revisao: [
    "Funcionalidade disponível em homologação para testes.",
    "Desenvolvimento finalizado! A demanda está disponível em homologação para validação.",
  ],
  concluidas: [
    "Sua demanda foi concluída e já está disponível no sistema!",
    "Entrega finalizada e publicada em produção. Obrigado pela contribuição!",
  ],
  pendentes: [
    "A demanda retornou para avaliação complementar de escopo.",
  ],
};

function canMoveFromTo(statusOrigem, statusDestino, permissoes, demanda = null) {
  if (!statusOrigem || !statusDestino || statusOrigem === statusDestino) {
    return false;
  }

  if (statusOrigem === "concluidas") {
    return false;
  }

  if (statusDestino === "concluidas" && demanda?.revisaoAprovada === false) {
    return false;
  }

  if (statusOrigem === "pendentes") {
    if (statusDestino === "aprovadas") {
      return Boolean(permissoes.podeAprovar);
    }
    return Boolean(permissoes.podeAprovar && permissoes.podeDesenvolver);
  }

  if (statusDestino === "pendentes") {
    if (!permissoes.podeAprovar) return false;
    if (statusOrigem !== "aprovadas" && !permissoes.podeDesenvolver) {
      return false;
    }
    return true;
  }

  return Boolean(permissoes.podeDesenvolver);
}

function canCardBeDragged(demanda, permissoes) {
  if (!demanda) return false;
  return COLUNAS_KANBAN.some((col) =>
    canMoveFromTo(demanda.status, col.id, permissoes, demanda)
  );
}

function canReviewHomologacao(demanda, permissoes, usuarioAtual) {
  if (!demanda || demanda.status !== "em_revisao") return false;
  const isSolicitante =
    Boolean(usuarioAtual?.uid) && demanda.solicitanteUid === usuarioAtual.uid;
  return Boolean(isSolicitante || permissoes?.podeAprovar);
}

function canResendToForum(demanda, permissoes, usuarioAtual) {
  if (!demanda) return false;
  if (demanda.forum?.statusEnvio === "enviado") return false;
  const isSolicitante =
    Boolean(usuarioAtual?.uid) &&
    demanda.solicitanteUid === usuarioAtual.uid &&
    Boolean(permissoes?.podeSolicitar);
  return Boolean(
    isSolicitante || permissoes?.podeAprovar || permissoes?.podeDesenvolver
  );
}

const FORUM_EVENTO_BADGE = {
  virou_demanda: {
    label: "Virou demanda",
    badgeClass:
      "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-300",
  },
  recusada: {
    label: "Recusada no Fórum",
    badgeClass:
      "border-red-500/40 bg-red-500/10 text-red-700 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-300",
  },
  duplicada: {
    label: "Duplicada no Fórum",
    badgeClass:
      "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-300",
  },
  entregue: {
    label: "Entregue no Fórum",
    badgeClass:
      "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  nao_vai_seguir: {
    label: "Não vai seguir",
    badgeClass:
      "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-300",
  },
};

function getForumBadgeInfo(forum) {
  if (!forum) return null;

  const evento = forum.ultimoEvento;
  if (evento && FORUM_EVENTO_BADGE[evento]) {
    const base = FORUM_EVENTO_BADGE[evento];
    let text = base.label;
    if (evento === "virou_demanda" && forum.demandaNumero !== null) {
      text = `Fórum • Demanda #${forum.demandaNumero}`;
    } else if (evento === "entregue" && forum.demandaNumero !== null) {
      text = `Fórum • Entregue #${forum.demandaNumero}`;
    } else if (evento === "duplicada" && forum.demandaNumero !== null) {
      text = `Fórum • Duplicada (#${forum.demandaNumero})`;
    } else if (evento === "recusada") {
      text = "Fórum • Recusada";
    } else if (evento === "nao_vai_seguir") {
      text =
        forum.demandaNumero !== null
          ? `Fórum • Não vai seguir (#${forum.demandaNumero})`
          : "Fórum • Não vai seguir";
    }
    return {
      text,
      badgeClass: base.badgeClass,
      isError: evento === "recusada" || evento === "nao_vai_seguir",
    };
  }

  if (forum.statusEnvio === "enviado") {
    return {
      text:
        forum.entradaNumero !== null
          ? `Fórum • Entrada #${forum.entradaNumero}`
          : "Fórum • Enviada",
      badgeClass:
        "border-zinc-300 bg-zinc-100/90 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300",
      isError: false,
    };
  }

  if (
    [
      "aguardando_reenvio",
      "erro_autenticacao",
      "erro_validacao",
      "erro_tamanho",
      "erro_formato",
      "erro_configuracao",
    ].includes(forum.statusEnvio)
  ) {
    return {
      text: "Fórum • Reenvio pendente",
      badgeClass:
        "border-orange-500/40 bg-orange-500/10 text-orange-700 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300",
      isError: true,
    };
  }

  if (forum.statusEnvio === "nao_configurado") {
    return {
      text: "Fórum não configurado",
      badgeClass:
        "border-zinc-300/80 bg-zinc-100/70 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400",
      isError: false,
    };
  }

  return null;
}

function formatShortDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

function formatFullDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getInitials(name) {
  if (!name || typeof name !== "string") return "AE";
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function PlannerPage() {
  const { apiFetch } = useApiAuth();

  const [demandas, setDemandas] = useState([]);
  const [permissoes, setPermissoes] = useState({
    podeSolicitar: false,
    podeVerTodas: false,
    podeAprovar: false,
    podeDesenvolver: false,
  });
  const [usuarioAtual, setUsuarioAtual] = useState({
    uid: "",
    nome: "",
    email: "",
  });
  const [forumConfigurado, setForumConfigurado] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Aba ativa: "kanban" (visão completa das 5 colunas) ou o id de uma das 5 abas
  const [activeTab, setActiveTab] = useState("kanban");

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPrioridade, setFilterPrioridade] = useState("todas");
  const [filterModulo, setFilterModulo] = useState("");
  const [filterDiretoria, setFilterDiretoria] = useState("");
  const [filterUen, setFilterUen] = useState("");
  const [apenasMinhas, setApenasMinhas] = useState(false);

  // Drag & Drop do Kanban
  const [draggingDemanda, setDraggingDemanda] = useState(null);
  const [dragOverColId, setDragOverColId] = useState(null);

  // Modal de Confirmação de Movimentação + Mensagem Opcional ao Solicitante
  const [moveModal, setMoveModal] = useState(null); // { demanda, novoStatus }
  const [moveMensagem, setMoveMensagem] = useState("");
  const [submittingMove, setSubmittingMove] = useState(false);

  // Modal de Aprovação / Recusa em Homologação (etapa Em Revisão)
  const [reviewModal, setReviewModal] = useState(null); // { demanda, aprovada: boolean }
  const [reviewMotivo, setReviewMotivo] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Sheet de Criação / Edição de Demanda
  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [formMode, setFormMode] = useState("create"); // "create" | "edit"
  const [editingDemandaId, setEditingDemandaId] = useState(null);
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [telaOuLink, setTelaOuLink] = useState("");
  const [prioridade, setPrioridade] = useState("media");
  const [tipoDemanda, setTipoDemanda] = useState("melhoria");
  const [modulo, setModulo] = useState("Geral / Plataforma");
  const [submittingForm, setSubmittingForm] = useState(false);

  // Sheet de Detalhes da Demanda
  const [detailSheetOpen, setDetailSheetOpen] = useState(false);
  const [selectedDemandaId, setSelectedDemandaId] = useState(null);
  const [assumingId, setAssumingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [resendingForumId, setResendingForumId] = useState(null);

  const selectedDemanda = useMemo(
    () => demandas.find((d) => d.id === selectedDemandaId) || null,
    [demandas, selectedDemandaId]
  );

  const carregarPlanner = useCallback(async () => {
    try {
      const response = await apiFetch("/api/planner", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Não foi possível carregar o Planner", {
          description: data.error || "Tente novamente em instantes.",
        });
        return;
      }

      setDemandas(Array.isArray(data.demandas) ? data.demandas : []);
      if (data.permissoes) {
        setPermissoes({
          podeSolicitar: Boolean(data.permissoes.podeSolicitar),
          podeVerTodas: Boolean(data.permissoes.podeVerTodas),
          podeAprovar: Boolean(data.permissoes.podeAprovar),
          podeDesenvolver: Boolean(data.permissoes.podeDesenvolver),
        });
      }
      if (data.usuarioAtual) {
        setUsuarioAtual(data.usuarioAtual);
      }
      if (data.forumIntegracao) {
        setForumConfigurado(Boolean(data.forumIntegracao.configurado));
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível sincronizar as demandas.",
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiFetch]);

  const handleRefresh = () => {
    setRefreshing(true);
    carregarPlanner();
  };

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch("/api/planner", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Não foi possível carregar o Planner", {
            description: data.error || "Tente novamente em instantes.",
          });
          setLoading(false);
          return;
        }

        setDemandas(Array.isArray(data.demandas) ? data.demandas : []);
        if (data.permissoes) {
          setPermissoes({
            podeSolicitar: Boolean(data.permissoes.podeSolicitar),
            podeVerTodas: Boolean(data.permissoes.podeVerTodas),
            podeAprovar: Boolean(data.permissoes.podeAprovar),
            podeDesenvolver: Boolean(data.permissoes.podeDesenvolver),
          });
        }
        if (data.usuarioAtual) {
          setUsuarioAtual(data.usuarioAtual);
        }
        if (data.forumIntegracao) {
          setForumConfigurado(Boolean(data.forumIntegracao.configurado));
        }
        setLoading(false);
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível sincronizar as demandas.",
          });
          setLoading(false);
        }
      }
    }

    initialFetch();

    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  // Fecha modais de movimentação e revisão ao pressionar ESC
  useEscapeToClose(
    Boolean(moveModal),
    () => {
      setMoveModal(null);
      setMoveMensagem("");
    },
    { enabled: !submittingMove }
  );
  useEscapeToClose(
    Boolean(reviewModal),
    () => {
      setReviewModal(null);
      setReviewMotivo("");
    },
    { enabled: !submittingReview }
  );

  // Opções dinâmicas de Diretorias e UENs conforme os usuários criadores das demandas
  const opcoesDiretorias = useMemo(() => {
    const counts = new Map();
    for (const d of demandas) {
      const nome = (d.diretoriaSolicitanteNome || "").trim();
      if (!nome) continue;
      counts.set(nome, (counts.get(nome) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
      .map(([nome, qtd]) => ({
        value: nome,
        label: nome,
        description: `${qtd} ${qtd === 1 ? "demanda" : "demandas"}`,
      }));
  }, [demandas]);

  const opcoesUens = useMemo(() => {
    const mapa = new Map();
    for (const d of demandas) {
      const dirNome = (d.diretoriaSolicitanteNome || "").trim();
      if (filterDiretoria && dirNome !== filterDiretoria) continue;
      const uenNome = (d.uenSolicitanteNome || "").trim();
      if (!uenNome) continue;
      const prev = mapa.get(uenNome) || { qtd: 0, dirNome };
      mapa.set(uenNome, {
        qtd: prev.qtd + 1,
        dirNome: prev.dirNome || dirNome,
      });
    }
    return Array.from(mapa.entries())
      .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
      .map(([nome, info]) => ({
        value: nome,
        label: nome,
        description: info.dirNome
          ? `${info.dirNome} • ${info.qtd} ${
              info.qtd === 1 ? "demanda" : "demandas"
            }`
          : `${info.qtd} ${info.qtd === 1 ? "demanda" : "demandas"}`,
      }));
  }, [demandas, filterDiretoria]);

  // Demandas filtradas pela busca, prioridade, módulo, diretoria, UEN e filtro pessoal
  const demandasFiltradas = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();

    return demandas.filter((d) => {
      if (filterPrioridade !== "todas" && d.prioridade !== filterPrioridade) {
        return false;
      }
      if (filterModulo && d.modulo !== filterModulo) {
        return false;
      }
      if (
        filterDiretoria &&
        (d.diretoriaSolicitanteNome || "").trim() !== filterDiretoria
      ) {
        return false;
      }
      if (filterUen && (d.uenSolicitanteNome || "").trim() !== filterUen) {
        return false;
      }
      if (
        apenasMinhas &&
        usuarioAtual.uid &&
        d.solicitanteUid !== usuarioAtual.uid &&
        d.devUid !== usuarioAtual.uid
      ) {
        return false;
      }
      if (!termo) return true;

      return (
        d.protocolo?.toLowerCase().includes(termo) ||
        d.titulo?.toLowerCase().includes(termo) ||
        d.descricao?.toLowerCase().includes(termo) ||
        d.modulo?.toLowerCase().includes(termo) ||
        d.nomeSolicitante?.toLowerCase().includes(termo) ||
        d.uenSolicitanteNome?.toLowerCase().includes(termo) ||
        d.diretoriaSolicitanteNome?.toLowerCase().includes(termo) ||
        d.nomeDev?.toLowerCase().includes(termo) ||
        d.forum?.estado?.toLowerCase().includes(termo) ||
        (d.forum?.entradaNumero !== null &&
          String(d.forum.entradaNumero).includes(termo)) ||
        (d.forum?.demandaNumero !== null &&
          String(d.forum.demandaNumero).includes(termo))
      );
    });
  }, [
    demandas,
    searchQuery,
    filterPrioridade,
    filterModulo,
    filterDiretoria,
    filterUen,
    apenasMinhas,
    usuarioAtual.uid,
  ]);

  // Agrupamento por coluna/status
  const demandasPorStatus = useMemo(() => {
    const grupos = {
      pendentes: [],
      aprovadas: [],
      em_andamento: [],
      em_revisao: [],
      concluidas: [],
    };
    for (const d of demandasFiltradas) {
      const key = grupos[d.status] ? d.status : "pendentes";
      grupos[key].push(d);
    }

    // Em Revisão: deixa aprovadas e recusadas em evidência no topo para o dev
    const prioridadeRevisao = { aprovada: 0, recusada: 1, pendente: 2 };
    grupos.em_revisao.sort((a, b) => {
      const pA = prioridadeRevisao[a.revisaoStatus || "pendente"] ?? 2;
      const pB = prioridadeRevisao[b.revisaoStatus || "pendente"] ?? 2;
      return pA - pB;
    });

    return grupos;
  }, [demandasFiltradas]);

  // Contadores totais (sem filtro de aba, mas respeitando busca ativa)
  const contadores = useMemo(() => {
    return {
      total: demandasFiltradas.length,
      pendentes: demandasPorStatus.pendentes.length,
      aprovadas: demandasPorStatus.aprovadas.length,
      em_andamento: demandasPorStatus.em_andamento.length,
      em_revisao: demandasPorStatus.em_revisao.length,
      concluidas: demandasPorStatus.concluidas.length,
    };
  }, [demandasFiltradas.length, demandasPorStatus]);

  // Abertura do formulário para Nova Demanda
  const handleOpenCreateSheet = () => {
    setFormMode("create");
    setEditingDemandaId(null);
    setTitulo("");
    setDescricao("");
    setTelaOuLink("");
    setPrioridade("media");
    setTipoDemanda("melhoria");
    setModulo("Geral / Plataforma");
    setFormSheetOpen(true);
  };

  // Abertura do formulário para Editar Demanda
  const handleOpenEditSheet = (demanda) => {
    setFormMode("edit");
    setEditingDemandaId(demanda.id);
    setTitulo(demanda.titulo || "");
    setDescricao(demanda.descricao || "");
    setTelaOuLink(demanda.telaOuLink || "");
    setPrioridade(demanda.prioridade || "media");
    setTipoDemanda(demanda.tipoDemanda || "melhoria");
    setModulo(demanda.modulo || "Geral / Plataforma");
    setDetailSheetOpen(false);
    setFormSheetOpen(true);
  };

  // Submissão de criação ou edição
  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setSubmittingForm(true);

    try {
      if (formMode === "create") {
        const response = await apiFetch("/api/planner", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            titulo,
            descricao,
            telaOuLink,
            prioridade,
            tipoDemanda,
            modulo,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error("Erro ao registrar demanda", {
            description: data.error || "Verifique os campos preenchidos.",
          });
          setSubmittingForm(false);
          return;
        }

        setDemandas((prev) => [data.demanda, ...prev]);
        setFormSheetOpen(false);

        const sufixoForum = data.forumEnviado
          ? data.demanda?.forum?.entradaNumero !== null
            ? ` Sincronizada com o Fórum (Entrada #${data.demanda.forum.entradaNumero}).`
            : " Sincronizada com o Fórum."
          : "";

        toast.success("Demanda registrada com sucesso", {
          description:
            (data.demanda.status === "aprovadas"
              ? `${data.demanda.protocolo} foi criada e aprovada automaticamente.`
              : `${data.demanda.protocolo} foi enviada para a aba Pendentes.`) +
            sufixoForum,
        });

        if (
          !data.forumEnviado &&
          data.forumStatusEnvio &&
          data.forumStatusEnvio !== "nao_configurado"
        ) {
          toast.warning("Envio ao Fórum ficou pendente", {
            description:
              data.forumErro ||
              "Você pode reenviar esta demanda ao Fórum abrindo os detalhes do card.",
          });
        }
      } else if (formMode === "edit" && editingDemandaId) {
        const response = await apiFetch("/api/planner", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editingDemandaId,
            action: "editar",
            titulo,
            descricao,
            telaOuLink,
            prioridade,
            tipoDemanda,
            modulo,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error("Erro ao salvar alterações", {
            description: data.error || "Não foi possível editar a demanda.",
          });
          setSubmittingForm(false);
          return;
        }

        setDemandas((prev) =>
          prev.map((d) => (d.id === data.demanda.id ? data.demanda : d))
        );
        setFormSheetOpen(false);
        setSelectedDemandaId(data.demanda.id);
        setDetailSheetOpen(true);

        toast.success("Demanda atualizada", {
          description: `As informações de ${data.demanda.protocolo} foram salvas.`,
        });
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível enviar os dados ao servidor.",
      });
    } finally {
      setSubmittingForm(false);
    }
  };

  // Inicia fluxo de movimentação (abre modal com mensagem opcional)
  const iniciarMovimentacao = (demanda, novoStatus) => {
    if (!demanda || !novoStatus || demanda.status === novoStatus) return;

    if (!canMoveFromTo(demanda.status, novoStatus, permissoes, demanda)) {
      toast.error("Movimentação não permitida", {
        description:
          demanda.status === "concluidas"
            ? "Demandas concluídas não podem retornar para etapas anteriores da fila."
            : novoStatus === "concluidas" && demanda.revisaoAprovada === false
            ? "Demandas recusadas em homologação não podem ser concluídas. Retorne para ajustes ou realize uma nova aprovação."
            : demanda.status === "pendentes"
            ? "É necessária permissão de aprovação para liberar demandas pendentes."
            : "Você não possui permissão para mover demandas para esta etapa.",
      });
      return;
    }

    setMoveMensagem("");
    setMoveModal({ demanda, novoStatus });
  };

  // Confirma a movimentação no Kanban e envia notificação ao Power Automate
  const handleConfirmMove = async (e) => {
    e?.preventDefault?.();
    if (!moveModal?.demanda || !moveModal?.novoStatus) return;

    setSubmittingMove(true);
    try {
      const response = await apiFetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: moveModal.demanda.id,
          action: "mover",
          novoStatus: moveModal.novoStatus,
          mensagem: moveMensagem,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error("Não foi possível mover a demanda", {
          description: data.error || "Verifique suas permissões.",
        });
        setSubmittingMove(false);
        return;
      }

      setDemandas((prev) =>
        prev.map((d) => (d.id === data.demanda.id ? data.demanda : d))
      );

      const destinoLabel =
        COLUNAS_MAP[moveModal.novoStatus]?.titulo || moveModal.novoStatus;

      toast.success(`Movida para ${destinoLabel}`, {
        description: `${data.demanda.protocolo} atualizada${
          moveMensagem.trim() ? " com mensagem enviada ao solicitante." : "."
        }`,
      });

      setMoveModal(null);
      setMoveMensagem("");
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao atualizar a etapa da demanda.",
      });
    } finally {
      setSubmittingMove(false);
    }
  };

  // Inicia aprovação ou recusa dos testes em homologação (etapa Em Revisão)
  const iniciarRevisaoHomologacao = (demanda, aprovada) => {
    if (!canReviewHomologacao(demanda, permissoes, usuarioAtual)) {
      toast.error("Ação não permitida", {
        description:
          "Apenas o solicitante ou usuários com permissão de aprovação podem validar os testes em homologação.",
      });
      return;
    }

    setReviewMotivo("");
    setReviewModal({ demanda, aprovada: Boolean(aprovada) });
  };

  // Confirma aprovação/recusa em homologação e aciona Power Automate (status: "Revisado")
  const handleConfirmReview = async (e) => {
    e?.preventDefault?.();
    if (!reviewModal?.demanda) return;

    setSubmittingReview(true);
    try {
      const response = await apiFetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: reviewModal.demanda.id,
          action: "revisar_homologacao",
          revisaoAprovada: reviewModal.aprovada,
          motivo: reviewMotivo,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error("Não foi possível registrar a revisão", {
          description: data.error || "Verifique suas permissões.",
        });
        setSubmittingReview(false);
        return;
      }

      setDemandas((prev) =>
        prev.map((d) => (d.id === data.demanda.id ? data.demanda : d))
      );

      toast.success(
        reviewModal.aprovada
          ? "Homologação aprovada"
          : "Homologação recusada",
        {
          description: reviewModal.aprovada
            ? `${data.demanda.protocolo} destacada como aprovada e pronta para produção.`
            : `${data.demanda.protocolo} marcada como recusada para ajustes.`,
        }
      );

      setReviewModal(null);
      setReviewMotivo("");
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao registrar a validação em homologação.",
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  // Desenvolvedor assume a tratativa da demanda
  const handleAssumirDemanda = async (demanda) => {
    if (!demanda?.id || !permissoes.podeDesenvolver) return;
    setAssumingId(demanda.id);

    try {
      const response = await apiFetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: demanda.id,
          action: "assumir",
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao assumir demanda", {
          description: data.error || "Tente novamente.",
        });
        return;
      }

      setDemandas((prev) =>
        prev.map((d) => (d.id === data.demanda.id ? data.demanda : d))
      );

      toast.success("Responsabilidade atribuída", {
        description: `Você assumiu o desenvolvimento de ${data.demanda.protocolo}.`,
      });
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setAssumingId(null);
    }
  };

  // Envia ou reenvia manualmente a demanda ao Fórum de Demandas
  const handleReenviarForum = async (demanda) => {
    if (!demanda?.id) return;
    setResendingForumId(demanda.id);

    try {
      const response = await apiFetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: demanda.id,
          action: "reenviar_forum",
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Não foi possível enviar ao Fórum", {
          description: data.error || "Verifique os dados e tente novamente.",
        });
        return;
      }

      if (data.demanda) {
        setDemandas((prev) =>
          prev.map((d) => (d.id === data.demanda.id ? data.demanda : d))
        );
      }

      if (data.forumEnviado) {
        const entradaNum = data.demanda?.forum?.entradaNumero;
        toast.success("Demanda enviada ao Fórum", {
          description:
            entradaNum !== null && entradaNum !== undefined
              ? `${demanda.protocolo} registrada no Fórum como Entrada #${entradaNum}.`
              : `${demanda.protocolo} recebida pelo Fórum com sucesso.`,
        });
      } else {
        toast.warning("Envio ao Fórum não concluído", {
          description:
            data.forumErro ||
            "A demanda permanece na fila para reenvio posterior.",
        });
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível comunicar com o servidor.",
      });
    } finally {
      setResendingForumId(null);
    }
  };

  // Exclusão de demanda (autor enquanto pendente ou gestor completo)
  const handleExcluirDemanda = async (demanda) => {
    if (!demanda?.id) return;
    const confirmou = window.confirm(
      `Deseja realmente remover a demanda ${demanda.protocolo} ("${demanda.titulo}")?`
    );
    if (!confirmou) return;

    setDeletingId(demanda.id);
    try {
      const response = await apiFetch(
        `/api/planner?id=${encodeURIComponent(demanda.id)}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok) {
        toast.error("Não foi possível excluir", {
          description: data.error || "Operação não autorizada.",
        });
        return;
      }

      setDemandas((prev) => prev.filter((d) => d.id !== demanda.id));
      if (selectedDemandaId === demanda.id) {
        setDetailSheetOpen(false);
        setSelectedDemandaId(null);
      }

      toast.success("Demanda removida", {
        description: `${demanda.protocolo} foi excluída do Planner.`,
      });
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setDeletingId(null);
    }
  };

  // Handlers de Drag and Drop nativo HTML5
  const handleDragStart = (e, demanda) => {
    if (!canCardBeDragged(demanda, permissoes)) {
      e.preventDefault();
      return;
    }
    setDraggingDemanda(demanda);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", demanda.id);
  };

  const handleDragEnd = () => {
    setDraggingDemanda(null);
    setDragOverColId(null);
  };

  const handleDragOverCol = (e, colId) => {
    if (!draggingDemanda) return;
    const permitido = canMoveFromTo(
      draggingDemanda.status,
      colId,
      permissoes,
      draggingDemanda
    );
    if (!permitido) {
      e.dataTransfer.dropEffect = "none";
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverColId !== colId) {
      setDragOverColId(colId);
    }
  };

  const handleDragLeaveCol = (e, colId) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      if (dragOverColId === colId) {
        setDragOverColId(null);
      }
    }
  };

  const handleDropCol = (e, colId) => {
    e.preventDefault();
    const card = draggingDemanda;
    setDraggingDemanda(null);
    setDragOverColId(null);

    if (!card || card.status === colId) return;
    iniciarMovimentacao(card, colId);
  };

  const handleOpenDetails = (demanda) => {
    setSelectedDemandaId(demanda.id);
    setDetailSheetOpen(true);
  };

  const nenhumaPermissaoAtiva =
    !loading &&
    !permissoes.podeSolicitar &&
    !permissoes.podeVerTodas &&
    !permissoes.podeAprovar &&
    !permissoes.podeDesenvolver;

  const renderDemandaCard = (demanda, { compact = true } = {}) => {
    const prio = PRIORIDADES_MAP[demanda.prioridade] || PRIORIDADES_MAP.media;
    const tipoInfo =
      TIPOS_DEMANDA_MAP[demanda.tipoDemanda] || TIPOS_DEMANDA_MAP.melhoria;
    const TipoIcone = tipoInfo.icone;
    const PrioIcone = prio.icone;

    const isDraggable = canCardBeDragged(demanda, permissoes);
    const isDraggingThis = draggingDemanda?.id === demanda.id;
    const canQuickApprove =
      demanda.status === "pendentes" && permissoes.podeAprovar;

    const emRevisao = demanda.status === "em_revisao";
    const isRevisaoAprovada = emRevisao && demanda.revisaoAprovada === true;
    const isRevisaoRecusada = emRevisao && demanda.revisaoAprovada === false;
    const isRevisaoPendente = emRevisao && demanda.revisaoAprovada === null;
    const canReview = canReviewHomologacao(demanda, permissoes, usuarioAtual);
    const forumInfo = getForumBadgeInfo(demanda.forum);
    const forumEvento = demanda.forum?.ultimoEvento || "";
    const forumEnvioFalhou =
      demanda.forum?.statusEnvio &&
      !["enviado", "nao_enviado", "nao_configurado"].includes(
        demanda.forum.statusEnvio
      );

    return (
      <div
        key={demanda.id}
        draggable={isDraggable}
        onDragStart={(e) => handleDragStart(e, demanda)}
        onDragEnd={handleDragEnd}
        onClick={() => handleOpenDetails(demanda)}
        className={cn(
          "group relative overflow-hidden rounded-xl border text-left shadow-2xs transition-all duration-150 cursor-pointer select-none",
          isRevisaoAprovada
            ? "border-emerald-500/75 bg-emerald-50/55 ring-1 ring-emerald-500/30 hover:border-emerald-500 hover:shadow-md dark:border-emerald-500/60 dark:bg-emerald-950/25 dark:ring-emerald-500/25 dark:hover:border-emerald-400"
            : isRevisaoRecusada
            ? "border-red-500/75 bg-red-50/55 ring-1 ring-red-500/30 hover:border-red-500 hover:shadow-md dark:border-red-500/60 dark:bg-red-950/25 dark:ring-red-500/25 dark:hover:border-red-400"
            : "border-zinc-200/90 bg-white hover:border-zinc-300 hover:shadow-md dark:border-zinc-800/90 dark:bg-zinc-950/90 dark:hover:border-zinc-700",
          isDraggable && "active:cursor-grabbing",
          isDraggingThis && "opacity-45 scale-[0.98] ring-2 ring-zinc-400"
        )}
      >
        {/* Header estilo borda superior com Protocolo, Prioridade e Grip */}
        <div
          className={cn(
            "flex items-center justify-between gap-2 border-b px-3.5 py-1.5",
            isRevisaoAprovada
              ? "border-emerald-500/35 bg-emerald-500/15 dark:border-emerald-500/30 dark:bg-emerald-500/15"
              : isRevisaoRecusada
              ? "border-red-500/35 bg-red-500/15 dark:border-red-500/30 dark:bg-red-500/15"
              : "border-zinc-200/80 bg-zinc-50/95 dark:border-zinc-800/80 dark:bg-zinc-900/80"
          )}
        >
          <Tooltip
            content={`Protocolo ${demanda.protocolo} • Aberta em ${formatFullDateTime(
              demanda.dataAbertura
            )}`}
            className="inline-flex min-w-0"
          >
            <span
              className={cn(
                "font-mono text-[11px] font-bold tracking-wide truncate",
                isRevisaoAprovada
                  ? "text-emerald-800 dark:text-emerald-200"
                  : isRevisaoRecusada
                  ? "text-red-800 dark:text-red-200"
                  : "text-zinc-700 dark:text-zinc-200"
              )}
            >
              {demanda.protocolo}
            </span>
          </Tooltip>

          <div className="flex items-center gap-1.5 shrink-0">
            <Tooltip
              content={`Prioridade ${prio.label}`}
              className="inline-flex shrink-0"
            >
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  prio.badgeClass
                )}
              >
                <PrioIcone className="h-2.5 w-2.5" />
                {prio.label}
              </span>
            </Tooltip>

            {isDraggable && (
              <Tooltip
                content="Arraste para mover de etapa"
                className="inline-flex shrink-0"
              >
                <span className="text-zinc-400 opacity-60 group-hover:opacity-100 dark:text-zinc-500">
                  <GripVertical className="h-3.5 w-3.5" />
                </span>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Corpo do Card */}
        <div className="p-3.5">
          {/* Classificação / Tipo de Demanda */}
          <div className="mb-2 flex items-center gap-1.5 min-w-0">
            <Tooltip
              content={`${tipoInfo.label} — ${tipoInfo.descricao}`}
              className="inline-flex min-w-0 max-w-full"
            >
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium truncate",
                  tipoInfo.badgeClass
                )}
              >
                <TipoIcone className="h-3 w-3 shrink-0" />
                <span className="truncate">{tipoInfo.label}</span>
              </span>
            </Tooltip>
          </div>

          {/* Título e Descrição */}
          <Tooltip content={demanda.titulo} onlyWhenTruncated>
            <h4 className="text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100 line-clamp-2 mb-1">
              {demanda.titulo}
            </h4>
          </Tooltip>
          <Tooltip content={demanda.descricao} onlyWhenTruncated>
            <p
              className={cn(
                "text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed",
                compact ? "line-clamp-2" : "line-clamp-3"
              )}
            >
              {demanda.descricao}
            </p>
          </Tooltip>

        {/* Tags de Módulo, UEN do Solicitante, Fórum e Data de Finalização */}
        {(demanda.modulo ||
          demanda.uenSolicitanteNome ||
          demanda.diretoriaSolicitanteNome ||
          forumInfo) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {demanda.modulo && (
              <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                <Layers className="h-2.5 w-2.5" />
                {demanda.modulo}
              </span>
            )}
            {(demanda.uenSolicitanteNome ||
              demanda.diretoriaSolicitanteNome) && (
              <Tooltip
                content={
                  demanda.uenSolicitanteNome &&
                  demanda.diretoriaSolicitanteNome
                    ? `UEN: ${demanda.uenSolicitanteNome} • Diretoria: ${demanda.diretoriaSolicitanteNome}`
                    : demanda.uenSolicitanteNome
                    ? `UEN: ${demanda.uenSolicitanteNome}`
                    : `Diretoria: ${demanda.diretoriaSolicitanteNome}`
                }
                className="inline-flex min-w-0 max-w-full"
              >
                <span className="inline-flex max-w-[165px] items-center gap-1 rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300">
                  <Building2 className="h-2.5 w-2.5 shrink-0 text-zinc-400" />
                  <span className="truncate">
                    {demanda.uenSolicitanteNome ||
                      demanda.diretoriaSolicitanteNome}
                  </span>
                </span>
              </Tooltip>
            )}
            {forumInfo && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                  forumInfo.badgeClass
                )}
              >
                <Globe className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate max-w-[175px]">{forumInfo.text}</span>
              </span>
            )}
            {demanda.status === "concluidas" && demanda.dataFinalizacao && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                <CheckCircle2 className="h-2.5 w-2.5" />
                {formatShortDate(demanda.dataFinalizacao)}
              </span>
            )}
          </div>
        )}

        {/* Alertas de retorno do Fórum (recusada, duplicada, nao_vai_seguir ou falha de envio) */}
        {forumEvento === "recusada" && (
          <div className="mt-2.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-2 space-y-1 dark:border-red-400/35 dark:bg-red-500/15">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-800 dark:text-red-200">
              <XCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Recusada na triagem do Fórum</span>
            </div>
            {demanda.forum?.motivoRecusa && (
              <p className="text-[11px] text-red-900/90 dark:text-red-200/90 line-clamp-2">
                Motivo: &ldquo;{demanda.forum.motivoRecusa}&rdquo;
              </p>
            )}
          </div>
        )}

        {forumEvento === "duplicada" && (
          <div className="mt-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <Copy className="h-3.5 w-3.5 shrink-0" />
              <span>
                Duplicada no Fórum
                {demanda.forum?.demandaNumero !== null
                  ? ` • Demanda original #${demanda.forum.demandaNumero}`
                  : ""}
              </span>
            </div>
          </div>
        )}

        {forumEvento === "nao_vai_seguir" && (
          <div className="mt-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-900 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <Ban className="h-3.5 w-3.5 shrink-0" />
              <span>
                Encerrada no Fórum (Não vai seguir)
                {demanda.forum?.demandaNumero !== null
                  ? ` • #${demanda.forum.demandaNumero}`
                  : ""}
              </span>
            </div>
          </div>
        )}

        {!forumEvento && forumEnvioFalhou && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1.5 text-[11px] text-orange-800 dark:border-orange-400/30 dark:bg-orange-500/15 dark:text-orange-200">
            <CloudOff className="h-3.5 w-3.5 shrink-0" />
            <span className="line-clamp-1 font-medium">
              Envio ao Fórum pendente — abra para reenviar
            </span>
          </div>
        )}

        {/* Última mensagem enviada pelo desenvolvedor (se houver) */}
        {demanda.ultimaMensagemDev && (
          <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50/90 px-2.5 py-1.5 text-[11px] text-zinc-600 dark:border-zinc-800/80 dark:bg-zinc-900/70 dark:text-zinc-300">
            <MessageSquare className="h-3 w-3 shrink-0 mt-0.5 text-zinc-400 dark:text-zinc-500" />
            <span className="line-clamp-2 italic">
              &ldquo;{demanda.ultimaMensagemDev}&rdquo;
            </span>
          </div>
        )}

        {/* Status de Homologação (quando em Revisão) */}
        {isRevisaoPendente && (
          <div className="mt-2.5 rounded-lg border border-purple-500/30 bg-purple-500/10 p-2.5 space-y-2 dark:border-purple-400/30 dark:bg-purple-500/15">
            <div className="flex items-start gap-2">
              <FlaskConical className="h-3.5 w-3.5 shrink-0 mt-0.5 text-purple-700 dark:text-purple-300" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-purple-800 dark:text-purple-200 leading-tight">
                  Pendente testes em homologação
                </p>
                <p className="text-[10px] text-purple-700/85 dark:text-purple-300/85 mt-0.5 leading-snug">
                  Disponível em homologação para testes.
                </p>
              </div>
            </div>

            {canReview && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    iniciarRevisaoHomologacao(demanda, true);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-500/25 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/30 cursor-pointer"
                >
                  <Check className="h-3 w-3" />
                  Aprovar
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    iniciarRevisaoHomologacao(demanda, false);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-red-500/40 bg-red-500/15 px-2 py-1 text-[11px] font-semibold text-red-800 transition-colors hover:bg-red-500/25 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-300 dark:hover:bg-red-500/30 cursor-pointer"
                >
                  <XCircle className="h-3 w-3" />
                  Recusar
                </button>
              </div>
            )}
          </div>
        )}

        {isRevisaoAprovada && (
          <div className="mt-2.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-2 space-y-1 dark:border-emerald-400/40 dark:bg-emerald-500/20">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Homologação aprovada • Pronta p/ produção</span>
            </div>
            {demanda.revisadoPorNome && (
              <p className="text-[10px] text-emerald-800/85 dark:text-emerald-300/90">
                Validado por {demanda.revisadoPorNome}
              </p>
            )}
            {demanda.revisaoMotivo && (
              <p className="text-[11px] text-emerald-900/90 dark:text-emerald-200/90 line-clamp-2 italic">
                &ldquo;{demanda.revisaoMotivo}&rdquo;
              </p>
            )}
          </div>
        )}

        {isRevisaoRecusada && (
          <div className="mt-2.5 rounded-lg border border-red-500/45 bg-red-500/15 px-2.5 py-2 space-y-1 dark:border-red-400/40 dark:bg-red-500/20">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-800 dark:text-red-200">
              <XCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Homologação recusada • Ajustes necessários</span>
            </div>
            {demanda.revisadoPorNome && (
              <p className="text-[10px] text-red-800/85 dark:text-red-300/90">
                Recusado por {demanda.revisadoPorNome}
              </p>
            )}
            {demanda.revisaoMotivo && (
              <p className="text-[11px] text-red-900/90 dark:text-red-200/90 line-clamp-2">
                Motivo: &ldquo;{demanda.revisaoMotivo}&rdquo;
              </p>
            )}
          </div>
        )}

        {/* Rodapé do Card: Solicitante, Dev e Ação Rápida */}
        <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Tooltip
              content={`Solicitante: ${demanda.nomeSolicitante}`}
              className="inline-flex shrink-0"
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-[10px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                {getInitials(demanda.nomeSolicitante)}
              </div>
            </Tooltip>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                {demanda.nomeSolicitante}
              </p>
              <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                {formatShortDate(demanda.dataAbertura)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canQuickApprove ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  iniciarMovimentacao(demanda, "aprovadas");
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25 cursor-pointer"
              >
                <Check className="h-3 w-3" />
                Aprovar
              </button>
            ) : isRevisaoAprovada && permissoes.podeDesenvolver ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  iniciarMovimentacao(demanda, "concluidas");
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-500/25 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30 cursor-pointer"
              >
                <Rocket className="h-3 w-3" />
                Fechar p/ Produção
              </button>
            ) : isRevisaoRecusada && permissoes.podeDesenvolver ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  iniciarMovimentacao(demanda, "em_andamento");
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-semibold text-red-800 transition-colors hover:bg-red-500/25 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-200 dark:hover:bg-red-500/30 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Retornar p/ Ajustes
              </button>
            ) : demanda.nomeDev ? (
              <Tooltip
                content={`Desenvolvedor: ${demanda.nomeDev}`}
                className="inline-flex shrink-0"
              >
                <span className="inline-flex max-w-[120px] items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                  <Wrench className="h-2.5 w-2.5 shrink-0 text-zinc-400" />
                  <span className="truncate">
                    {demanda.nomeDev.split(" ")[0]}
                  </span>
                </span>
              </Tooltip>
            ) : null}
          </div>
        </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1680px] px-4 sm:px-6 py-8 space-y-6">
      {/* CABEÇALHO */}
      <motion.div
        data-tour="planner-cabecalho"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-600 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
            <SquareKanban className="h-3.5 w-3.5" />
            Gestão de Demandas & Evolução do Sistema
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Planner de Demandas
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {permissoes.podeVerTodas
              ? "Acompanhe, aprove e movimente as demandas registradas por toda a operação."
              : "Acompanhe em tempo real o andamento das demandas abertas por você."}
          </p>
        </div>

        <div
          data-tour="planner-acoes"
          className="flex flex-wrap items-center gap-2.5"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || refreshing}
            onClick={handleRefresh}
            className="h-9"
          >
            <RefreshCw
              className={cn(
                "h-4 w-4",
                (loading || refreshing) && "animate-spin"
              )}
            />
            Atualizar
          </Button>

          {permissoes.podeSolicitar && (
            <Button
              type="button"
              size="sm"
              onClick={handleOpenCreateSheet}
              className="h-9"
            >
              <Plus className="h-4 w-4" />
              Nova Demanda
            </Button>
          )}
        </div>
      </motion.div>

      {/* AVISO QUANDO O PERFIL AINDA NÃO TEM NENHUMA PERMISSÃO ESPECÍFICA ATRIBUÍDA */}
      {nenhumaPermissaoAtiva && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300"
        >
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Visualização restrita às suas próprias demandas
            </p>
            <p className="text-xs opacity-90">
              Para registrar novas solicitações, visualizar demandas de outros
              usuários, aprovar ou tratar itens no quadro, habilite as
              permissões correspondentes do Planner no seu perfil de usuário.
            </p>
          </div>
        </motion.div>
      )}

      {/* INDICADORES POR ETAPA (CLICÁVEIS) */}
      <div
        data-tour="planner-indicadores"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
        {COLUNAS_KANBAN.map((col, idx) => {
          const ColIcon = col.icone;
          const qtd = contadores[col.id] || 0;
          const isFocused = activeTab === col.id;

          return (
            <motion.button
              key={col.id}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04 }}
              onClick={() =>
                setActiveTab((prev) => (prev === col.id ? "kanban" : col.id))
              }
              className={cn(
                "flex items-center justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                isFocused
                  ? "border-zinc-900 bg-zinc-900 text-zinc-50 shadow-sm dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                  : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:hover:border-zinc-700"
              )}
            >
              <div className="space-y-0.5 min-w-0">
                <p
                  className={cn(
                    "text-xs font-medium truncate",
                    isFocused
                      ? "text-zinc-300 dark:text-zinc-600"
                      : "text-zinc-500 dark:text-zinc-400"
                  )}
                >
                  {col.titulo}
                </p>
                <p className="text-2xl font-bold tracking-tight">{qtd}</p>
              </div>
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  isFocused
                    ? "bg-white/15 text-white dark:bg-black/10 dark:text-zinc-950"
                    : col.iconBoxClass
                )}
              >
                <ColIcon className="h-4 w-4" />
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* BARRA DE ABAS + FILTROS */}
      <Card
        data-tour="planner-filtros"
        className="border-zinc-200/90 dark:border-zinc-800/80"
      >
        <CardContent className="p-3 sm:p-4 space-y-3.5">
          {/* Navegação das Abas solicitadas + Visão Kanban Completa */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            <button
              type="button"
              onClick={() => setActiveTab("kanban")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer",
                activeTab === "kanban"
                  ? "bg-zinc-900 text-zinc-50 shadow-xs dark:bg-zinc-100 dark:text-zinc-950"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100"
              )}
            >
              <SquareKanban className="h-3.5 w-3.5" />
              Quadro Kanban
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  activeTab === "kanban"
                    ? "bg-white/20 text-white dark:bg-black/15 dark:text-zinc-950"
                    : "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                )}
              >
                {contadores.total}
              </span>
            </button>

            <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 shrink-0 mx-0.5" />

            {COLUNAS_KANBAN.map((col) => {
              const active = activeTab === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setActiveTab(col.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer",
                    active
                      ? "bg-zinc-900 text-zinc-50 shadow-xs dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100"
                  )}
                >
                  <span
                    className={cn("h-2 w-2 rounded-full shrink-0", col.dotClass)}
                  />
                  {col.titulo}
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      active
                        ? "bg-white/20 text-white dark:bg-black/15 dark:text-zinc-950"
                        : "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    )}
                  >
                    {contadores[col.id] || 0}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Linha de Busca e Filtros */}
          <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por protocolo, título, descrição, módulo, UEN ou solicitante..."
                className="h-9 pl-9 pr-8 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {opcoesDiretorias.length > 0 && (
                <div className="w-full sm:w-48">
                  <SearchableSelect
                    value={filterDiretoria}
                    onValueChange={(val) => {
                      const nextDir = val || "";
                      setFilterDiretoria(nextDir);
                      if (
                        nextDir &&
                        filterUen &&
                        !demandas.some(
                          (d) =>
                            (d.diretoriaSolicitanteNome || "").trim() ===
                              nextDir &&
                            (d.uenSolicitanteNome || "").trim() === filterUen
                        )
                      ) {
                        setFilterUen("");
                      }
                    }}
                    options={opcoesDiretorias}
                    icon={Landmark}
                    placeholder="Todas as diretorias"
                    searchPlaceholder="Filtrar diretoria..."
                    clearOptionLabel="Todas as diretorias"
                    allowClear
                    className="h-9 text-xs"
                  />
                </div>
              )}

              {opcoesUens.length > 0 && (
                <div className="w-full sm:w-48">
                  <SearchableSelect
                    value={filterUen}
                    onValueChange={(val) => setFilterUen(val || "")}
                    options={opcoesUens}
                    icon={Layers}
                    placeholder="Todas as UENs"
                    searchPlaceholder="Filtrar UEN..."
                    clearOptionLabel="Todas as UENs"
                    allowClear
                    className="h-9 text-xs"
                  />
                </div>
              )}

              <div className="w-full sm:w-44">
                <SearchableSelect
                  value={filterModulo}
                  onValueChange={(val) => setFilterModulo(val || "")}
                  options={OPCOES_MODULOS}
                  placeholder="Todos os módulos"
                  searchPlaceholder="Filtrar módulo..."
                  clearOptionLabel="Todos os módulos"
                  allowClear
                  className="h-9 text-xs"
                />
              </div>

              <div className="flex items-center rounded-lg border border-zinc-200 bg-zinc-50/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                {[
                  { value: "todas", label: "Todas" },
                  { value: "urgente", label: "Urgente" },
                  { value: "alta", label: "Alta" },
                  { value: "media", label: "Média" },
                  { value: "baixa", label: "Baixa" },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setFilterPrioridade(item.value)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                      filterPrioridade === item.value
                        ? "bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-zinc-50"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {permissoes.podeVerTodas && (
                <button
                  type="button"
                  onClick={() => setApenasMinhas((prev) => !prev)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer",
                    apenasMinhas
                      ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  )}
                >
                  <User className="h-3.5 w-3.5" />
                  Minhas demandas
                </button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ÁREA PRINCIPAL: QUADRO KANBAN OU VISÃO FOCADA DA ABA */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white/60 py-24 dark:border-zinc-800/80 dark:bg-zinc-900/30">
          <Loader2 className="h-8 w-8 animate-spin text-zinc-500 dark:text-zinc-400 mb-3" />
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
            Carregando quadro de demandas...
          </p>
        </div>
      ) : activeTab === "kanban" ? (
        /* VISÃO KANBAN INTERATIVA (5 COLUNAS) */
        <div
          data-tour="planner-quadro"
          className="flex gap-4 overflow-x-auto pb-4 items-stretch"
        >
          {COLUNAS_KANBAN.map((col) => {
            const ColIcon = col.icone;
            const lista = demandasPorStatus[col.id] || [];
            const isDragging = Boolean(draggingDemanda);
            const canDropHere =
              isDragging &&
              canMoveFromTo(
                draggingDemanda.status,
                col.id,
                permissoes,
                draggingDemanda
              );
            const isOverHere = dragOverColId === col.id && canDropHere;

            return (
              <div
                key={col.id}
                onDragOver={(e) => handleDragOverCol(e, col.id)}
                onDragLeave={(e) => handleDragLeaveCol(e, col.id)}
                onDrop={(e) => handleDropCol(e, col.id)}
                className={cn(
                  "flex h-[620px] min-w-[295px] flex-1 flex-col overflow-hidden rounded-2xl border border-t-4 bg-zinc-100/70 transition-all duration-150 dark:bg-zinc-900/40",
                  "border-zinc-200/90 dark:border-zinc-800/80",
                  col.headerBorderClass,
                  isOverHere && col.dropHighlightClass,
                  isDragging &&
                    !canDropHere &&
                    draggingDemanda?.status !== col.id &&
                    "opacity-55"
                )}
              >
                {/* Cabeçalho da Coluna */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200/70 px-4 py-3 dark:border-zinc-800/70">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                        col.iconBoxClass
                      )}
                    >
                      <ColIcon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100 truncate">
                        {col.titulo}
                      </h3>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                        {col.subtitulo}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {col.id === "em_revisao" &&
                      lista.some((d) => d.revisaoAprovada === true) && (
                        <Tooltip
                          content="Homologação aprovada e pronta para produção"
                          className="inline-flex"
                        >
                          <span className="inline-flex h-6 items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 text-[10px] font-bold text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            {lista.filter((d) => d.revisaoAprovada === true).length}
                          </span>
                        </Tooltip>
                      )}
                    {col.id === "em_revisao" &&
                      lista.some((d) => d.revisaoAprovada === false) && (
                        <Tooltip
                          content="Homologação recusada aguardando ajustes"
                          className="inline-flex"
                        >
                          <span className="inline-flex h-6 items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2 text-[10px] font-bold text-red-700 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-300">
                            <XCircle className="h-3 w-3" />
                            {lista.filter((d) => d.revisaoAprovada === false).length}
                          </span>
                        </Tooltip>
                      )}
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-zinc-200 bg-white px-2 text-xs font-bold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                      {lista.length}
                    </span>
                  </div>
                </div>

                {/* Corpo da Coluna */}
                <div className="min-h-0 flex-1 overflow-y-auto space-y-2.5 p-3">
                  {isOverHere && (
                    <div className="rounded-xl border border-dashed border-current/40 px-3 py-2.5 text-center text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                      Solte aqui para mover para {col.titulo}
                    </div>
                  )}

                  {lista.length === 0 ? (
                    <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200/90 px-4 text-center dark:border-zinc-800/80">
                      <Inbox className="h-6 w-6 text-zinc-300 dark:text-zinc-700 mb-1.5" />
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-500">
                        Nenhuma demanda em {col.titulo.toLowerCase()}
                      </p>
                    </div>
                  ) : (
                    lista.map((demanda) =>
                      renderDemandaCard(demanda, { compact: true })
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* VISÃO FOCADA DE UMA DAS 5 ABAS */
        <motion.div
          data-tour="planner-lista"
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {(() => {
            const colAtual = COLUNAS_MAP[activeTab] || COLUNAS_KANBAN[0];
            const ColIcon = colAtual.icone;
            const lista = demandasPorStatus[colAtual.id] || [];

            return (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800/80 dark:bg-zinc-900/50">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-lg",
                        colAtual.iconBoxClass
                      )}
                    >
                      <ColIcon className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        Aba: {colAtual.titulo} ({lista.length})
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {colAtual.subtitulo}
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveTab("kanban")}
                    className="h-8 text-xs self-start sm:self-auto"
                  >
                    <SquareKanban className="h-3.5 w-3.5" />
                    Ver Quadro Kanban Completo
                  </Button>
                </div>

                {lista.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-white/50 py-20 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
                    <Inbox className="h-10 w-10 text-zinc-300 dark:text-zinc-700 mb-3" />
                    <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      Nenhuma demanda encontrada em {colAtual.titulo}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
                      {permissoes.podeSolicitar
                        ? "Você pode registrar uma nova demanda clicando no botão Nova Demanda no topo da página."
                        : "Não há itens correspondentes aos filtros selecionados nesta etapa."}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {lista.map((demanda) =>
                      renderDemandaCard(demanda, { compact: false })
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </motion.div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE MOVIMENTAÇÃO + MENSAGEM OPCIONAL PARA O USUÁRIO */}
      <AnimatePresence>
        {moveModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!submittingMove) {
                  setMoveModal(null);
                  setMoveMensagem("");
                }
              }}
              className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            >
              <form onSubmit={handleConfirmMove} className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {moveModal.demanda.protocolo}
                    </span>
                    <h3 className="text-lg font-bold tracking-tight">
                      {moveModal.demanda.status === "pendentes" &&
                      moveModal.novoStatus === "aprovadas"
                        ? "Aprovar Demanda"
                        : moveModal.novoStatus === "concluidas"
                        ? "Concluir Demanda"
                        : "Mover Demanda de Etapa"}
                    </h3>
                  </div>

                  <button
                    type="button"
                    disabled={submittingMove}
                    onClick={() => {
                      setMoveModal(null);
                      setMoveMensagem("");
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Resumo da Demanda e Transição Visual */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3.5 space-y-3 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                    {moveModal.demanda.titulo}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold",
                        COLUNAS_MAP[moveModal.demanda.status]?.badgeClass
                      )}
                    >
                      {COLUNAS_MAP[moveModal.demanda.status]?.titulo}
                    </span>

                    <ArrowRight className="h-4 w-4 text-zinc-400" />

                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold",
                        COLUNAS_MAP[moveModal.novoStatus]?.badgeClass
                      )}
                    >
                      {COLUNAS_MAP[moveModal.novoStatus]?.titulo}
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Solicitante{" "}
                    <strong className="text-zinc-700 dark:text-zinc-200">
                      {moveModal.demanda.nomeSolicitante}
                    </strong>{" "}
                    será avisado automaticamente sobre a{" "}
                    {moveModal.novoStatus === "concluidas"
                      ? "conclusão"
                      : "alteração"}{" "}
                    desta demanda.
                  </p>
                </div>

                {/* Mensagem Opcional ao Solicitante */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="move-mensagem" className="text-xs font-semibold">
                      Mensagem para o solicitante{" "}
                      <span className="font-normal text-zinc-400">
                        (opcional)
                      </span>
                    </Label>
                    {moveMensagem && (
                      <button
                        type="button"
                        onClick={() => setMoveMensagem("")}
                        className="text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>

                  <textarea
                    id="move-mensagem"
                    rows={3}
                    value={moveMensagem}
                    onChange={(e) => setMoveMensagem(e.target.value)}
                    placeholder="Escreva uma observação, retorno técnico ou orientação para quem abriu a demanda..."
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:ring-zinc-300 resize-none"
                  />

                  {/* Sugestões Rápidas de Mensagem */}
                  {Array.isArray(
                    SUGESTOES_MENSAGEM_POR_ETAPA[moveModal.novoStatus]
                  ) && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {SUGESTOES_MENSAGEM_POR_ETAPA[moveModal.novoStatus].map(
                        (sug, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setMoveMensagem(sug)}
                            className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-left text-[11px] text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            + {sug}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submittingMove}
                    onClick={() => {
                      setMoveModal(null);
                      setMoveMensagem("");
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={submittingMove}>
                    {submittingMove ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Confirmando...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Confirmar e Notificar
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL DE APROVAÇÃO / RECUSA DOS TESTES EM HOMOLOGAÇÃO */}
      <AnimatePresence>
        {reviewModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!submittingReview) {
                  setReviewModal(null);
                  setReviewMotivo("");
                }
              }}
              className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            >
              <form onSubmit={handleConfirmReview} className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {reviewModal.demanda.protocolo}
                    </span>
                    <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                      {reviewModal.aprovada ? (
                        <>
                          <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                          Aprovar Testes em Homologação
                        </>
                      ) : (
                        <>
                          <XCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
                          Recusar Testes em Homologação
                        </>
                      )}
                    </h3>
                  </div>

                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => {
                      setReviewModal(null);
                      setReviewMotivo("");
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div
                  className={cn(
                    "rounded-xl border p-3.5 space-y-2",
                    reviewModal.aprovada
                      ? "border-emerald-500/35 bg-emerald-500/10 dark:border-emerald-500/30 dark:bg-emerald-950/30"
                      : "border-red-500/35 bg-red-500/10 dark:border-red-500/30 dark:bg-red-950/30"
                  )}
                >
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                    {reviewModal.demanda.titulo}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">
                    {reviewModal.aprovada
                      ? "A demanda ficará destacada para o desenvolvedor finalizar e publicar em produção."
                      : "A equipe de desenvolvimento será notificada com o status Revisado (recusado) para realizar os ajustes."}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="review-motivo" className="text-xs font-semibold">
                      {reviewModal.aprovada
                        ? "Observação da validação"
                        : "Motivo da recusa"}{" "}
                      <span className="font-normal text-zinc-400">
                        (opcional)
                      </span>
                    </Label>
                    {reviewMotivo && (
                      <button
                        type="button"
                        onClick={() => setReviewMotivo("")}
                        className="text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>

                  <textarea
                    id="review-motivo"
                    rows={3}
                    maxLength={2000}
                    value={reviewMotivo}
                    onChange={(e) => setReviewMotivo(e.target.value)}
                    placeholder={
                      reviewModal.aprovada
                        ? "Ex.: Testado em homologação conforme solicitado, tudo funcionando corretamente."
                        : "Descreva o porquê da recusa ou o comportamento incorreto encontrado em homologação..."
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:ring-zinc-300 resize-none"
                  />

                  {!reviewModal.aprovada && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {[
                        "Comportamento diferente do solicitado no escopo.",
                        "Erro identificado durante os testes em homologação.",
                        "Necessário ajuste visual ou de validação nos campos.",
                      ].map((sug, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setReviewMotivo(sug)}
                          className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-left text-[11px] text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          + {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submittingReview}
                    onClick={() => {
                      setReviewModal(null);
                      setReviewMotivo("");
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingReview}
                    variant={reviewModal.aprovada ? "default" : "destructive"}
                    className={
                      reviewModal.aprovada
                        ? "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500"
                        : undefined
                    }
                  >
                    {submittingReview ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Enviando...
                      </>
                    ) : reviewModal.aprovada ? (
                      <>
                        <Check className="h-4 w-4" />
                        Confirmar Aprovação
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" />
                        Confirmar Recusa
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SHEET DE NOVA DEMANDA / EDIÇÃO */}
      <Sheet open={formSheetOpen} onOpenChange={setFormSheetOpen}>
        <SheetContent onClose={() => setFormSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <SquareKanban className="h-3.5 w-3.5" />
                {formMode === "create"
                  ? "Solicitação de Demanda"
                  : "Edição de Demanda"}
              </div>
              <SheetTitle>
                {formMode === "create"
                  ? "Registrar Nova Demanda"
                  : "Editar Informações da Demanda"}
              </SheetTitle>
              <SheetDescription>
                Detalhe o objetivo, o módulo relacionado e o comportamento
                esperado para que a equipe de desenvolvimento possa atuar com
                precisão.
              </SheetDescription>
            </SheetHeader>

            <form
              id="planner-demanda-form"
              onSubmit={handleSubmitForm}
              className="space-y-5 pt-1"
            >
              {formMode === "create" && (
                <div
                  className={cn(
                    "flex items-start gap-2.5 rounded-xl border p-3.5 text-xs",
                    permissoes.podeAprovar
                      ? "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300"
                  )}
                >
                  <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {permissoes.podeAprovar
                      ? "Aprovação direta habilitada: como você possui permissão de aprovação, esta demanda entrará automaticamente na etapa Aprovadas."
                      : "Após o envio, sua demanda será registrada na etapa Pendentes e você será notificado a cada avanço no quadro."}
                  </span>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="demanda-titulo">Título da Demanda</Label>
                <Input
                  id="demanda-titulo"
                  type="text"
                  required
                  minLength={5}
                  maxLength={160}
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex.: Filtro por período na exportação de relatórios de manutenção"
                />
              </div>

              {/* Tipo de Demanda */}
              <div className="space-y-2">
                <Label>Classificação</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {TIPOS_DEMANDA.map((item) => {
                    const active = tipoDemanda === item.value;
                    const Icone = item.icone;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setTipoDemanda(item.value)}
                        className={cn(
                          "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer",
                          active
                            ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                            : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        )}
                      >
                        <Icone className="h-4 w-4 shrink-0 mt-0.5 opacity-85" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold leading-tight">
                            {item.label}
                          </p>
                          <p
                            className={cn(
                              "text-[11px] mt-0.5 leading-snug",
                              active
                                ? "text-zinc-300 dark:text-zinc-600"
                                : "text-zinc-500 dark:text-zinc-400"
                            )}
                          >
                            {item.descricao}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Módulo e Prioridade */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="demanda-modulo">Módulo do Sistema</Label>
                  <SearchableSelect
                    id="demanda-modulo"
                    value={modulo}
                    onValueChange={(val) =>
                      setModulo(val || "Geral / Plataforma")
                    }
                    options={OPCOES_MODULOS}
                    placeholder="Selecione o módulo..."
                    searchPlaceholder="Buscar módulo..."
                  />
                </div>

                <div className="space-y-2">
                  <Label>Prioridade</Label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {PRIORIDADES.map((p) => {
                      const active = prioridade === p.value;
                      return (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => setPrioridade(p.value)}
                          className={cn(
                            "flex h-10 items-center justify-center rounded-lg border text-xs font-semibold transition-all cursor-pointer",
                            active
                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                              : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                          )}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Descrição Detalhada */}
              <div className="space-y-2">
                <Label htmlFor="demanda-descricao">Descrição Detalhada</Label>
                <textarea
                  id="demanda-descricao"
                  required
                  rows={6}
                  maxLength={5000}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Explique a necessidade operacional, regras envolvidas, telas impactadas ou passos para reproduzir o problema..."
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:ring-zinc-300"
                />
              </div>

              {/* Link de Tela ou Referência (opcional — enviado como tela_ou_link ao Fórum) */}
              <div className="space-y-1.5">
                <Label htmlFor="demanda-link">
                  Link da Tela ou Anexo{" "}
                  <span className="font-normal text-zinc-400">(opcional)</span>
                </Label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <Input
                    id="demanda-link"
                    type="url"
                    maxLength={500}
                    value={telaOuLink}
                    onChange={(e) => setTelaOuLink(e.target.value)}
                    placeholder="https://..."
                    className="pl-9"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Informe apenas links http/https (sem usuário ou senha). Nunca
                  insira senhas, tokens ou credenciais na descrição ou no link.
                </p>
              </div>
            </form>
          </div>

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submittingForm}
              onClick={() => setFormSheetOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="planner-demanda-form"
              disabled={submittingForm}
            >
              {submittingForm ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : formMode === "create" ? (
                <>
                  <Plus className="h-4 w-4" />
                  Registrar Demanda
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  Salvar Alterações
                </>
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* SHEET DE DETALHES, MOVIMENTAÇÃO E LINHA DO TEMPO DA DEMANDA */}
      <Sheet open={detailSheetOpen} onOpenChange={setDetailSheetOpen}>
        <SheetContent onClose={() => setDetailSheetOpen(false)}>
          {selectedDemanda ? (
            <>
              <div className="space-y-6">
                <SheetHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-xs font-bold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                      {selectedDemanda.protocolo}
                    </span>

                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                        COLUNAS_MAP[selectedDemanda.status]?.badgeClass
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          COLUNAS_MAP[selectedDemanda.status]?.dotClass
                        )}
                      />
                      {COLUNAS_MAP[selectedDemanda.status]?.titulo}
                    </span>

                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                        PRIORIDADES_MAP[selectedDemanda.prioridade]?.badgeClass
                      )}
                    >
                      Prioridade{" "}
                      {PRIORIDADES_MAP[selectedDemanda.prioridade]?.label}
                    </span>
                  </div>

                  <SheetTitle className="pt-1 leading-snug">
                    {selectedDemanda.titulo}
                  </SheetTitle>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                        TIPOS_DEMANDA_MAP[selectedDemanda.tipoDemanda]
                          ?.badgeClass
                      )}
                    >
                      {TIPOS_DEMANDA_MAP[selectedDemanda.tipoDemanda]?.label}
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
                      <Layers className="h-3.5 w-3.5" />
                      {selectedDemanda.modulo}
                    </span>
                  </div>
                </SheetHeader>

                {/* Painel de Homologação (quando em Revisão ou já validada em homologação) */}
                {(selectedDemanda.status === "em_revisao" ||
                  selectedDemanda.revisaoAprovada !== null) && (
                  <div
                    className={cn(
                      "rounded-xl border p-4 space-y-3",
                      selectedDemanda.revisaoAprovada === true
                        ? "border-emerald-500/50 bg-emerald-500/10 dark:border-emerald-400/40 dark:bg-emerald-950/30"
                        : selectedDemanda.revisaoAprovada === false
                        ? "border-red-500/50 bg-red-500/10 dark:border-red-400/40 dark:bg-red-950/30"
                        : "border-purple-500/35 bg-purple-500/10 dark:border-purple-400/30 dark:bg-purple-500/15"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        {selectedDemanda.revisaoAprovada === true ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                        ) : selectedDemanda.revisaoAprovada === false ? (
                          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                        ) : (
                          <FlaskConical className="h-5 w-5 shrink-0 mt-0.5 text-purple-700 dark:text-purple-300" />
                        )}
                        <div className="space-y-1">
                          <h4
                            className={cn(
                              "text-sm font-bold leading-tight",
                              selectedDemanda.revisaoAprovada === true
                                ? "text-emerald-800 dark:text-emerald-200"
                                : selectedDemanda.revisaoAprovada === false
                                ? "text-red-800 dark:text-red-200"
                                : "text-purple-900 dark:text-purple-100"
                            )}
                          >
                            {selectedDemanda.revisaoAprovada === true
                              ? "Homologação Aprovada — Pronta para Produção"
                              : selectedDemanda.revisaoAprovada === false
                              ? "Homologação Recusada — Ajustes Necessários"
                              : "Pendente testes em homologação"}
                          </h4>
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                            {selectedDemanda.revisaoAprovada === true
                              ? selectedDemanda.status === "em_revisao"
                                ? "Testes validados em homologação. A demanda está liberada para ser concluída e publicada em produção."
                                : "Demanda validada em homologação antes da conclusão."
                              : selectedDemanda.revisaoAprovada === false
                              ? "Os testes em homologação apontaram necessidade de ajustes antes da ida para produção."
                              : "Esta funcionalidade já está disponível no ambiente de homologação para testes. Valide e aprove ou recuse abaixo."}
                          </p>
                        </div>
                      </div>
                    </div>

                    {selectedDemanda.revisadoPorNome && (
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                        Revisado por{" "}
                        <strong>{selectedDemanda.revisadoPorNome}</strong>
                        {selectedDemanda.revisadoEm
                          ? ` em ${formatFullDateTime(selectedDemanda.revisadoEm)}`
                          : ""}
                      </p>
                    )}

                    {selectedDemanda.revisaoMotivo && (
                      <div className="rounded-lg border border-black/10 bg-white/80 px-3 py-2 text-xs text-zinc-800 dark:border-white/10 dark:bg-zinc-950/70 dark:text-zinc-200">
                        <span className="font-semibold">
                          {selectedDemanda.revisaoAprovada === false
                            ? "Motivo da recusa: "
                            : "Observação: "}
                        </span>
                        {selectedDemanda.revisaoMotivo}
                      </div>
                    )}

                    {selectedDemanda.status === "em_revisao" && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {selectedDemanda.revisaoAprovada === null &&
                          canReviewHomologacao(
                            selectedDemanda,
                            permissoes,
                            usuarioAtual
                          ) && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  iniciarRevisaoHomologacao(selectedDemanda, true)
                                }
                                className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Aprovar Homologação
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() =>
                                  iniciarRevisaoHomologacao(selectedDemanda, false)
                                }
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Recusar Homologação
                              </Button>
                            </>
                          )}

                        {selectedDemanda.revisaoAprovada === true &&
                          permissoes.podeDesenvolver && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                iniciarMovimentacao(selectedDemanda, "concluidas")
                              }
                              className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500"
                            >
                              <Rocket className="h-3.5 w-3.5" />
                              Fechar e Concluir para Produção
                            </Button>
                          )}

                        {selectedDemanda.revisaoAprovada === false && (
                          <>
                            {permissoes.podeDesenvolver && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  iniciarMovimentacao(
                                    selectedDemanda,
                                    "em_andamento"
                                  )
                                }
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Retornar para Em Andamento
                              </Button>
                            )}
                            {canReviewHomologacao(
                              selectedDemanda,
                              permissoes,
                              usuarioAtual
                            ) && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  iniciarRevisaoHomologacao(selectedDemanda, true)
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                                Reavaliar e Aprovar
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Painel de Integração com o Fórum de Demandas */}
                {(() => {
                  const forum = selectedDemanda.forum || {};
                  const badge = getForumBadgeInfo(forum);
                  const evento = forum.ultimoEvento || "";
                  const podeEnviarManual = canResendToForum(
                    selectedDemanda,
                    permissoes,
                    usuarioAtual
                  );
                  const isEnviado = forum.statusEnvio === "enviado";
                  const isErroEnvio =
                    forum.statusEnvio &&
                    !["enviado", "nao_enviado", "nao_configurado"].includes(
                      forum.statusEnvio
                    );

                  return (
                    <div
                      className={cn(
                        "rounded-xl border p-4 space-y-3",
                        evento === "recusada"
                          ? "border-red-500/45 bg-red-500/10 dark:border-red-400/35 dark:bg-red-950/25"
                          : evento === "nao_vai_seguir"
                          ? "border-rose-500/45 bg-rose-500/10 dark:border-rose-400/35 dark:bg-rose-950/25"
                          : evento === "duplicada"
                          ? "border-amber-500/45 bg-amber-500/10 dark:border-amber-400/35 dark:bg-amber-950/25"
                          : evento === "entregue"
                          ? "border-emerald-500/45 bg-emerald-500/10 dark:border-emerald-400/35 dark:bg-emerald-950/25"
                          : evento === "virou_demanda"
                          ? "border-sky-500/40 bg-sky-500/10 dark:border-sky-400/35 dark:bg-sky-950/25"
                          : isErroEnvio
                          ? "border-orange-500/40 bg-orange-500/10 dark:border-orange-400/35 dark:bg-orange-950/25"
                          : "border-zinc-200 bg-zinc-50/80 dark:border-zinc-800 dark:bg-zinc-900/50"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Globe className="h-4 w-4 text-zinc-600 dark:text-zinc-300" />
                          <span className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                            Fórum de Demandas
                          </span>
                        </div>

                        {badge && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                              badge.badgeClass
                            )}
                          >
                            {badge.text}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                        <div className="rounded-lg border border-black/5 bg-white/75 px-2.5 py-1.5 dark:border-white/5 dark:bg-zinc-950/60">
                          <span className="block text-[10px] text-zinc-500 dark:text-zinc-400">
                            ID Externo
                          </span>
                          <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                            {forum.idExterno || selectedDemanda.protocolo}
                          </span>
                        </div>

                        <div className="rounded-lg border border-black/5 bg-white/75 px-2.5 py-1.5 dark:border-white/5 dark:bg-zinc-950/60">
                          <span className="block text-[10px] text-zinc-500 dark:text-zinc-400">
                            Entrada no Fórum
                          </span>
                          <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                            {forum.entradaNumero !== null &&
                            forum.entradaNumero !== undefined
                              ? `#${forum.entradaNumero}`
                              : "—"}
                          </span>
                        </div>

                        <div className="rounded-lg border border-black/5 bg-white/75 px-2.5 py-1.5 dark:border-white/5 dark:bg-zinc-950/60 col-span-2 sm:col-span-1">
                          <span className="block text-[10px] text-zinc-500 dark:text-zinc-400">
                            {evento === "duplicada"
                              ? "Demanda Original"
                              : "Demanda no Fórum"}
                          </span>
                          <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                            {forum.demandaNumero !== null &&
                            forum.demandaNumero !== undefined
                              ? `#${forum.demandaNumero}`
                              : "—"}
                          </span>
                        </div>
                      </div>

                      {evento === "recusada" && forum.motivoRecusa && (
                        <div className="rounded-lg border border-red-500/30 bg-white/85 px-3 py-2 text-xs text-red-900 dark:border-red-400/25 dark:bg-zinc-950/75 dark:text-red-200">
                          <span className="font-semibold">
                            Motivo da recusa na triagem:{" "}
                          </span>
                          {forum.motivoRecusa}
                        </div>
                      )}

                      {evento === "nao_vai_seguir" && (
                        <p className="text-xs text-rose-800/90 dark:text-rose-200/90">
                          Esta demanda foi encerrada no Fórum como &ldquo;Não vai
                          seguir&rdquo;.
                        </p>
                      )}

                      {!isEnviado && forum.ultimoErro && (
                        <div className="rounded-lg border border-orange-500/30 bg-white/85 px-3 py-2 text-xs text-orange-900 dark:border-orange-400/25 dark:bg-zinc-950/75 dark:text-orange-200 space-y-1">
                          <p className="font-semibold">
                            {forum.statusEnvio === "nao_configurado"
                              ? "Integração aguardando configuração"
                              : "Último erro de envio ao Fórum"}
                          </p>
                          <p>{forum.ultimoErro}</p>
                          {forum.proximaTentativaEm && (
                            <p className="text-[11px] opacity-80">
                              Próxima tentativa sugerida:{" "}
                              {formatFullDateTime(forum.proximaTentativaEm)}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <div className="space-x-2">
                          {forum.enviadoEm && (
                            <span>
                              Enviado em {formatFullDateTime(forum.enviadoEm)}
                            </span>
                          )}
                          {forum.ultimoRetornoEm && (
                            <span>
                              • Último retorno em{" "}
                              {formatFullDateTime(forum.ultimoRetornoEm)}
                            </span>
                          )}
                          {!forum.enviadoEm && !forum.ultimoRetornoEm && (
                            <span>
                              {forumConfigurado
                                ? "Ainda não enviado ao Fórum."
                                : "Aguardando configuração das credenciais do Fórum no servidor."}
                            </span>
                          )}
                        </div>

                        {podeEnviarManual && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={resendingForumId === selectedDemanda.id}
                            onClick={() => handleReenviarForum(selectedDemanda)}
                            className="h-7 text-xs"
                          >
                            {resendingForumId === selectedDemanda.id ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Enviando...
                              </>
                            ) : (
                              <>
                                <Send className="h-3 w-3" />
                                {forum.tentativasEnvio > 0
                                  ? "Reenviar ao Fórum"
                                  : "Enviar ao Fórum"}
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Ações de Movimentação Rápida de Etapa (quando permitido) */}
                {canCardBeDragged(selectedDemanda, permissoes) && (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Mover etapa no Kanban
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Notifica o solicitante automaticamente
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {COLUNAS_KANBAN.map((col) => {
                        const isCurrent = selectedDemanda.status === col.id;
                        const allowed = canMoveFromTo(
                          selectedDemanda.status,
                          col.id,
                          permissoes,
                          selectedDemanda
                        );
                        const ColIcon = col.icone;

                        return (
                          <button
                            key={col.id}
                            type="button"
                            disabled={isCurrent || !allowed}
                            onClick={() =>
                              iniciarMovimentacao(selectedDemanda, col.id)
                            }
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all",
                              isCurrent
                                ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 cursor-default"
                                : allowed
                                ? "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-900 cursor-pointer"
                                : "border-zinc-200/60 bg-zinc-100/50 text-zinc-400 opacity-50 dark:border-zinc-800/50 dark:bg-zinc-900/30 dark:text-zinc-600 cursor-not-allowed"
                            )}
                          >
                            <ColIcon className="h-3.5 w-3.5" />
                            {col.titulo}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Descrição Completa */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Descrição da Solicitação
                  </h4>
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 text-sm leading-relaxed text-zinc-800 whitespace-pre-wrap dark:border-zinc-800/80 dark:bg-zinc-900/40 dark:text-zinc-200">
                    {selectedDemanda.descricao}
                  </div>
                  {selectedDemanda.telaOuLink && (
                    <a
                      href={selectedDemanda.telaOuLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-sky-700 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-sky-400 dark:hover:bg-zinc-900"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {selectedDemanda.telaOuLink}
                      </span>
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                    </a>
                  )}
                </div>

                {/* Metadados: Solicitante, Desenvolvedor e Datas */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-zinc-200 p-3.5 space-y-1 dark:border-zinc-800/80">
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" />
                      Solicitante
                    </span>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedDemanda.nomeSolicitante}
                    </p>
                    {selectedDemanda.emailSolicitante && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {selectedDemanda.emailSolicitante}
                      </p>
                    )}
                    {(selectedDemanda.uenSolicitanteNome ||
                      selectedDemanda.diretoriaSolicitanteNome) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {selectedDemanda.uenSolicitanteNome && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                            <Building2 className="h-3 w-3 text-zinc-400" />
                            {selectedDemanda.uenSolicitanteNome}
                          </span>
                        )}
                        {selectedDemanda.diretoriaSolicitanteNome && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                            <Landmark className="h-3 w-3 text-zinc-400" />
                            {selectedDemanda.diretoriaSolicitanteNome}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-zinc-200 p-3.5 space-y-1 dark:border-zinc-800/80">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                        <Wrench className="h-3.5 w-3.5" />
                        Desenvolvedor Responsável
                      </span>

                      {permissoes.podeDesenvolver &&
                        selectedDemanda.devUid !== usuarioAtual.uid && (
                          <button
                            type="button"
                            disabled={assumingId === selectedDemanda.id}
                            onClick={() =>
                              handleAssumirDemanda(selectedDemanda)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-800 hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                          >
                            {assumingId === selectedDemanda.id ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            ) : (
                              <UserCheck className="h-2.5 w-2.5" />
                            )}
                            Assumir
                          </button>
                        )}
                    </div>

                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedDemanda.nomeDev || "Aguardando atribuição"}
                    </p>
                    {selectedDemanda.emailDev && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {selectedDemanda.emailDev}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-zinc-200 p-3.5 space-y-1 dark:border-zinc-800/80">
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Data de Abertura
                    </span>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatFullDateTime(selectedDemanda.dataAbertura)}
                    </p>
                    {selectedDemanda.aprovadoPorNome && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Aprovada por {selectedDemanda.aprovadoPorNome}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-zinc-200 p-3.5 space-y-1 dark:border-zinc-800/80">
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Data de Finalização
                    </span>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedDemanda.dataFinalizacao
                        ? formatFullDateTime(selectedDemanda.dataFinalizacao)
                        : "Em aberto"}
                    </p>
                  </div>
                </div>

                {/* Linha do Tempo / Histórico de Movimentações e Mensagens */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Histórico e Mensagens ({selectedDemanda.historico?.length || 0})
                  </h4>

                  <div className="relative space-y-3 pl-4 border-l-2 border-zinc-200 dark:border-zinc-800">
                    {(selectedDemanda.historico || [])
                      .slice()
                      .reverse()
                      .map((ev) => {
                        const paraCol = ev.paraStatus
                          ? COLUNAS_MAP[ev.paraStatus]
                          : null;
                        const deCol = ev.deStatus
                          ? COLUNAS_MAP[ev.deStatus]
                          : null;

                        return (
                          <div
                            key={ev.id}
                            className="relative rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800/80 dark:bg-zinc-900/40"
                          >
                            <span className="absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full border-2 border-white bg-zinc-400 dark:border-zinc-950 dark:bg-zinc-500" />

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                {ev.autorNome}
                              </span>
                              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                {formatFullDateTime(ev.data)}
                              </span>
                            </div>

                            {ev.tipo === "abertura" ? (
                              <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                                Abriu a demanda em{" "}
                                <strong>{paraCol?.titulo || ev.paraStatus}</strong>
                              </p>
                            ) : ev.tipo === "atribuicao" ||
                              ev.tipo === "forum_envio" ? (
                              <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                                {ev.mensagem}
                              </p>
                            ) : ev.tipo === "forum_retorno" ? (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold",
                                    FORUM_EVENTO_BADGE[ev.forumEvento]
                                      ?.badgeClass ||
                                      "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                                  )}
                                >
                                  <Globe className="h-3 w-3" />
                                  Fórum •{" "}
                                  {FORUM_EVENTO_BADGE[ev.forumEvento]?.label ||
                                    ev.forumEvento ||
                                    "Retorno"}
                                </span>
                                {deCol &&
                                  paraCol &&
                                  ev.deStatus !== ev.paraStatus && (
                                    <>
                                      <span
                                        className={cn(
                                          "rounded-full border px-2 py-0.5 font-medium",
                                          deCol.badgeClass
                                        )}
                                      >
                                        {deCol.titulo}
                                      </span>
                                      <ArrowRight className="h-3 w-3 text-zinc-400" />
                                      <span
                                        className={cn(
                                          "rounded-full border px-2 py-0.5 font-semibold",
                                          paraCol.badgeClass
                                        )}
                                      >
                                        {paraCol.titulo}
                                      </span>
                                    </>
                                  )}
                              </div>
                            ) : ev.tipo === "revisao_homologacao" ? (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold",
                                    ev.revisaoAprovada
                                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-300"
                                      : "border-red-500/40 bg-red-500/15 text-red-700 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-300"
                                  )}
                                >
                                  {ev.revisaoAprovada ? (
                                    <CheckCircle2 className="h-3 w-3" />
                                  ) : (
                                    <XCircle className="h-3 w-3" />
                                  )}
                                  {ev.revisaoAprovada
                                    ? "Homologação Aprovada"
                                    : "Homologação Recusada"}
                                </span>
                              </div>
                            ) : (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                {deCol && (
                                  <span
                                    className={cn(
                                      "rounded-full border px-2 py-0.5 font-medium",
                                      deCol.badgeClass
                                    )}
                                  >
                                    {deCol.titulo}
                                  </span>
                                )}
                                <ArrowRight className="h-3 w-3 text-zinc-400" />
                                {paraCol && (
                                  <span
                                    className={cn(
                                      "rounded-full border px-2 py-0.5 font-semibold",
                                      paraCol.badgeClass
                                    )}
                                  >
                                    {paraCol.titulo}
                                  </span>
                                )}
                              </div>
                            )}

                            {ev.mensagem &&
                              ev.tipo !== "atribuicao" &&
                              ev.tipo !== "forum_envio" && (
                                <div className="mt-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                                  {ev.mensagem}
                                </div>
                              )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>

              <SheetFooter className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {((selectedDemanda.solicitanteUid === usuarioAtual.uid &&
                    selectedDemanda.status === "pendentes" &&
                    permissoes.podeSolicitar) ||
                    (permissoes.podeVerTodas &&
                      permissoes.podeAprovar &&
                      permissoes.podeDesenvolver)) && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={deletingId === selectedDemanda.id}
                      onClick={() => handleExcluirDemanda(selectedDemanda)}
                    >
                      {deletingId === selectedDemanda.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Excluir
                    </Button>
                  )}

                  {((selectedDemanda.solicitanteUid === usuarioAtual.uid &&
                    selectedDemanda.status === "pendentes" &&
                    permissoes.podeSolicitar) ||
                    permissoes.podeDesenvolver ||
                    permissoes.podeAprovar) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEditSheet(selectedDemanda)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar Dados
                    </Button>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDetailSheetOpen(false)}
                >
                  Fechar
                </Button>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
