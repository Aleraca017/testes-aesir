"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ClipboardList,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  Clock,
  Coins,
  FileQuestion,
  HelpCircle,
  Type,
  AlignLeft,
  Calendar,
  Link as LinkIcon,
  Check,
  CheckCircle2,
  Tag,
  X,
  Layers,
  Map as MapIcon,
  Network,
  ListChecks,
  MapPin,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
  ShieldAlert,
  FolderPlus,
  Settings2,
  GitBranch,
  SkipForward,
  ChevronRight,
  Lock,
  Palette,
  RotateCcw,
} from "lucide-react";
import {
  STATUS_MACRO_OPCOES,
  TRILHA_CORES,
  INITIAL_TRILHA_STATUS,
  createStarterTrilhaEtapas,
  getTrilhaColorConfig,
  getStatusMacroConfig,
  isTrilhaPersonalizadaAtiva,
  sanitizeTrilhaStatus,
  sanitizeTiposConclusaoSubstatus,
} from "@/lib/solicitacao-trilha";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const TIPOS_RESPOSTA = [
  {
    value: "texto_curto",
    label: "Texto Curto",
    icon: Type,
    description: "Linha única para respostas breves",
  },
  {
    value: "texto_longo",
    label: "Texto Longo",
    icon: AlignLeft,
    description: "Parágrafo ou descrição detalhada",
  },
  {
    value: "data",
    label: "Data",
    icon: Calendar,
    description: "Seleção de dia, mês e ano",
  },
  {
    value: "link",
    label: "Link",
    icon: LinkIcon,
    description: "URL ou endereço externo",
  },
];

const RESOURCES_DEFINICAO = [
  {
    chave: "mapaInterativo",
    nome: "Mapa Interativo",
    descricao: "Visualização geográfica, coordenadas e marcação em mapa.",
    icone: MapIcon,
  },
  {
    chave: "yggdrasil",
    nome: "Yggdrasil",
    descricao: "Grafo de vínculos, conexões e árvore de relacionamentos.",
    icone: Network,
  },
  {
    chave: "checklistInicial",
    nome: "Checklist Inicial",
    descricao: "Etapas preliminares e verificação inicial da solicitação.",
    icone: ListChecks,
  },
  {
    chave: "estadoCidade",
    nome: "Estado e Cidade",
    descricao: "Campos padronizados de UF e município da ocorrência.",
    icone: MapPin,
  },
];

const INITIAL_RESOURCES = {
  mapaInterativo: false,
  yggdrasil: false,
  checklistInicial: false,
  estadoCidade: false,
};

const CRITICIDADES_OPCOES = [
  {
    value: "baixa",
    label: "Baixa",
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    activeClass:
      "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950",
  },
  {
    value: "media",
    label: "Média",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    activeClass:
      "border-amber-500 bg-amber-500 text-white dark:border-amber-500 dark:bg-amber-500 dark:text-zinc-950",
  },
  {
    value: "alta",
    label: "Alta",
    badgeClass:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    activeClass:
      "border-orange-600 bg-orange-600 text-white dark:border-orange-500 dark:bg-orange-500 dark:text-zinc-950",
  },
  {
    value: "critica",
    label: "Crítica",
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
    activeClass:
      "border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-500 dark:text-white",
  },
];

const CONSIDERACAO_FINANCEIRA_OPCOES = [
  { value: "inicio", label: "Início" },
  { value: "fim", label: "Fim" },
];

export default function GerenciaSolicitacoesPage() {
  const { apiFetch } = useApiAuth();
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  // Permissão ativa do usuário logado (inclusive para perfil 'adm')
  const podeGerenciarSolicitacoes = Boolean(
    minhasPermissoes?.gerenciar_solicitacoes
  );

  // Estado da Sheet (Criação e Edição)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedSolicitacao, setSelectedSolicitacao] = useState(null);

  // Campos do formulário
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [slaPadrao, setSlaPadrao] = useState("24");
  const [valorPadrao, setValorPadrao] = useState("0");
  const [consideracaoFinanceira, setConsideracaoFinanceira] = useState("inicio");
  const [perguntas, setPerguntas] = useState([]);
  const [tiposConclusao, setTiposConclusao] = useState([]);
  const [tiposConclusaoSubstatus, setTiposConclusaoSubstatus] = useState({});
  const [novoTipoConclusaoInput, setNovoTipoConclusaoInput] = useState("");
  const [resources, setResources] = useState({ ...INITIAL_RESOURCES });
  const [checklist, setChecklist] = useState([]);
  const [checklistSheetOpen, setChecklistSheetOpen] = useState(false);
  const [trilhaStatus, setTrilhaStatus] = useState({ ...INITIAL_TRILHA_STATUS });
  const [trilhaSheetOpen, setTrilhaSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Dialog de Nova Pergunta da Solicitação (com rascunho persistido se clicar fora)
  const [solicPerguntaDialogOpen, setSolicPerguntaDialogOpen] = useState(false);
  const [draftSolicPergunta, setDraftSolicPergunta] = useState({
    titulo: "",
    tipoResposta: "texto_curto",
    obrigatorio: false,
  });

  // Dialog de Nova Pergunta do Checklist (com rascunho persistido se clicar fora)
  const [checklistPerguntaDialogOpen, setChecklistPerguntaDialogOpen] =
    useState(false);
  const [draftChecklistPergunta, setDraftChecklistPergunta] = useState({
    blocoIdx: 0,
    titulo: "",
    criticidade: "media",
    obrigatorio: true,
  });

  useEscapeToClose(
    Boolean(resources.checklistInicial && checklistSheetOpen),
    () => setChecklistSheetOpen(false)
  );
  useEscapeToClose(
    Boolean(trilhaStatus.ativa && trilhaSheetOpen),
    () => setTrilhaSheetOpen(false)
  );
  useEscapeToClose(checklistPerguntaDialogOpen, () =>
    setChecklistPerguntaDialogOpen(false)
  );
  useEscapeToClose(solicPerguntaDialogOpen, () =>
    setSolicPerguntaDialogOpen(false)
  );

  const carregarSolicitacoes = useCallback(async () => {
    try {
      const response = await apiFetch("/api/gerencia/solicitacoes", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar solicitações", {
          description: data.error || "Não foi possível consultar os registros.",
        });
        setLoadingList(false);
        return;
      }

      setSolicitacoes(data.solicitacoes || []);
      if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
        setMinhasPermissoes(data.minhasPermissoes);
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível buscar a lista de solicitações.",
      });
    } finally {
      setLoadingList(false);
    }
  }, [apiFetch]);

  const handleRefresh = () => {
    setLoadingList(true);
    carregarSolicitacoes();
  };

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch("/api/gerencia/solicitacoes", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (isMounted) {
          if (!response.ok) {
            toast.error("Erro ao carregar solicitações", {
              description:
                data.error || "Não foi possível consultar os registros.",
            });
            setLoadingList(false);
            return;
          }

          setSolicitacoes(data.solicitacoes || []);
          if (
            data.minhasPermissoes &&
            typeof data.minhasPermissoes === "object"
          ) {
            setMinhasPermissoes(data.minhasPermissoes);
          }
          setLoadingList(false);
        }
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível buscar a lista de solicitações.",
          });
          setLoadingList(false);
        }
      }
    }

    initialFetch();

    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  // Abertura para Criação
  const handleOpenCreateSheet = () => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }
    setSheetMode("create");
    setSelectedSolicitacao(null);
    setNome("");
    setDescricao("");
    setSlaPadrao("24");
    setValorPadrao("0");
    setConsideracaoFinanceira("inicio");
    setPerguntas([]);
    setTiposConclusao([]);
    setTiposConclusaoSubstatus({});
    setNovoTipoConclusaoInput("");
    setResources({ ...INITIAL_RESOURCES });
    setChecklist([]);
    setChecklistSheetOpen(false);
    setTrilhaStatus({ ...INITIAL_TRILHA_STATUS });
    setTrilhaSheetOpen(false);
    setSolicPerguntaDialogOpen(false);
    setDraftSolicPergunta({
      titulo: "",
      tipoResposta: "texto_curto",
      obrigatorio: false,
    });
    setChecklistPerguntaDialogOpen(false);
    setDraftChecklistPergunta({
      blocoIdx: 0,
      titulo: "",
      criticidade: "media",
      obrigatorio: true,
    });
    setSheetOpen(true);
  };

  // Abertura para Edição
  const handleOpenEditSheet = (item) => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }
    setSheetMode("edit");
    setSelectedSolicitacao(item);
    setNome(item.nome || "");
    setDescricao(item.descricao || "");
    setSlaPadrao(String(item.slaPadrao ?? 0));
    setValorPadrao(String(item.valorPadrao ?? 0));
    setConsideracaoFinanceira(
      item.consideracaoFinanceira === "fim" ? "fim" : "inicio"
    );
    setPerguntas(
      Array.isArray(item.perguntas)
        ? item.perguntas.map((p) => ({
            titulo: p.titulo || "",
            tipoResposta: p.tipoResposta || "texto_curto",
            obrigatorio: Boolean(p.obrigatorio),
          }))
        : []
    );
    setTiposConclusao(
      Array.isArray(item.tiposConclusao) ? [...item.tiposConclusao] : []
    );
    setTiposConclusaoSubstatus(
      item.tiposConclusaoSubstatus &&
        typeof item.tiposConclusaoSubstatus === "object"
        ? item.tiposConclusaoSubstatus
        : {}
    );
    setNovoTipoConclusaoInput("");
    setResources({
      mapaInterativo: Boolean(item.resources?.mapaInterativo),
      yggdrasil: Boolean(item.resources?.yggdrasil),
      checklistInicial: Boolean(item.resources?.checklistInicial),
      estadoCidade: Boolean(item.resources?.estadoCidade),
    });
    setChecklist(
      Array.isArray(item.checklist)
        ? item.checklist.map((bloco, bIdx) => ({
            id: bloco.id || `bloco_${bIdx + 1}`,
            titulo: bloco.titulo || "",
            criticidade: bloco.criticidade || "media",
            perguntas: Array.isArray(bloco.perguntas)
              ? bloco.perguntas.map((p, pIdx) => ({
                  id: p.id || `perg_${bIdx + 1}_${pIdx + 1}`,
                  titulo: p.titulo || "",
                  criticidade: p.criticidade || "media",
                  obrigatorio: Boolean(p.obrigatorio),
                }))
              : [],
          }))
        : []
    );
    setChecklistSheetOpen(false);
    setTrilhaStatus(sanitizeTrilhaStatus(item.trilhaStatus));
    setTrilhaSheetOpen(false);
    setSolicPerguntaDialogOpen(false);
    setDraftSolicPergunta({
      titulo: "",
      tipoResposta: "texto_curto",
      obrigatorio: false,
    });
    setChecklistPerguntaDialogOpen(false);
    setDraftChecklistPergunta({
      blocoIdx: 0,
      titulo: "",
      criticidade: "media",
      obrigatorio: true,
    });
    setSheetOpen(true);
  };

  // Alternar resource (Map de Resources)
  const handleToggleResource = (chave) => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }
    setResources((prev) => {
      const nextVal = !prev[chave];
      if (chave === "checklistInicial") {
        if (nextVal && checklist.length === 0) {
          setChecklist([
            {
              id: `bloco_${Date.now()}`,
              titulo: "Bloco 1 - Verificação Inicial",
              criticidade: "media",
              perguntas: [],
            },
          ]);
        }
        if (!nextVal) {
          setChecklistSheetOpen(false);
          setChecklistPerguntaDialogOpen(false);
        }
      }
      return {
        ...prev,
        [chave]: nextVal,
      };
    });
  };

  // Gerenciamento de Blocos e Perguntas do Checklist Operacional
  const handleAddBlocoChecklist = () => {
    if (!podeGerenciarSolicitacoes) return;
    setChecklist((prev) => [
      ...prev,
      {
        id: `bloco_${Date.now()}_${prev.length + 1}`,
        titulo: `Bloco ${prev.length + 1}`,
        criticidade: "media",
        perguntas: [],
      },
    ]);
  };

  const handleUpdateBlocoChecklist = (blocoIdx, field, value) => {
    if (!podeGerenciarSolicitacoes) return;
    setChecklist((prev) => {
      const updated = [...prev];
      updated[blocoIdx] = { ...updated[blocoIdx], [field]: value };
      return updated;
    });
  };

  const handleRemoveBlocoChecklist = (blocoIdx) => {
    if (!podeGerenciarSolicitacoes) return;
    setChecklist((prev) => prev.filter((_, idx) => idx !== blocoIdx));
  };

  const handleMoveBlocoChecklist = (blocoIdx, direction) => {
    if (!podeGerenciarSolicitacoes) return;
    setChecklist((prev) => {
      const targetIdx = direction === "up" ? blocoIdx - 1 : blocoIdx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const updated = [...prev];
      const temp = updated[blocoIdx];
      updated[blocoIdx] = updated[targetIdx];
      updated[targetIdx] = temp;
      return updated;
    });
  };

  // Abrir Dialog para adicionar pergunta no bloco do Checklist (mantém rascunho anterior caso não tenha sido limpo)
  const handleOpenAddPerguntaChecklistDialog = (blocoIdx) => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }
    setDraftChecklistPergunta((prev) => ({
      ...prev,
      blocoIdx,
    }));
    setChecklistPerguntaDialogOpen(true);
  };

  const handleConfirmAddPerguntaChecklist = (e) => {
    if (e) e.preventDefault();
    if (!podeGerenciarSolicitacoes) return;

    const trimmed = draftChecklistPergunta.titulo.trim();
    if (!trimmed) {
      toast.error("Informe o título da pergunta", {
        description: "Digite o texto da pergunta do checklist antes de confirmar.",
      });
      return;
    }

    const targetIdx =
      checklist[draftChecklistPergunta.blocoIdx] !== undefined
        ? draftChecklistPergunta.blocoIdx
        : 0;

    setChecklist((prev) => {
      if (prev.length === 0) return prev;
      const updated = [...prev];
      const blocoAtual = updated[targetIdx];
      if (!blocoAtual) return prev;
      const novasPerguntas = [
        ...(blocoAtual.perguntas || []),
        {
          id: `perg_${Date.now()}_${(blocoAtual.perguntas?.length || 0) + 1}`,
          titulo: trimmed,
          criticidade: draftChecklistPergunta.criticidade || "media",
          obrigatorio: Boolean(draftChecklistPergunta.obrigatorio),
        },
      ];
      updated[targetIdx] = { ...blocoAtual, perguntas: novasPerguntas };
      return updated;
    });

    // Limpa rascunho somente após confirmação com sucesso
    setDraftChecklistPergunta((prev) => ({
      blocoIdx: prev.blocoIdx,
      titulo: "",
      criticidade: "media",
      obrigatorio: true,
    }));
    setChecklistPerguntaDialogOpen(false);
  };

  const handleUpdatePerguntaChecklist = (blocoIdx, pergIdx, field, value) => {
    if (!podeGerenciarSolicitacoes) return;
    setChecklist((prev) => {
      const updated = [...prev];
      const blocoAtual = updated[blocoIdx];
      const perguntasAtualizadas = [...(blocoAtual.perguntas || [])];
      perguntasAtualizadas[pergIdx] = {
        ...perguntasAtualizadas[pergIdx],
        [field]: value,
      };
      updated[blocoIdx] = { ...blocoAtual, perguntas: perguntasAtualizadas };
      return updated;
    });
  };

  const handleRemovePerguntaChecklist = (blocoIdx, pergIdx) => {
    if (!podeGerenciarSolicitacoes) return;
    setChecklist((prev) => {
      const updated = [...prev];
      const blocoAtual = updated[blocoIdx];
      updated[blocoIdx] = {
        ...blocoAtual,
        perguntas: (blocoAtual.perguntas || []).filter((_, i) => i !== pergIdx),
      };
      return updated;
    });
  };

  const handleMovePerguntaChecklist = (blocoIdx, pergIdx, direction) => {
    if (!podeGerenciarSolicitacoes) return;
    setChecklist((prev) => {
      const updated = [...prev];
      const blocoAtual = updated[blocoIdx];
      const lista = [...(blocoAtual.perguntas || [])];
      const targetIdx = direction === "up" ? pergIdx - 1 : pergIdx + 1;
      if (targetIdx < 0 || targetIdx >= lista.length) return prev;
      const temp = lista[pergIdx];
      lista[pergIdx] = lista[targetIdx];
      lista[targetIdx] = temp;
      updated[blocoIdx] = { ...blocoAtual, perguntas: lista };
      return updated;
    });
  };

  // Gerenciamento da Trilha Personalizável de Status
  const handleToggleTrilhaAtiva = () => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }

    setTrilhaStatus((prev) => {
      const nextAtiva = !prev.ativa;
      if (nextAtiva) {
        const etapasBase =
          Array.isArray(prev.etapas) && prev.etapas.length >= 2
            ? prev.etapas
            : createStarterTrilhaEtapas();
        setChecklistSheetOpen(false);
        setTrilhaSheetOpen(true);
        return {
          ativa: true,
          etapas: etapasBase,
        };
      }
      setTrilhaSheetOpen(false);
      return {
        ...prev,
        ativa: false,
      };
    });
  };

  const handleAddEtapaTrilha = () => {
    if (!podeGerenciarSolicitacoes) return;
    setTrilhaStatus((prev) => {
      const etapasAtuais =
        Array.isArray(prev.etapas) && prev.etapas.length > 0
          ? prev.etapas
          : createStarterTrilhaEtapas();
      const now = Date.now();
      const colorCycle = ["blue", "indigo", "purple", "cyan", "teal", "orange", "emerald"];
      const corSugerida =
        colorCycle[(etapasAtuais.length - 1) % colorCycle.length] || "blue";

      const novaEtapa = {
        id: `etapa_${now}_${etapasAtuais.length + 1}`,
        ordem: etapasAtuais.length + 1,
        inicial: false,
        pulavel: false,
        opcoes: [
          {
            id: `opt_${now}_${etapasAtuais.length + 1}_1`,
            nome: "",
            statusMacro: "em andamento",
            cor: corSugerida,
            exigeTipoConclusao: false,
          },
        ],
      };

      return {
        ...prev,
        ativa: true,
        etapas: [...etapasAtuais, novaEtapa],
      };
    });
  };

  const handleRemoveEtapaTrilha = (etapaIdx) => {
    if (!podeGerenciarSolicitacoes || etapaIdx <= 0) return;
    setTrilhaStatus((prev) => ({
      ...prev,
      etapas: prev.etapas
        .filter((_, idx) => idx !== etapaIdx)
        .map((et, idx) => ({ ...et, ordem: idx + 1 })),
    }));
  };

  const handleMoveEtapaTrilha = (etapaIdx, direction) => {
    if (!podeGerenciarSolicitacoes || etapaIdx <= 0) return;
    setTrilhaStatus((prev) => {
      const targetIdx = direction === "up" ? etapaIdx - 1 : etapaIdx + 1;
      // Etapa 0 (Pendente) é sempre fixa como inicial
      if (targetIdx < 1 || targetIdx >= prev.etapas.length) return prev;
      const updated = [...prev.etapas];
      const temp = updated[etapaIdx];
      updated[etapaIdx] = updated[targetIdx];
      updated[targetIdx] = temp;
      return {
        ...prev,
        etapas: updated.map((et, idx) => ({ ...et, ordem: idx + 1 })),
      };
    });
  };

  const handleToggleEtapaPulavel = (etapaIdx) => {
    if (!podeGerenciarSolicitacoes || etapaIdx <= 0) return;
    setTrilhaStatus((prev) => {
      const updated = [...prev.etapas];
      if (!updated[etapaIdx]) return prev;
      updated[etapaIdx] = {
        ...updated[etapaIdx],
        pulavel: !updated[etapaIdx].pulavel,
      };
      return { ...prev, etapas: updated };
    });
  };

  const handleAddOpcaoTrilha = (etapaIdx) => {
    if (!podeGerenciarSolicitacoes || etapaIdx <= 0) return;
    setTrilhaStatus((prev) => {
      const updated = [...prev.etapas];
      const etapa = updated[etapaIdx];
      if (!etapa) return prev;
      const now = Date.now();
      const opcoesAtuais = Array.isArray(etapa.opcoes) ? etapa.opcoes : [];
      const fallbackMacro = opcoesAtuais[0]?.statusMacro || "em andamento";
      const usedColors = new Set(opcoesAtuais.map((o) => o.cor));
      const nextColor =
        TRILHA_CORES.find((c) => !usedColors.has(c.id))?.id || "purple";

      updated[etapaIdx] = {
        ...etapa,
        opcoes: [
          ...opcoesAtuais,
          {
            id: `opt_${now}_${etapaIdx + 1}_${opcoesAtuais.length + 1}`,
            nome: "",
            statusMacro: fallbackMacro,
            cor: nextColor,
            exigeTipoConclusao: fallbackMacro === "concluído",
          },
        ],
      };
      return { ...prev, etapas: updated };
    });
  };

  const handleUpdateOpcaoTrilha = (etapaIdx, opcaoIdx, field, value) => {
    if (!podeGerenciarSolicitacoes) return;
    // Na etapa inicial (Pendente), apenas a cor pode ser personalizada
    if (etapaIdx === 0 && field !== "cor") return;
    setTrilhaStatus((prev) => {
      const updated = [...prev.etapas];
      const etapa = updated[etapaIdx];
      if (!etapa) return prev;
      const opcoesAtualizadas = [...(etapa.opcoes || [])];
      if (!opcoesAtualizadas[opcaoIdx]) return prev;
      opcoesAtualizadas[opcaoIdx] = {
        ...opcoesAtualizadas[opcaoIdx],
        [field]: value,
      };
      updated[etapaIdx] = { ...etapa, opcoes: opcoesAtualizadas };
      return { ...prev, etapas: updated };
    });
  };

  const handleRemoveOpcaoTrilha = (etapaIdx, opcaoIdx) => {
    if (!podeGerenciarSolicitacoes || etapaIdx <= 0) return;
    setTrilhaStatus((prev) => {
      const updated = [...prev.etapas];
      const etapa = updated[etapaIdx];
      if (!etapa || (etapa.opcoes?.length || 0) <= 1) return prev;
      updated[etapaIdx] = {
        ...etapa,
        opcoes: etapa.opcoes.filter((_, idx) => idx !== opcaoIdx),
      };
      return { ...prev, etapas: updated };
    });
  };

  // Gerenciamento de Tipos de Conclusão (Array de Strings)
  const handleAddTipoConclusao = () => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }
    const trimmed = novoTipoConclusaoInput.trim();
    if (!trimmed) return;
    if (tiposConclusao.includes(trimmed)) {
      toast.info("Tipo de conclusão já adicionado");
      return;
    }
    setTiposConclusao((prev) => [...prev, trimmed]);
    setNovoTipoConclusaoInput("");
  };

  const handleRemoveTipoConclusao = (index) => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }
    const removed = tiposConclusao[index];
    setTiposConclusao((prev) => prev.filter((_, i) => i !== index));
    if (removed) {
      setTiposConclusaoSubstatus((prev) => {
        const next = { ...prev };
        delete next[removed];
        return next;
      });
    }
  };

  const handleToggleTipoConclusaoSubstatus = (tipo, substatusId) => {
    if (!podeGerenciarSolicitacoes) return;
    setTiposConclusaoSubstatus((prev) => {
      const current = Array.isArray(prev[tipo]) ? prev[tipo] : [];
      const exists = current.includes(substatusId);
      const updated = exists
        ? current.filter((id) => id !== substatusId)
        : [...current, substatusId];
      return {
        ...prev,
        [tipo]: updated,
      };
    });
  };

  // Abrir Dialog para adicionar pergunta dinâmica na Solicitação (preservando rascunho caso tenha fechado clicando fora)
  const handleOpenAddPerguntaDialog = () => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }
    setSolicPerguntaDialogOpen(true);
  };

  const handleConfirmAddPergunta = (e) => {
    if (e) e.preventDefault();
    if (!podeGerenciarSolicitacoes) return;

    const trimmed = draftSolicPergunta.titulo.trim();
    if (!trimmed) {
      toast.error("Informe o título da pergunta", {
        description: "Digite o enunciado da pergunta antes de adicionar.",
      });
      return;
    }

    setPerguntas((prev) => [
      ...prev,
      {
        titulo: trimmed,
        tipoResposta: draftSolicPergunta.tipoResposta || "texto_curto",
        obrigatorio: Boolean(draftSolicPergunta.obrigatorio),
      },
    ]);

    // Reseta o rascunho apenas ao confirmar a inclusão
    setDraftSolicPergunta({
      titulo: "",
      tipoResposta: "texto_curto",
      obrigatorio: false,
    });
    setSolicPerguntaDialogOpen(false);
  };

  // Atualizar campo de pergunta
  const handleUpdatePergunta = (index, field, value) => {
    if (!podeGerenciarSolicitacoes) return;
    setPerguntas((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  // Remover pergunta
  const handleRemovePergunta = (index) => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }
    setPerguntas((prev) => prev.filter((_, i) => i !== index));
  };

  // Submissão do formulário
  const handleSubmitSheet = async (e) => {
    e.preventDefault();

    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }

    setSubmitting(true);

    // Se houver texto digitado no campo de conclusão ainda não adicionado, inclui automaticamente
    const listaConclusoesFinal = [...tiposConclusao];
    const pendingInput = novoTipoConclusaoInput.trim();
    if (pendingInput && !listaConclusoesFinal.includes(pendingInput)) {
      listaConclusoesFinal.push(pendingInput);
    }

    // Valida trilha personalizada quando ativa
    let trilhaFinal = { ativa: false, etapas: [] };
    if (trilhaStatus.ativa) {
      const etapasNaoIniciais = (trilhaStatus.etapas || []).slice(1);
      if (etapasNaoIniciais.length === 0) {
        toast.error("Trilha incompleta", {
          description:
            "Adicione pelo menos uma etapa após 'Pendente' ou volte para o fluxo padrão.",
        });
        setChecklistSheetOpen(false);
        setTrilhaSheetOpen(true);
        setSubmitting(false);
        return;
      }

      const temOpcaoVazia = etapasNaoIniciais.some((et) =>
        (et.opcoes || []).some((op) => !String(op.nome || "").trim())
      );
      if (temOpcaoVazia) {
        toast.error("Substatus sem nome na trilha", {
          description:
            "Preencha o nome de todas as opções de substatus na trilha personalizada antes de salvar.",
        });
        setChecklistSheetOpen(false);
        setTrilhaSheetOpen(true);
        setSubmitting(false);
        return;
      }

      trilhaFinal = sanitizeTrilhaStatus(trilhaStatus);
    }

    const payload = {
      nome,
      descricao,
      slaPadrao: parseInt(slaPadrao, 10) || 0,
      valorPadrao: parseInt(valorPadrao, 10) || 0,
      consideracaoFinanceira:
        consideracaoFinanceira === "fim" ? "fim" : "inicio",
      perguntas,
      tiposConclusao: listaConclusoesFinal,
      tiposConclusaoSubstatus: sanitizeTiposConclusaoSubstatus(
        tiposConclusaoSubstatus,
        listaConclusoesFinal,
        trilhaFinal
      ),
      resources,
      checklist: resources.checklistInicial ? checklist : [],
      trilhaStatus: trilhaFinal,
    };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/gerencia/solicitacoes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data.title || "Erro ao cadastrar",
            {
              description: data.error || "Verifique os campos informados.",
            }
          );
          setSubmitting(false);
          return;
        }

        toast.success("Solicitação configurada com sucesso", {
          description: `${data.solicitacao.nome} cadastrada com ${data.solicitacao.perguntas.length} pergunta(s) e ${data.solicitacao.tiposConclusao?.length || 0} tipo(s) de conclusão.`,
        });

        setSolicitacoes((prev) =>
          [...prev, data.solicitacao].sort((a, b) =>
            a.nome.localeCompare(b.nome, "pt-BR")
          )
        );
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedSolicitacao) {
        const response = await apiFetch("/api/gerencia/solicitacoes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedSolicitacao.id,
            ...payload,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data.title || "Erro ao atualizar",
            {
              description:
                data.error || "Não foi possível salvar as alterações.",
            }
          );
          setSubmitting(false);
          return;
        }

        toast.success("Solicitação atualizada", {
          description: `Configurações de ${nome} salvas com sucesso.`,
        });

        setSolicitacoes((prev) =>
          prev
            .map((item) =>
              item.id === selectedSolicitacao.id
                ? {
                    ...item,
                    ...payload,
                    perguntas: payload.perguntas.filter(
                      (p) => p.titulo.trim().length > 0
                    ),
                    tiposConclusao: listaConclusoesFinal,
                    tiposConclusaoSubstatus:
                      data.tiposConclusaoSubstatus ||
                      payload.tiposConclusaoSubstatus,
                    resources,
                    trilhaStatus: data.trilhaStatus || payload.trilhaStatus,
                    checklist: resources.checklistInicial
                      ? checklist
                          .map((b) => ({
                            ...b,
                            perguntas: (b.perguntas || []).filter(
                              (p) => p.titulo.trim().length > 0
                            ),
                          }))
                          .filter(
                            (b) =>
                              b.titulo.trim().length > 0 ||
                              b.perguntas.length > 0
                          )
                      : [],
                  }
                : item
            )
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        );
        setSheetOpen(false);
      }
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao comunicar com o servidor.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Exclusão de solicitação
  const handleDelete = async (item) => {
    if (!podeGerenciarSolicitacoes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_solicitacoes' habilitada.",
      });
      return;
    }

    setDeletingId(item.id);
    try {
      const response = await apiFetch("/api/gerencia/solicitacoes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Erro ao remover",
          {
            description: data.error || "Tente novamente em instantes.",
          }
        );
        setDeletingId(null);
        return;
      }

      setSolicitacoes((prev) => prev.filter((s) => s.id !== item.id));
      toast.info("Solicitação removida", {
        description: `${item.nome} foi excluída com sucesso.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível concluir a remoção.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const solicitacoesFiltradas = solicitacoes.filter((item) => {
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return true;
    return (
      item.nome?.toLowerCase().includes(termo) ||
      item.descricao?.toLowerCase().includes(termo)
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="solicitacoes-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Processos</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <ClipboardList className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Configuração de Solicitações
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Defina modelos padronizados de solicitações, prazos (SLA), valores, tipos de conclusão e campos de perguntas dinâmicas.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={loadingList}
          >
            <RefreshCw
              className={cn("h-4 w-4", loadingList && "animate-spin")}
            />
            Atualizar
          </Button>

          <Button
            type="button"
            data-tour="solicitacoes-nova"
            onClick={handleOpenCreateSheet}
            disabled={!podeGerenciarSolicitacoes}
            title={
              !podeGerenciarSolicitacoes
                ? "Sem permissão para gerenciar solicitações (gerenciar_solicitacoes = true)"
                : "Nova solicitação"
            }
            className={cn(
              !podeGerenciarSolicitacoes &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Nova Solicitação
          </Button>
        </div>
      </motion.div>

      {/* Tabela Principal (shadcn Table) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div data-tour="solicitacoes-busca" className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por nome ou descrição..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Total: <strong>{solicitacoesFiltradas.length}</strong> modelo(s) configurado(s)
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">
                  Carregando configurações de solicitações...
                </span>
              </div>
            ) : solicitacoesFiltradas.length === 0 ? (
              <div data-tour="solicitacoes-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <ClipboardList className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhuma solicitação configurada
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Nova Solicitação&rdquo; para criar o primeiro modelo de formulário.
                </p>
              </div>
            ) : (
              <div data-tour="solicitacoes-tabela" className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-1/5">Nome</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="w-24">SLA</TableHead>
                      <TableHead className="w-28">Valor</TableHead>
                      <TableHead className="w-40">Recursos</TableHead>
                      <TableHead className="w-36">Trilha</TableHead>
                      <TableHead className="w-36">Conclusões</TableHead>
                      <TableHead className="w-24 text-center">Perguntas</TableHead>
                      <TableHead className="text-right w-40">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {solicitacoesFiltradas.map((s) => {
                      const isDeleting = deletingId === s.id;
                      const qtdPerguntas = Array.isArray(s.perguntas)
                        ? s.perguntas.length
                        : 0;
                      const conclusoes = Array.isArray(s.tiposConclusao)
                        ? s.tiposConclusao
                        : [];
                      const recursosAtivos = RESOURCES_DEFINICAO.filter(
                        (r) => Boolean(s.resources?.[r.chave])
                      );

                      return (
                        <TableRow key={s.id}>
                          {/* Nome */}
                          <TableCell className="font-semibold text-zinc-900 dark:text-zinc-100 align-top">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                <ClipboardList className="h-4 w-4" />
                              </div>
                              <span className="truncate">{s.nome}</span>
                            </div>
                          </TableCell>

                          {/* Descrição */}
                          <TableCell className="text-zinc-600 dark:text-zinc-400 text-xs align-top">
                            {s.descricao || (
                              <span className="italic text-zinc-400">
                                Sem descrição informada
                              </span>
                            )}
                          </TableCell>

                          {/* SLA Padrão */}
                          <TableCell className="text-xs align-top">
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                              <Clock className="h-3 w-3 text-zinc-500" />
                              {s.slaPadrao}h
                            </span>
                          </TableCell>

                          {/* Valor Padrão */}
                          <TableCell className="text-xs align-top">
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                <Coins className="h-3 w-3 text-amber-500" />
                                R$ {s.valorPadrao.toLocaleString("pt-BR")}
                              </span>
                              <span className="inline-flex items-center rounded-md border border-zinc-200/80 bg-zinc-100/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
                                {s.consideracaoFinanceira === "fim"
                                  ? "Fim"
                                  : "Início"}
                              </span>
                            </div>
                          </TableCell>

                          {/* Recursos (Resources Map) */}
                          <TableCell className="text-xs align-top">
                            {recursosAtivos.length === 0 ? (
                              <span className="italic text-zinc-400 text-[11px]">
                                Nenhum
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {recursosAtivos.map((rec) => {
                                  const Icon = rec.icone;
                                  return (
                                    <span
                                      key={rec.chave}
                                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                                    >
                                      <Icon className="h-3 w-3 text-zinc-500" />
                                      {rec.nome}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </TableCell>

                          {/* Trilha de Status */}
                          <TableCell className="text-xs align-top">
                            {isTrilhaPersonalizadaAtiva(s.trilhaStatus) ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                                  <GitBranch className="h-3 w-3 shrink-0" />
                                  Personalizada ({s.trilhaStatus.etapas.length})
                                </span>
                                <div className="flex flex-wrap items-center gap-1">
                                  {s.trilhaStatus.etapas.slice(0, 4).map((et) =>
                                    (et.opcoes || []).slice(0, 2).map((op) => {
                                      const c = getTrilhaColorConfig(op.cor);
                                      return (
                                        <span
                                          key={op.id}
                                          title={`${op.nome} (${getStatusMacroConfig(op.statusMacro).label})`}
                                          className={cn(
                                            "h-2 w-2 rounded-full",
                                            c.dotClass
                                          )}
                                        />
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                                Padrão
                              </span>
                            )}
                          </TableCell>

                          {/* Tipos de Conclusão */}
                          <TableCell className="text-xs align-top">
                            {conclusoes.length === 0 ? (
                              <span className="italic text-zinc-400 text-[11px]">
                                Nenhum
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {conclusoes.map((c, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                                  >
                                    {c}
                                  </span>
                                ))}
                              </div>
                            )}
                          </TableCell>

                          {/* Quantidade de Perguntas */}
                          <TableCell className="text-center align-top">
                            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300">
                              <FileQuestion className="h-3 w-3 text-zinc-500" />
                              {qtdPerguntas}
                            </span>
                          </TableCell>

                          {/* Ações */}
                          <TableCell className="text-right align-top">
                            <div className="inline-flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!podeGerenciarSolicitacoes}
                                onClick={() => handleOpenEditSheet(s)}
                                title={
                                  !podeGerenciarSolicitacoes
                                    ? "Sem permissão para editar solicitações (gerenciar_solicitacoes = true)"
                                    : "Editar solicitação"
                                }
                                className={cn(
                                  "h-8 px-3 text-xs",
                                  !podeGerenciarSolicitacoes &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </Button>

                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isDeleting || !podeGerenciarSolicitacoes}
                                onClick={() => handleDelete(s)}
                                title={
                                  !podeGerenciarSolicitacoes
                                    ? "Sem permissão para excluir solicitações (gerenciar_solicitacoes = true)"
                                    : "Excluir solicitação"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarSolicitacoes &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </div>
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
      </motion.div>

      {/* Sheet de Metade da Tela (lg:w-1/2) para Criação e Edição + Sheet Lateral de Checklist Operacional */}
      <Sheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) {
            setChecklistSheetOpen(false);
            setTrilhaSheetOpen(false);
            setSolicPerguntaDialogOpen(false);
            setChecklistPerguntaDialogOpen(false);
          }
        }}
      >
        <AnimatePresence>
          {resources.checklistInicial && checklistSheetOpen && (
            <motion.div
              key="checklist-side-sheet"
              initial={{ x: "100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              role="dialog"
              aria-label="Configuração do Checklist Operacional"
              className="fixed inset-y-0 left-0 lg:right-1/2 z-50 flex h-full w-full lg:w-1/2 flex-col justify-between border-r border-zinc-200 bg-zinc-50/95 p-6 sm:p-8 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950/95 dark:text-zinc-50 overflow-y-auto backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => setChecklistSheetOpen(false)}
                aria-label="Fechar configuração do checklist"
                className="absolute top-6 right-6 flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="space-y-6">
                <SheetHeader className="pr-12">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                      <ListChecks className="h-3.5 w-3.5" />
                      Recurso Ativo &bull; Checklist Operacional
                    </div>
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {checklist.length} bloco(s) &bull;{" "}
                      {checklist.reduce(
                        (acc, b) => acc + (b.perguntas?.length || 0),
                        0
                      )}{" "}
                      pergunta(s)
                    </span>
                  </div>
                  <SheetTitle>Configuração do Checklist Inicial</SheetTitle>
                  <SheetDescription>
                    Organize as perguntas do checklist divididas em blocos, defina a criticidade de cada bloco e pergunta, e reordene os itens conforme a prioridade operacional.
                  </SheetDescription>
                </SheetHeader>

                {/* Barra de Ação: Novo Bloco */}
                <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-3.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Blocos do Checklist
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Agrupe perguntas por etapa ou tema com criticidades específicas.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddBlocoChecklist}
                    disabled={!podeGerenciarSolicitacoes}
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    Novo Bloco
                  </Button>
                </div>

                {/* Lista de Blocos do Checklist */}
                {checklist.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 py-14 px-6 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
                    <ListChecks className="h-9 w-9 text-zinc-400 mb-2" />
                    <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      Nenhum bloco configurado no checklist
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
                      Clique em &ldquo;Novo Bloco&rdquo; acima para criar seções de verificação e adicionar perguntas com criticidade.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {checklist.map((bloco, blocoIdx) => {
                      const critBlocoObj =
                        CRITICIDADES_OPCOES.find(
                          (c) => c.value === bloco.criticidade
                        ) || CRITICIDADES_OPCOES[1];

                      return (
                        <div
                          key={bloco.id || blocoIdx}
                          className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 space-y-4"
                        >
                          {/* Cabeçalho do Bloco */}
                          <div className="flex flex-col gap-3 border-b border-zinc-100 pb-3.5 dark:border-zinc-800/80">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-zinc-900 text-[11px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
                                  #{blocoIdx + 1}
                                </span>
                                <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                  Bloco de Verificação
                                </span>
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                                    critBlocoObj.badgeClass
                                  )}
                                >
                                  <ShieldAlert className="h-3 w-3" />
                                  Criticidade: {critBlocoObj.label}
                                </span>
                              </div>

                              {/* Ações de Reordenação e Exclusão do Bloco */}
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={
                                    blocoIdx === 0 || !podeGerenciarSolicitacoes
                                  }
                                  onClick={() =>
                                    handleMoveBlocoChecklist(blocoIdx, "up")
                                  }
                                  title="Mover bloco para cima"
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    blocoIdx === checklist.length - 1 ||
                                    !podeGerenciarSolicitacoes
                                  }
                                  onClick={() =>
                                    handleMoveBlocoChecklist(blocoIdx, "down")
                                  }
                                  title="Mover bloco para baixo"
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={!podeGerenciarSolicitacoes}
                                  onClick={() =>
                                    handleRemoveBlocoChecklist(blocoIdx)
                                  }
                                  title="Remover bloco"
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Nome e Criticidade do Bloco */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                              <div className="sm:col-span-7 space-y-1">
                                <Label className="text-[11px] text-zinc-500">
                                  Nome do Bloco
                                </Label>
                                <Input
                                  type="text"
                                  placeholder="Ex.: Validação Documental, Triagem Tática..."
                                  value={bloco.titulo}
                                  onChange={(e) =>
                                    handleUpdateBlocoChecklist(
                                      blocoIdx,
                                      "titulo",
                                      e.target.value
                                    )
                                  }
                                  className="h-8 text-xs"
                                />
                              </div>

                              <div className="sm:col-span-5 space-y-1">
                                <Label className="text-[11px] text-zinc-500">
                                  Criticidade do Bloco
                                </Label>
                                <div className="grid grid-cols-4 gap-1">
                                  {CRITICIDADES_OPCOES.map((crit) => {
                                    const active =
                                      bloco.criticidade === crit.value;
                                    return (
                                      <button
                                        key={crit.value}
                                        type="button"
                                        onClick={() =>
                                          handleUpdateBlocoChecklist(
                                            blocoIdx,
                                            "criticidade",
                                            crit.value
                                          )
                                        }
                                        className={cn(
                                          "h-8 rounded-md border px-1.5 text-[10px] font-semibold transition-all cursor-pointer truncate",
                                          active
                                            ? crit.activeClass
                                            : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800"
                                        )}
                                      >
                                        {crit.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Lista de Perguntas do Bloco */}
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                Perguntas deste Bloco (
                                {bloco.perguntas?.length || 0})
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  handleOpenAddPerguntaChecklistDialog(blocoIdx)
                                }
                                disabled={!podeGerenciarSolicitacoes}
                                className="h-7 px-2.5 text-xs"
                              >
                                <Plus className="h-3 w-3" />
                                Adicionar Pergunta
                              </Button>
                            </div>

                            {!bloco.perguntas ||
                            bloco.perguntas.length === 0 ? (
                              <div className="rounded-lg border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-400 dark:border-zinc-800">
                                Nenhuma pergunta neste bloco. Clique em &ldquo;Adicionar Pergunta&rdquo;.
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {bloco.perguntas.map((perg, pergIdx) => {
                                  const critPergObj =
                                    CRITICIDADES_OPCOES.find(
                                      (c) => c.value === perg.criticidade
                                    ) || CRITICIDADES_OPCOES[1];

                                  return (
                                    <div
                                      key={perg.id || pergIdx}
                                      className="rounded-lg border border-zinc-200/90 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60 space-y-2.5"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                          <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                                            #{blocoIdx + 1}.{pergIdx + 1}
                                          </span>
                                          <span
                                            className={cn(
                                              "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                                              critPergObj.badgeClass
                                            )}
                                          >
                                            <AlertTriangle className="h-2.5 w-2.5" />
                                            {critPergObj.label}
                                          </span>
                                        </div>

                                        {/* Botões de Reordenação e Remoção da Pergunta */}
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={
                                              pergIdx === 0 ||
                                              !podeGerenciarSolicitacoes
                                            }
                                            onClick={() =>
                                              handleMovePerguntaChecklist(
                                                blocoIdx,
                                                pergIdx,
                                                "up"
                                              )
                                            }
                                            title="Subir pergunta"
                                            className="flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                                          >
                                            <ArrowUp className="h-3 w-3" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={
                                              pergIdx ===
                                                bloco.perguntas.length - 1 ||
                                              !podeGerenciarSolicitacoes
                                            }
                                            onClick={() =>
                                              handleMovePerguntaChecklist(
                                                blocoIdx,
                                                pergIdx,
                                                "down"
                                              )
                                            }
                                            title="Descer pergunta"
                                            className="flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                                          >
                                            <ArrowDown className="h-3 w-3" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={!podeGerenciarSolicitacoes}
                                            onClick={() =>
                                              handleRemovePerguntaChecklist(
                                                blocoIdx,
                                                pergIdx
                                              )
                                            }
                                            title="Remover pergunta"
                                            className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
                                          >
                                            <Trash2 className="h-3 w-3" />
                                          </button>
                                        </div>
                                      </div>

                                      {/* Input da Pergunta */}
                                      <Input
                                        type="text"
                                        placeholder="Digite o item ou pergunta de verificação do checklist..."
                                        value={perg.titulo}
                                        onChange={(e) =>
                                          handleUpdatePerguntaChecklist(
                                            blocoIdx,
                                            pergIdx,
                                            "titulo",
                                            e.target.value
                                          )
                                        }
                                        className="h-8 text-xs bg-white dark:bg-zinc-900"
                                      />

                                      {/* Seletor de Criticidade da Pergunta e Obrigatoriedade */}
                                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                        <div className="flex items-center gap-1">
                                          <span className="text-[10px] font-medium text-zinc-500 mr-1">
                                            Criticidade:
                                          </span>
                                          {CRITICIDADES_OPCOES.map((crit) => {
                                            const active =
                                              perg.criticidade === crit.value;
                                            return (
                                              <button
                                                key={crit.value}
                                                type="button"
                                                onClick={() =>
                                                  handleUpdatePerguntaChecklist(
                                                    blocoIdx,
                                                    pergIdx,
                                                    "criticidade",
                                                    crit.value
                                                  )
                                                }
                                                className={cn(
                                                  "rounded border px-2 py-0.5 text-[10px] font-semibold transition-all cursor-pointer",
                                                  active
                                                    ? crit.activeClass
                                                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                                                )}
                                              >
                                                {crit.label}
                                              </button>
                                            );
                                          })}
                                        </div>

                                        <label className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
                                          <input
                                            type="checkbox"
                                            checked={Boolean(perg.obrigatorio)}
                                            onChange={(e) =>
                                              handleUpdatePerguntaChecklist(
                                                blocoIdx,
                                                pergIdx,
                                                "obrigatorio",
                                                e.target.checked
                                              )
                                            }
                                            className="h-3.5 w-3.5 rounded accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                                          />
                                          <span>Item obrigatório</span>
                                        </label>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Dialog Centralizado na Sheet do Checklist para Nova Pergunta */}
              <AnimatePresence>
                {checklistPerguntaDialogOpen && (
                  <div className="fixed inset-0 lg:right-1/2 z-50 flex items-center justify-center p-4 sm:p-6">
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      onClick={() => setChecklistPerguntaDialogOpen(false)}
                      className="fixed inset-0 lg:right-1/2 bg-black/60 backdrop-blur-xs"
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: 8 }}
                      transition={{ duration: 0.18 }}
                      role="dialog"
                      aria-modal="true"
                      className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-zinc-200/80 pb-3 dark:border-zinc-800">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            <ListChecks className="h-3.5 w-3.5" />
                            Nova Pergunta do Checklist
                          </div>
                          <h3 className="text-base font-bold">
                            Adicionar Item de Verificação
                          </h3>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            O rascunho fica salvo caso você feche esta janela sem querer.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setChecklistPerguntaDialogOpen(false)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="space-y-3.5">
                        {/* Seleção de Bloco Alvo */}
                        {checklist.length > 1 && (
                          <div className="space-y-1.5">
                            <Label className="text-xs">Bloco de Destino</Label>
                            <SearchableSelect
                              value={String(draftChecklistPergunta.blocoIdx)}
                              onValueChange={(val) =>
                                setDraftChecklistPergunta((prev) => ({
                                  ...prev,
                                  blocoIdx: Number(val),
                                }))
                              }
                              options={checklist.map((b, idx) => ({
                                value: String(idx),
                                label: `#${idx + 1} - ${
                                  b.titulo || `Bloco ${idx + 1}`
                                }`,
                              }))}
                              placeholder="Selecione o bloco..."
                              searchPlaceholder="Buscar bloco..."
                              emptyMessage="Nenhum bloco encontrado."
                              icon={Layers}
                              className="h-9 text-xs"
                            />
                          </div>
                        )}

                        {/* Enunciado da Pergunta */}
                        <div className="space-y-1.5">
                          <Label className="text-xs">
                            Pergunta / Item de Verificação
                          </Label>
                          <Input
                            type="text"
                            autoFocus
                            placeholder="Ex.: O veículo possui rastreador ativo e testado?"
                            value={draftChecklistPergunta.titulo}
                            onChange={(e) =>
                              setDraftChecklistPergunta((prev) => ({
                                ...prev,
                                titulo: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleConfirmAddPerguntaChecklist();
                              }
                            }}
                            className="h-9 text-xs"
                          />
                        </div>

                        {/* Criticidade da Pergunta */}
                        <div className="space-y-1.5">
                          <Label className="text-xs">
                            Criticidade da Pergunta
                          </Label>
                          <div className="grid grid-cols-4 gap-1.5">
                            {CRITICIDADES_OPCOES.map((crit) => {
                              const active =
                                draftChecklistPergunta.criticidade ===
                                crit.value;
                              return (
                                <button
                                  key={crit.value}
                                  type="button"
                                  onClick={() =>
                                    setDraftChecklistPergunta((prev) => ({
                                      ...prev,
                                      criticidade: crit.value,
                                    }))
                                  }
                                  className={cn(
                                    "h-8 rounded-lg border px-2 text-xs font-semibold transition-all cursor-pointer",
                                    active
                                      ? crit.activeClass
                                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
                                  )}
                                >
                                  {crit.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Obrigatoriedade */}
                        <div className="pt-1">
                          <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={Boolean(
                                draftChecklistPergunta.obrigatorio
                              )}
                              onChange={(e) =>
                                setDraftChecklistPergunta((prev) => ({
                                  ...prev,
                                  obrigatorio: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 rounded accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                            />
                            <span>Verificação obrigatória neste bloco</span>
                          </label>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setChecklistPerguntaDialogOpen(false)}
                        >
                          Fechar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleConfirmAddPerguntaChecklist}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Inserir no Bloco
                        </Button>
                      </div>
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sheet Lateral de Configuração da Trilha Personalizável de Status */}
        <AnimatePresence>
          {trilhaStatus.ativa && trilhaSheetOpen && (
            <motion.div
              key="trilha-side-sheet"
              initial={{ x: "100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              role="dialog"
              aria-label="Configuração da Trilha de Status"
              className="fixed inset-y-0 left-0 lg:right-1/2 z-50 flex h-full w-full lg:w-1/2 flex-col justify-between border-r border-zinc-200 bg-zinc-50/95 p-6 sm:p-8 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950/95 dark:text-zinc-50 overflow-y-auto backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => setTrilhaSheetOpen(false)}
                aria-label="Fechar configuração da trilha"
                className="absolute top-6 right-6 flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="space-y-5">
                <SheetHeader className="pr-12">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                      <GitBranch className="h-3.5 w-3.5" />
                      Trilha Personalizada &bull; Fluxo de Substatus
                    </div>
                    <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      {trilhaStatus.etapas.length} etapa(s) &bull;{" "}
                      {trilhaStatus.etapas.reduce(
                        (acc, et) => acc + (et.opcoes?.length || 0),
                        0
                      )}{" "}
                      substatus
                    </span>
                  </div>
                  <SheetTitle>Configurar Trilha de Status</SheetTitle>
                  <SheetDescription>
                    &ldquo;Pendente&rdquo; é sempre o ponto de partida. Configure livremente as etapas seguintes, defina para qual status macro cada substatus altera, adicione alternativas com &ldquo;OU&rdquo;, marque etapas puláveis e escolha as cores exibidas na tratativa.
                  </SheetDescription>
                </SheetHeader>

                {/* Pré-visualização ao vivo do fluxo configurado */}
                <div className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Pré-visualização na Tratativa
                    </span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                      Suspenso e Cancelado disponíveis a qualquer momento
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {trilhaStatus.etapas.map((etapa, eIdx) => (
                      <React.Fragment key={etapa.id || eIdx}>
                        <div
                          className={cn(
                            "inline-flex flex-wrap items-center gap-1 rounded-lg px-1.5 py-1",
                            (etapa.opcoes?.length || 0) > 1
                              ? "border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/80 dark:bg-zinc-950/60"
                              : ""
                          )}
                        >
                          {(etapa.opcoes || []).map((opt, oIdx) => {
                            const c = getTrilhaColorConfig(opt.cor);
                            return (
                              <React.Fragment key={opt.id || oIdx}>
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                                    c.badgeClass
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "h-1.5 w-1.5 rounded-full shrink-0",
                                      c.dotClass
                                    )}
                                  />
                                  <span>
                                    {opt.nome?.trim() || "Sem nome"}
                                  </span>
                                </span>
                                {oIdx < (etapa.opcoes?.length || 0) - 1 && (
                                  <span className="text-[9px] font-bold uppercase text-zinc-400 px-0.5">
                                    OU
                                  </span>
                                )}
                              </React.Fragment>
                            );
                          })}
                          {etapa.pulavel && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 px-1.5 py-0.5 text-[9px] font-semibold text-zinc-600 dark:text-zinc-300">
                              <SkipForward className="h-2.5 w-2.5" />
                              Pulável
                            </span>
                          )}
                        </div>
                        {eIdx < trilhaStatus.etapas.length - 1 && (
                          <ChevronRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Barra de Ação: Nova Etapa */}
                <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-3.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Etapas da Trilha
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Adicione etapas sequenciais e, dentro delas, uma ou mais opções (OU).
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddEtapaTrilha}
                    disabled={!podeGerenciarSolicitacoes}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Nova Etapa
                  </Button>
                </div>

                {/* Lista de Etapas */}
                <div className="space-y-3.5 pb-6">
                  {trilhaStatus.etapas.map((etapa, etapaIdx) => {
                    const isInicial = etapaIdx === 0 || Boolean(etapa.inicial);
                    const hasOrOptions = (etapa.opcoes?.length || 0) > 1;
                    const isLastEtapa =
                      etapaIdx === trilhaStatus.etapas.length - 1;

                    return (
                      <div
                        key={etapa.id || etapaIdx}
                        className={cn(
                          "rounded-xl border p-4 shadow-xs space-y-3.5",
                          isInicial
                            ? "border-amber-500/35 bg-amber-500/[0.04] dark:border-amber-500/25 dark:bg-amber-500/[0.06]"
                            : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                        )}
                      >
                        {/* Cabeçalho da Etapa */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-zinc-800/80">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-zinc-900 text-[11px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
                              #{etapaIdx + 1}
                            </span>

                            {isInicial ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                                <Lock className="h-3 w-3" />
                                Status Inicial Fixo
                              </span>
                            ) : (
                              <>
                                <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                  Etapa {etapaIdx + 1}
                                </span>
                                {hasOrOptions && (
                                  <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                                    Opções &ldquo;OU&rdquo; (
                                    {etapa.opcoes.length})
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          {/* Controles da Etapa (Pulável, Mover, Excluir) */}
                          {!isInicial && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!podeGerenciarSolicitacoes}
                                onClick={() =>
                                  handleToggleEtapaPulavel(etapaIdx)
                                }
                                title={
                                  etapa.pulavel
                                    ? "Esta etapa pode ser pulada na tratativa (clique para tornar obrigatória)"
                                    : "Esta etapa é obrigatória na sequência (clique para permitir pular)"
                                }
                                className={cn(
                                  "inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-all cursor-pointer",
                                  etapa.pulavel
                                    ? "border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                    : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800"
                                )}
                              >
                                <SkipForward className="h-3 w-3" />
                                {etapa.pulavel ? "Pulável: Sim" : "Pulável: Não"}
                              </button>

                              <button
                                type="button"
                                disabled={
                                  etapaIdx <= 1 || !podeGerenciarSolicitacoes
                                }
                                onClick={() =>
                                  handleMoveEtapaTrilha(etapaIdx, "up")
                                }
                                title="Mover etapa para cima"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  isLastEtapa || !podeGerenciarSolicitacoes
                                }
                                onClick={() =>
                                  handleMoveEtapaTrilha(etapaIdx, "down")
                                }
                                title="Mover etapa para baixo"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={!podeGerenciarSolicitacoes}
                                onClick={() =>
                                  handleRemoveEtapaTrilha(etapaIdx)
                                }
                                title="Remover etapa"
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Opções (Substatus) da Etapa */}
                        <div className="space-y-2.5">
                          {(etapa.opcoes || []).map((opcao, opcaoIdx) => {
                            const corCfg = getTrilhaColorConfig(opcao.cor);
                            const macroCfg = getStatusMacroConfig(
                              opcao.statusMacro
                            );

                            return (
                              <React.Fragment key={opcao.id || opcaoIdx}>
                                {opcaoIdx > 0 && (
                                  <div className="flex items-center gap-2 py-0.5">
                                    <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                                    <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                      OU
                                    </span>
                                    <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                                  </div>
                                )}

                                <div className="rounded-lg border border-zinc-200/90 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60 space-y-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={cn(
                                          "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                          corCfg.badgeClass
                                        )}
                                      >
                                        <span
                                          className={cn(
                                            "h-1.5 w-1.5 rounded-full shrink-0",
                                            corCfg.dotClass
                                          )}
                                        />
                                        <span className="truncate max-w-[140px]">
                                          {opcao.nome?.trim() || "Novo Substatus"}
                                        </span>
                                      </span>
                                      <span className="text-[10px] text-zinc-400">
                                        &rarr; {macroCfg.label}
                                      </span>
                                      {!isInicial &&
                                        (typeof opcao.exigeTipoConclusao ===
                                        "boolean"
                                          ? opcao.exigeTipoConclusao
                                          : opcao.statusMacro ===
                                            "concluído") && (
                                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
                                            <CheckCircle2 className="h-2.5 w-2.5" />
                                            Tipo de conclusão
                                          </span>
                                        )}
                                    </div>

                                    {!isInicial &&
                                      (etapa.opcoes?.length || 0) > 1 && (
                                        <button
                                          type="button"
                                          disabled={!podeGerenciarSolicitacoes}
                                          onClick={() =>
                                            handleRemoveOpcaoTrilha(
                                              etapaIdx,
                                              opcaoIdx
                                            )
                                          }
                                          title="Remover opção"
                                          className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      )}
                                  </div>

                                  {/* Nome e Status Macro */}
                                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                    <div className="sm:col-span-6 space-y-1">
                                      <Label className="text-[11px] text-zinc-500">
                                        Nome do Substatus
                                      </Label>
                                      <Input
                                        type="text"
                                        disabled={isInicial}
                                        placeholder="Ex.: Em Tratativa, Em Campo, Guincho..."
                                        value={opcao.nome}
                                        onChange={(e) =>
                                          handleUpdateOpcaoTrilha(
                                            etapaIdx,
                                            opcaoIdx,
                                            "nome",
                                            e.target.value
                                          )
                                        }
                                        className={cn(
                                          "h-8 text-xs bg-white dark:bg-zinc-900",
                                          isInicial &&
                                            "opacity-75 cursor-not-allowed"
                                        )}
                                      />
                                    </div>

                                    <div className="sm:col-span-6 space-y-1">
                                      <Label className="text-[11px] text-zinc-500">
                                        Altera status principal para
                                      </Label>
                                      <div className="grid grid-cols-3 gap-1">
                                        {STATUS_MACRO_OPCOES.map((macro) => {
                                          const active =
                                            opcao.statusMacro === macro.value;
                                          return (
                                            <button
                                              key={macro.value}
                                              type="button"
                                              disabled={
                                                isInicial ||
                                                !podeGerenciarSolicitacoes
                                              }
                                              onClick={() =>
                                                handleUpdateOpcaoTrilha(
                                                  etapaIdx,
                                                  opcaoIdx,
                                                  "statusMacro",
                                                  macro.value
                                                )
                                              }
                                              title={macro.description}
                                              className={cn(
                                                "h-8 rounded-md border px-1.5 text-[10px] font-semibold transition-all truncate",
                                                isInicial
                                                  ? "cursor-not-allowed opacity-75"
                                                  : "cursor-pointer",
                                                active
                                                  ? macro.activeClass
                                                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                                              )}
                                            >
                                              {macro.shortLabel}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Seletor de Cor do Substatus */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                                      <Palette className="h-3 w-3" />
                                      Cor na tratativa:
                                      <strong className="text-zinc-700 dark:text-zinc-200">
                                        {corCfg.label}
                                      </strong>
                                    </span>

                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {TRILHA_CORES.map((cor) => {
                                        const isSelected = opcao.cor === cor.id;
                                        return (
                                          <button
                                            key={cor.id}
                                            type="button"
                                            disabled={!podeGerenciarSolicitacoes}
                                            onClick={() =>
                                              handleUpdateOpcaoTrilha(
                                                etapaIdx,
                                                opcaoIdx,
                                                "cor",
                                                cor.id
                                              )
                                            }
                                            title={cor.label}
                                            className={cn(
                                              "h-5 w-5 rounded-full flex items-center justify-center transition-all cursor-pointer border",
                                              isSelected
                                                ? "ring-2 ring-zinc-900 dark:ring-white scale-110 border-white dark:border-zinc-900"
                                                : "border-transparent opacity-70 hover:opacity-100 hover:scale-105"
                                            )}
                                            style={{ backgroundColor: cor.hex }}
                                          >
                                            {isSelected && (
                                              <Check className="h-3 w-3 text-white drop-shadow-xs" />
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* Exigir tipo de conclusão ao selecionar este substatus */}
                                  {!isInicial && (() => {
                                    const exigeConclusao =
                                      typeof opcao.exigeTipoConclusao === "boolean"
                                        ? opcao.exigeTipoConclusao
                                        : opcao.statusMacro === "concluído";
                                    return (
                                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800/70">
                                        <label className="inline-flex items-center gap-2 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                                          <input
                                            type="checkbox"
                                            disabled={!podeGerenciarSolicitacoes}
                                            checked={exigeConclusao}
                                            onChange={(e) =>
                                              handleUpdateOpcaoTrilha(
                                                etapaIdx,
                                                opcaoIdx,
                                                "exigeTipoConclusao",
                                                e.target.checked
                                              )
                                            }
                                            className="h-3.5 w-3.5 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500 dark:border-zinc-700 dark:bg-zinc-900"
                                          />
                                          <span>
                                            Exigir tipo de conclusão ao selecionar este substatus
                                          </span>
                                        </label>
                                      </div>
                                    );
                                  })()}
                                </div>
                              </React.Fragment>
                            );
                          })}
                        </div>

                        {/* Botão para adicionar alternativa "OU" dentro desta etapa */}
                        {!isInicial && (
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                              {etapa.pulavel
                                ? "Analista poderá avançar para esta etapa ou pular para a próxima."
                                : "Etapa obrigatória antes de avançar para etapas posteriores."}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!podeGerenciarSolicitacoes}
                              onClick={() => handleAddOpcaoTrilha(etapaIdx)}
                              className="h-7 px-2.5 text-[11px] shrink-0"
                            >
                              <Plus className="h-3 w-3" />
                              Adicionar opção (OU)
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddEtapaTrilha}
                    disabled={!podeGerenciarSolicitacoes}
                    className="w-full border-dashed h-10 text-xs"
                  >
                    <Plus className="h-4 w-4" />
                    Adicionar Nova Etapa à Trilha
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <ClipboardList className="h-3.5 w-3.5" />
                {sheetMode === "create"
                  ? "Nova Configuração"
                  : "Edição de Solicitação"}
              </div>
              <SheetTitle>
                {sheetMode === "create"
                  ? "Cadastrar Modelo de Solicitação"
                  : `Editar: ${selectedSolicitacao?.nome}`}
              </SheetTitle>
              <SheetDescription>
                {sheetMode === "create"
                  ? "Defina os parâmetros padrão, tipos de conclusão e as perguntas necessárias para este modelo."
                  : "Atualize os dados gerais, prazos, tipos de conclusão e a lista de perguntas do formulário."}
              </SheetDescription>
            </SheetHeader>

            <form
              id="solicitacoes-sheet-form"
              onSubmit={handleSubmitSheet}
              className="space-y-5 pt-2"
            >
              {/* Nome */}
              <div className="space-y-2">
                <Label htmlFor="sheet-solic-nome">Nome da Solicitação</Label>
                <div className="relative">
                  <ClipboardList className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    id="sheet-solic-nome"
                    name="nome"
                    type="text"
                    placeholder="Ex.: Análise de Vínculo, Perícia Técnica, Solicitação de Apoio..."
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>


              {/* Descrição */}
              <div className="space-y-2">
                <Label htmlFor="sheet-solic-desc">Descrição / Orientações</Label>
                <textarea
                  id="sheet-solic-desc"
                  name="descricao"
                  rows={3}
                  placeholder="Explique o propósito desta solicitação ou orientações para quem for preencher..."
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm transition-colors placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus-visible:ring-zinc-300 resize-none"
                />
              </div>

              {/* Parâmetros Padrão: SLA e Valor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="sheet-solic-sla">SLA Padrão (horas)</Label>
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      id="sheet-solic-sla"
                      name="slaPadrao"
                      type="number"
                      min={0}
                      step={1}
                      required
                      placeholder="Ex.: 24"
                      value={slaPadrao}
                      onChange={(e) => setSlaPadrao(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sheet-solic-valor">Valor Padrão (R$)</Label>
                  <div className="relative">
                    <Coins className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      id="sheet-solic-valor"
                      name="valorPadrao"
                      type="number"
                      min={0}
                      step={1}
                      required
                      placeholder="Ex.: 150"
                      value={valorPadrao}
                      onChange={(e) => setValorPadrao(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
              </div>

              {/* Consideração Financeira */}
              <div className="space-y-2">
                <Label htmlFor="sheet-solic-consideracao-financeira">
                  Consideração Financeira
                </Label>
                <SearchableSelect
                  id="sheet-solic-consideracao-financeira"
                  name="consideracaoFinanceira"
                  value={consideracaoFinanceira}
                  onValueChange={(val) =>
                    setConsideracaoFinanceira(val || "inicio")
                  }
                  options={CONSIDERACAO_FINANCEIRA_OPCOES}
                  placeholder="Selecione o momento..."
                  searchPlaceholder="Buscar opção..."
                  emptyMessage="Nenhuma opção encontrada."
                  icon={Coins}
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Define no faturamento se a solicitação é considerada quando é aberta ou quando é concluída
                </p>
              </div>

              {/* Seção de Tipos de Conclusão (Array de Strings) */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Tipos de Conclusão
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {tiposConclusao.length}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Cadastre os desfechos possíveis para a finalização deste tipo de solicitação (ex.: Favorável, Desfavorável, Arquivado).
                  </p>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      type="text"
                      placeholder="Digite um tipo de conclusão e clique em adicionar..."
                      value={novoTipoConclusaoInput}
                      onChange={(e) => setNovoTipoConclusaoInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddTipoConclusao();
                        }
                      }}
                      className="pl-9 h-9 text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!podeGerenciarSolicitacoes}
                    onClick={handleAddTipoConclusao}
                    title={
                      !podeGerenciarSolicitacoes
                        ? "Sem permissão para adicionar tipos de conclusão (gerenciar_solicitacoes = true)"
                        : undefined
                    }
                    className={cn(
                      !podeGerenciarSolicitacoes &&
                        "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar
                  </Button>
                </div>

                {tiposConclusao.length > 0 ? (
                  (() => {
                    const substatusDisponiveis = trilhaStatus.ativa
                      ? (trilhaStatus.etapas || [])
                          .filter((et) => !et.inicial)
                          .flatMap((et) => et.opcoes || [])
                          .filter(
                            (op) =>
                              op.id &&
                              op.nome?.trim() &&
                              op.statusMacro === "concluído"
                          )
                      : [];

                    if (substatusDisponiveis.length === 0) {
                      return (
                        <div className="space-y-2 pt-1">
                          <div className="flex flex-wrap gap-2">
                            {tiposConclusao.map((conclusao, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                              >
                                <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                <span>{conclusao}</span>
                                <button
                                  type="button"
                                  disabled={!podeGerenciarSolicitacoes}
                                  onClick={() => handleRemoveTipoConclusao(idx)}
                                  className={cn(
                                    "ml-1 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-500 dark:hover:bg-zinc-800",
                                    !podeGerenciarSolicitacoes
                                      ? "opacity-50 cursor-not-allowed pointer-events-auto"
                                      : "cursor-pointer"
                                  )}
                                  title={
                                    !podeGerenciarSolicitacoes
                                      ? "Sem permissão (gerenciar_solicitacoes = true)"
                                      : "Remover"
                                  }
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {trilhaStatus.ativa
                              ? "Nenhum substatus com status principal \"Concluído\" na trilha: estes tipos de conclusão serão solicitados ao finalizar como \"Concluído\"."
                              : "Trilha padrão ativa: estes tipos de conclusão serão solicitados ao finalizar como \"Concluído\"."}
                          </p>
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-2.5 pt-1">
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Selecione em quais substatus da trilha personalizada cada tipo de conclusão estará disponível:
                        </p>
                        {tiposConclusao.map((conclusao, idx) => {
                          const selecionados = Array.isArray(
                            tiposConclusaoSubstatus[conclusao]
                          )
                            ? tiposConclusaoSubstatus[conclusao]
                            : [];
                          return (
                            <div
                              key={idx}
                              className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span>{conclusao}</span>
                                </span>
                                <button
                                  type="button"
                                  disabled={!podeGerenciarSolicitacoes}
                                  onClick={() => handleRemoveTipoConclusao(idx)}
                                  className={cn(
                                    "rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-500 dark:hover:bg-zinc-800",
                                    !podeGerenciarSolicitacoes
                                      ? "opacity-50 cursor-not-allowed pointer-events-auto"
                                      : "cursor-pointer"
                                  )}
                                  title={
                                    !podeGerenciarSolicitacoes
                                      ? "Sem permissão (gerenciar_solicitacoes = true)"
                                      : "Remover"
                                  }
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                {substatusDisponiveis.map((op) => {
                                  const isLinked = selecionados.includes(op.id);
                                  const corCfg = getTrilhaColorConfig(op.cor);
                                  return (
                                    <button
                                      key={op.id}
                                      type="button"
                                      disabled={!podeGerenciarSolicitacoes}
                                      onClick={() =>
                                        handleToggleTipoConclusaoSubstatus(
                                          conclusao,
                                          op.id
                                        )
                                      }
                                      className={cn(
                                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all",
                                        !podeGerenciarSolicitacoes
                                          ? "opacity-60 cursor-not-allowed"
                                          : "cursor-pointer",
                                        isLinked
                                          ? corCfg.activeStepClass
                                          : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700"
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          "h-1.5 w-1.5 rounded-full shrink-0",
                                          corCfg.dotClass
                                        )}
                                      />
                                      <span>{op.nome}</span>
                                      {isLinked && (
                                        <Check className="h-3 w-3 shrink-0" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-[11px] italic text-zinc-400 pt-1">
                    Nenhum tipo de conclusão adicionado ainda.
                  </p>
                )}
              </div>

              {/* Seção de Trilha Personalizável de Status */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-0.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <GitBranch className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <Label className="text-sm font-semibold">
                        Trilha de Status (Personalizável)
                      </Label>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                          trilhaStatus.ativa
                            ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30"
                            : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                        )}
                      >
                        {trilhaStatus.ativa
                          ? `Ativa (${trilhaStatus.etapas.length} etapas)`
                          : "Fluxo Padrão"}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Defina substatus personalizados, alternativas &ldquo;OU&rdquo;, etapas puláveis e cores para a tela de tratativa.
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={trilhaStatus.ativa ? "outline" : "secondary"}
                    disabled={!podeGerenciarSolicitacoes}
                    onClick={handleToggleTrilhaAtiva}
                    className="h-8 px-3 text-xs shrink-0"
                  >
                    {trilhaStatus.ativa ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Usar Padrão
                      </>
                    ) : (
                      <>
                        <GitBranch className="h-3.5 w-3.5" />
                        Personalizar Trilha
                      </>
                    )}
                  </Button>
                </div>

                {trilhaStatus.ativa ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                      {trilhaStatus.etapas.map((etapa, eIdx) => (
                        <React.Fragment key={etapa.id || eIdx}>
                          <div
                            className={cn(
                              "inline-flex flex-wrap items-center gap-1 rounded-md",
                              (etapa.opcoes?.length || 0) > 1
                                ? "border border-dashed border-zinc-300 dark:border-zinc-700 px-1.5 py-0.5"
                                : ""
                            )}
                          >
                            {(etapa.opcoes || []).map((opt, oIdx) => {
                              const c = getTrilhaColorConfig(opt.cor);
                              return (
                                <React.Fragment key={opt.id || oIdx}>
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium",
                                      c.badgeClass
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        "h-1.5 w-1.5 rounded-full shrink-0",
                                        c.dotClass
                                      )}
                                    />
                                    {opt.nome?.trim() || "Sem nome"}
                                  </span>
                                  {oIdx < (etapa.opcoes?.length || 0) - 1 && (
                                    <span className="text-[9px] font-bold uppercase text-zinc-400">
                                      OU
                                    </span>
                                  )}
                                </React.Fragment>
                              );
                            })}
                            {etapa.pulavel && (
                              <span
                                title="Etapa pulável"
                                className="inline-flex items-center text-[9px] font-semibold text-zinc-500 dark:text-zinc-400"
                              >
                                <SkipForward className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </div>
                          {eIdx < trilhaStatus.etapas.length - 1 && (
                            <ChevronRight className="h-3 w-3 text-zinc-400 shrink-0" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Suspenso e Cancelado permanecem disponíveis a qualquer momento.
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant={trilhaSheetOpen ? "default" : "outline"}
                        onClick={() => {
                          setTrilhaSheetOpen((prev) => {
                            const next = !prev;
                            if (next) setChecklistSheetOpen(false);
                            return next;
                          });
                        }}
                        className="h-7 px-2.5 text-[11px] shrink-0"
                      >
                        <Settings2 className="h-3 w-3" />
                        {trilhaSheetOpen ? "Ocultar Trilha" : "Configurar Trilha"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-zinc-200 bg-white/60 px-3 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-400">
                    Fluxo padrão ativo:{" "}
                    <strong className="text-zinc-700 dark:text-zinc-300">
                      Pendente &rarr; Em Tratativa &rarr; Campo (opcional) &rarr; Concluído
                    </strong>{" "}
                    (Suspenso ou Cancelado a qualquer momento).
                  </div>
                )}
              </div>

              {/* Seção de Recursos da Solicitação (Map de Resources) */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Recursos Integrados (Resources)
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {
                        Object.values(resources).filter((v) => Boolean(v))
                          .length
                      }
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Habilite recursos especiais que funcionarão além das perguntas do formulário neste tipo de solicitação.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {RESOURCES_DEFINICAO.map((rec) => {
                    const ativo = Boolean(resources[rec.chave]);
                    const Icon = rec.icone;
                    const isChecklist = rec.chave === "checklistInicial";
                    const totalPerguntasChecklist = checklist.reduce(
                      (acc, b) => acc + (b.perguntas?.length || 0),
                      0
                    );

                    return (
                      <div
                        key={rec.chave}
                        className={cn(
                          "flex flex-col rounded-xl border transition-all overflow-hidden",
                          ativo
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100 shadow-2xs"
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                        )}
                      >
                        <button
                          type="button"
                          disabled={!podeGerenciarSolicitacoes}
                          onClick={() => handleToggleResource(rec.chave)}
                          title={
                            !podeGerenciarSolicitacoes
                              ? "Sem permissão (gerenciar_solicitacoes = true)"
                              : undefined
                          }
                          className={cn(
                            "flex items-start gap-3 p-3 text-left w-full",
                            !podeGerenciarSolicitacoes
                              ? "opacity-60 cursor-not-allowed pointer-events-auto"
                              : "cursor-pointer"
                          )}
                        >
                          <div
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                              ativo
                                ? "border-emerald-500/30 bg-emerald-500 text-white"
                                : "border-zinc-300 bg-zinc-100 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900"
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-xs leading-snug truncate">
                              {rec.nome}
                            </p>
                            <p className="text-[11px] opacity-80 line-clamp-1 mt-0.5">
                              {rec.descricao}
                            </p>
                          </div>
                          <div
                            className={cn(
                              "h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5",
                              ativo
                                ? "border-emerald-500 bg-emerald-500 text-white"
                                : "border-zinc-300 dark:border-zinc-700"
                            )}
                          >
                            {ativo && <Check className="h-3 w-3" />}
                          </div>
                        </button>

                        {isChecklist && ativo && (
                          <div className="border-t border-emerald-500/20 bg-emerald-500/5 px-3 py-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-200 truncate">
                              {checklist.length} bloco(s) &bull;{" "}
                              {totalPerguntasChecklist} pergunta(s)
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                checklistSheetOpen ? "default" : "outline"
                              }
                              onClick={() =>
                                setChecklistSheetOpen((prev) => {
                                  const next = !prev;
                                  if (next) setTrilhaSheetOpen(false);
                                  return next;
                                })
                              }
                              className="h-7 px-2.5 text-[11px]"
                            >
                              <Settings2 className="h-3 w-3" />
                              {checklistSheetOpen
                                ? "Ocultar Checklist"
                                : "Configurar Checklist"}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Seção Dinâmica de Perguntas */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Label className="text-sm font-semibold">
                        Perguntas do Formulário
                      </Label>
                      <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {perguntas.length}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Estruture as perguntas e os tipos de respostas esperadas.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!podeGerenciarSolicitacoes}
                    onClick={handleOpenAddPerguntaDialog}
                    title={
                      !podeGerenciarSolicitacoes
                        ? "Sem permissão para adicionar perguntas (gerenciar_solicitacoes = true)"
                        : undefined
                    }
                    className={cn(
                      !podeGerenciarSolicitacoes &&
                        "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar Pergunta
                  </Button>
                </div>

                {perguntas.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 p-8 text-center dark:border-zinc-800">
                    <HelpCircle className="h-7 w-7 text-zinc-400 mb-1.5" />
                    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Nenhuma pergunta adicionada ainda
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Clique no botão &ldquo;Adicionar Pergunta&rdquo; para criar campos no formulário desta solicitação.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {perguntas.map((p, index) => (
                      <div
                        key={index}
                        className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Pergunta #{index + 1}
                          </span>
                          <button
                            type="button"
                            disabled={!podeGerenciarSolicitacoes}
                            onClick={() => handleRemovePergunta(index)}
                            className={cn(
                              "flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200 hover:text-red-600 dark:hover:bg-zinc-800 dark:hover:text-red-400 transition-colors",
                              !podeGerenciarSolicitacoes
                                ? "opacity-50 cursor-not-allowed pointer-events-auto"
                                : "cursor-pointer"
                            )}
                            title={
                              !podeGerenciarSolicitacoes
                                ? "Sem permissão (gerenciar_solicitacoes = true)"
                                : "Remover pergunta"
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Título da Pergunta */}
                        <div className="space-y-1.5">
                          <Label className="text-xs">Título da Pergunta</Label>
                          <Input
                            type="text"
                            placeholder="Ex.: Qual a justificativa ou histórico da ocorrência?"
                            value={p.titulo}
                            required
                            onChange={(e) =>
                              handleUpdatePergunta(
                                index,
                                "titulo",
                                e.target.value
                              )
                            }
                            className="h-9 text-xs"
                          />
                        </div>

                        {/* Tipo de Resposta e Obrigatoriedade */}
                        <div className="space-y-2">
                          <Label className="text-xs">Tipo de Resposta</Label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {TIPOS_RESPOSTA.map((tipo) => {
                              const Icon = tipo.icon;
                              const isSelected = p.tipoResposta === tipo.value;
                              return (
                                <button
                                  key={tipo.value}
                                  type="button"
                                  onClick={() =>
                                    handleUpdatePergunta(
                                      index,
                                      "tipoResposta",
                                      tipo.value
                                    )
                                  }
                                  className={cn(
                                    "flex flex-col items-center justify-center rounded-lg border p-2 text-center transition-all cursor-pointer",
                                    isSelected
                                      ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                                  )}
                                >
                                  <Icon className="h-3.5 w-3.5 mb-1 opacity-80" />
                                  <span className="text-[11px] font-semibold leading-none">
                                    {tipo.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Obrigatório (Checkbox estilizado) */}
                        <div className="flex items-center gap-2 pt-1">
                          <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={p.obrigatorio}
                              onChange={(e) =>
                                handleUpdatePergunta(
                                  index,
                                  "obrigatorio",
                                  e.target.checked
                                )
                              }
                              className="h-4 w-4 rounded accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                            />
                            <span>Resposta obrigatória</span>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          </div>

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSheetOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="solicitacoes-sheet-form"
              disabled={submitting || !podeGerenciarSolicitacoes}
              title={
                !podeGerenciarSolicitacoes
                  ? "Sem permissão para salvar solicitações (gerenciar_solicitacoes = true)"
                  : undefined
              }
              className={cn(
                !podeGerenciarSolicitacoes &&
                  "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
              )}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : sheetMode === "create" ? (
                <>
                  <Check className="h-4 w-4" />
                  Cadastrar Solicitação
                </>
              ) : (
                "Salvar Alterações"
              )}
            </Button>
          </SheetFooter>

          {/* Dialog Centralizado na Sheet Principal para Nova Pergunta da Solicitação */}
          <AnimatePresence>
            {solicPerguntaDialogOpen && (
              <div className="fixed inset-y-0 right-0 w-full lg:w-1/2 z-50 flex items-center justify-center p-4 sm:p-6">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => setSolicPerguntaDialogOpen(false)}
                  className="fixed inset-y-0 right-0 w-full lg:w-1/2 bg-black/60 backdrop-blur-xs"
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 8 }}
                  transition={{ duration: 0.18 }}
                  role="dialog"
                  aria-modal="true"
                  className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-zinc-200/80 pb-3 dark:border-zinc-800">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <FileQuestion className="h-3.5 w-3.5" />
                        Nova Pergunta do Formulário
                      </div>
                      <h3 className="text-base font-bold">
                        Adicionar Pergunta à Solicitação
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        O texto digitado permanece salvo caso você clique fora sem querer.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSolicPerguntaDialogOpen(false)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-3.5">
                    {/* Título da Pergunta */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">Título da Pergunta</Label>
                      <Input
                        type="text"
                        autoFocus
                        placeholder="Ex.: Qual a justificativa ou histórico da ocorrência?"
                        value={draftSolicPergunta.titulo}
                        onChange={(e) =>
                          setDraftSolicPergunta((prev) => ({
                            ...prev,
                            titulo: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleConfirmAddPergunta();
                          }
                        }}
                        className="h-9 text-xs"
                      />
                    </div>

                    {/* Tipo de Resposta */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">Tipo de Resposta</Label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {TIPOS_RESPOSTA.map((tipo) => {
                          const Icon = tipo.icon;
                          const isSelected =
                            draftSolicPergunta.tipoResposta === tipo.value;
                          return (
                            <button
                              key={tipo.value}
                              type="button"
                              onClick={() =>
                                setDraftSolicPergunta((prev) => ({
                                  ...prev,
                                  tipoResposta: tipo.value,
                                }))
                              }
                              className={cn(
                                "flex flex-col items-center justify-center rounded-lg border p-2 text-center transition-all cursor-pointer",
                                isSelected
                                  ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                              )}
                            >
                              <Icon className="h-3.5 w-3.5 mb-1 opacity-80" />
                              <span className="text-[11px] font-semibold leading-none">
                                {tipo.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Obrigatoriedade */}
                    <div className="pt-1">
                      <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(draftSolicPergunta.obrigatorio)}
                          onChange={(e) =>
                            setDraftSolicPergunta((prev) => ({
                              ...prev,
                              obrigatorio: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                        />
                        <span>Resposta obrigatória</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSolicPerguntaDialogOpen(false)}
                    >
                      Fechar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleConfirmAddPergunta}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar Pergunta
                    </Button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </SheetContent>
      </Sheet>
    </div>
  );
}
