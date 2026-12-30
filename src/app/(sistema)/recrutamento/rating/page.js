"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Copy,
  GripVertical,
  Loader2,
  Lock,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  RATING_MAX_CATEGORIA_LENGTH,
  RATING_MAX_PERGUNTA_LENGTH,
  RATING_MAX_ROTULO_LENGTH,
  RATING_PERGUNTA_SLOTS,
  RATING_PERGUNTAS_COUNT,
  createEmptyRatingPerguntas,
  formatRatingMedia,
  getRadarAxisLabel,
  normalizeRatingPerguntas,
  normalizeUenKey,
  roundRatingToHalfStar,
} from "@/lib/agente-rating";
import {
  RatingStarsDisplay,
  RatingStarsInput,
} from "@/components/rating/rating-stars";
import { AgentRadarChart } from "@/components/rating/agent-radar-chart";

const CATEGORIA_SUGESTOES = [
  "Pontualidade",
  "Comunicação",
  "Qualidade",
  "Postura",
  "Relatório",
  "Segurança",
];

function formatDataHora(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function slotMatchesBancoPergunta(slot, bancoItem) {
  if (!slot || !bancoItem) return false;
  if (slot.bancoPerguntaId && slot.bancoPerguntaId === bancoItem.id) {
    return true;
  }
  const slotNorm = normalizeUenKey(slot.pergunta || "");
  const bancoNorm = normalizeUenKey(bancoItem.pergunta || "");
  return Boolean(slotNorm && bancoNorm && slotNorm === bancoNorm);
}

export default function RecrutamentoRatingPage() {
  const { apiFetch } = useApiAuth();

  const [activeTab, setActiveTab] = useState("uens"); // "uens" | "banco"
  const [uens, setUens] = useState([]);
  const [bancoPerguntas, setBancoPerguntas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Estado da aba "Configuração por UEN"
  const [uenSearch, setUenSearch] = useState("");
  const [selectedUenId, setSelectedUenId] = useState("");
  const [draftPerguntas, setDraftPerguntas] = useState(() =>
    createEmptyRatingPerguntas()
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [poolSearch, setPoolSearch] = useState("");
  const [poolCategoria, setPoolCategoria] = useState("");
  const [copySourceUenId, setCopySourceUenId] = useState("");

  // Estado do Drag & Drop (source: "bank" | "slot")
  const [dragPayload, setDragPayload] = useState(null);
  const [dropTargetSlot, setDropTargetSlot] = useState(null);
  const [isOverContainer, setIsOverContainer] = useState(false);

  // Estado da aba "Banco de Perguntas"
  const [bankSearch, setBankSearch] = useState("");
  const [bankCategoriaFilter, setBankCategoriaFilter] = useState("");
  const [editingBancoId, setEditingBancoId] = useState(null);
  const [bancoRotulo, setBancoRotulo] = useState("");
  const [bancoCategoria, setBancoCategoria] = useState("");
  const [bancoTexto, setBancoTexto] = useState("");
  const [savingBanco, setSavingBanco] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingBancoId, setDeletingBancoId] = useState(null);
  const [copyTargetUenByPergunta, setCopyTargetUenByPergunta] = useState({});
  const bancoPerguntaInputRef = useRef(null);

  // Notas simuladas para o preview ao vivo do gráfico de radar e estrelas
  const [previewNotas, setPreviewNotas] = useState({
    p1: 4,
    p2: 5,
    p3: 4,
    p4: 3,
    p5: 5,
  });

  const fetchAll = useCallback(async () => {
    const response = await apiFetch("/api/recrutamento/rating", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data?.error || "Não foi possível carregar as configurações de Rating."
      );
    }
    return data;
  }, [apiFetch]);

  useEffect(() => {
    let cancelled = false;

    fetchAll()
      .then((data) => {
        if (cancelled) return;
        const uensList = Array.isArray(data.uens) ? data.uens : [];
        const bancoList = Array.isArray(data.bancoPerguntas)
          ? data.bancoPerguntas
          : [];
        setUens(uensList);
        setBancoPerguntas(bancoList);
        if (uensList.length > 0) {
          setSelectedUenId(uensList[0].id);
          setDraftPerguntas(normalizeRatingPerguntas(uensList[0].perguntas));
          setDirty(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error("Erro ao carregar Rating", {
            description: err?.message || "Falha de conexão com o servidor.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchAll]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchAll();
      const uensList = Array.isArray(data.uens) ? data.uens : [];
      const bancoList = Array.isArray(data.bancoPerguntas)
        ? data.bancoPerguntas
        : [];
      setUens(uensList);
      setBancoPerguntas(bancoList);
      const current =
        uensList.find((u) => u.id === selectedUenId) || uensList[0] || null;
      if (current) {
        setSelectedUenId(current.id);
        setDraftPerguntas(normalizeRatingPerguntas(current.perguntas));
        setDirty(false);
      }
      toast.success("Configurações atualizadas");
    } catch (err) {
      toast.error("Erro ao atualizar", {
        description: err?.message || "Falha de comunicação com o servidor.",
      });
    } finally {
      setRefreshing(false);
    }
  }, [fetchAll, selectedUenId]);

  const selectedUen = useMemo(
    () => uens.find((u) => u.id === selectedUenId) || null,
    [uens, selectedUenId]
  );

  const handleSelectUen = (uen) => {
    if (!uen) return;
    setSelectedUenId(uen.id);
    setDraftPerguntas(normalizeRatingPerguntas(uen.perguntas));
    setDirty(false);
    setCopySourceUenId("");
  };

  const handleChangePerguntaField = (index, field, value) => {
    setDraftPerguntas((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              [field]: value,
              ...(field === "pergunta" ? { bancoPerguntaId: "" } : {}),
            }
          : item
      )
    );
    setDirty(true);
  };

  const handleClearSlot = (index) => {
    setDraftPerguntas((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { id: RATING_PERGUNTA_SLOTS[idx], rotuloCurto: "", pergunta: "" }
          : item
      )
    );
    setDirty(true);
  };

  const handleClearAllSlots = () => {
    setDraftPerguntas(createEmptyRatingPerguntas());
    setDirty(true);
    toast.info("Slots limpos", {
      description: "Arraste novas perguntas do banco ou clique em Salvar após preencher.",
    });
  };

  // Aplica uma pergunta do banco em um slot específico ou no primeiro slot vazio
  const applyBancoPerguntaToDraft = useCallback(
    (bancoItem, targetIndex = null) => {
      if (!bancoItem || !bancoItem.pergunta) return;
      setDraftPerguntas((prev) => {
        let destIdx = targetIndex;
        if (destIdx === null || destIdx < 0 || destIdx >= RATING_PERGUNTAS_COUNT) {
          const emptyIdx = prev.findIndex((item) => !item.pergunta.trim());
          if (emptyIdx === -1) {
            toast.warning("Todos os 5 slots já estão preenchidos", {
              description:
                "Arraste diretamente sobre um slot específico para substituí-lo ou limpe um slot.",
            });
            return prev;
          }
          destIdx = emptyIdx;
        }

        const next = prev.map((item, idx) =>
          idx === destIdx
            ? {
                id: RATING_PERGUNTA_SLOTS[idx],
                rotuloCurto: bancoItem.rotuloCurto || "",
                pergunta: bancoItem.pergunta,
                bancoPerguntaId: bancoItem.id,
              }
            : item
        );
        setDirty(true);
        toast.success(`Pergunta copiada para o critério ${destIdx + 1}`);
        return next;
      });
    },
    []
  );

  // Reordena / troca dois slots dentro da UEN atual
  const swapOrMoveSlots = useCallback((fromIndex, toIndex) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= RATING_PERGUNTAS_COUNT ||
      toIndex >= RATING_PERGUNTAS_COUNT
    ) {
      return;
    }
    setDraftPerguntas((prev) => {
      const next = [...prev];
      const temp = next[fromIndex];
      next[fromIndex] = {
        ...next[toIndex],
        id: RATING_PERGUNTA_SLOTS[fromIndex],
      };
      next[toIndex] = {
        ...temp,
        id: RATING_PERGUNTA_SLOTS[toIndex],
      };
      return next;
    });
    setDirty(true);
  }, []);

  // Handlers HTML5 Drag & Drop
  const handleBankDragStart = (e, bancoItem) => {
    const payload = { source: "bank", item: bancoItem };
    setDragPayload(payload);
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
  };

  const handleSlotDragStart = (e, slotIndex) => {
    const payload = { source: "slot", fromIndex: slotIndex };
    setDragPayload(payload);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
  };

  const handleDragEnd = () => {
    setDragPayload(null);
    setDropTargetSlot(null);
    setIsOverContainer(false);
  };

  const parseDropData = (e) => {
    if (dragPayload) return dragPayload;
    try {
      const raw = e.dataTransfer.getData("application/json");
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  const handleDropOnSlot = (e, slotIndex) => {
    e.preventDefault();
    e.stopPropagation();
    const payload = parseDropData(e);
    setDropTargetSlot(null);
    setIsOverContainer(false);
    setDragPayload(null);
    if (!payload) return;

    if (payload.source === "bank" && payload.item) {
      applyBancoPerguntaToDraft(payload.item, slotIndex);
    } else if (
      payload.source === "slot" &&
      typeof payload.fromIndex === "number"
    ) {
      swapOrMoveSlots(payload.fromIndex, slotIndex);
    }
  };

  const handleDropOnContainer = (e) => {
    e.preventDefault();
    const payload = parseDropData(e);
    setDropTargetSlot(null);
    setIsOverContainer(false);
    setDragPayload(null);
    if (!payload) return;

    if (payload.source === "bank" && payload.item) {
      applyBancoPerguntaToDraft(payload.item, null);
    }
  };

  const handleCopyFromUen = (sourceUenId) => {
    if (!sourceUenId) return;
    const source = uens.find((u) => u.id === sourceUenId);
    if (!source) return;
    setDraftPerguntas(normalizeRatingPerguntas(source.perguntas));
    setDirty(true);
    setCopySourceUenId("");
    toast.success(`Perguntas copiadas de "${source.nome}"`, {
      description: "Revise os critérios e clique em Salvar Configuração.",
    });
  };

  const handleSaveUenConfig = async (e) => {
    e.preventDefault();
    if (!selectedUen) return;

    const missingIndex = draftPerguntas.findIndex(
      (item) => !item.pergunta.trim()
    );
    if (missingIndex !== -1) {
      toast.error("Perguntas incompletas", {
        description: `Preencha o texto da pergunta ${missingIndex + 1} antes de salvar. As ${RATING_PERGUNTAS_COUNT} perguntas são obrigatórias.`,
      });
      return;
    }

    setSaving(true);
    try {
      const response = await apiFetch("/api/recrutamento/rating", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uenId: selectedUen.id,
          perguntas: draftPerguntas.map((p, idx) => ({
            id: RATING_PERGUNTA_SLOTS[idx],
            rotuloCurto: p.rotuloCurto.trim(),
            pergunta: p.pergunta.trim(),
            ...(p.bancoPerguntaId ? { bancoPerguntaId: p.bancoPerguntaId } : {}),
          })),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error("Erro ao salvar configuração", {
          description:
            data?.error || "Não foi possível salvar as perguntas da UEN.",
        });
        return;
      }

      const saved = data.config;
      if (saved) {
        setUens((prev) =>
          prev.map((u) =>
            u.id === selectedUen.id
              ? {
                  ...u,
                  configured: true,
                  preenchidas: RATING_PERGUNTAS_COUNT,
                  perguntas: saved.perguntas,
                  atualizadoEm: saved.atualizadoEm,
                  atualizadoPorNome: saved.atualizadoPorNome,
                }
              : u
          )
        );
        setDraftPerguntas(normalizeRatingPerguntas(saved.perguntas));
      }

      setDirty(false);
      toast.success(`Rating da UEN "${selectedUen.nome}" salvo!`, {
        description:
          "Os pagamentos desta UEN agora exigirão as 5 perguntas configuradas.",
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível conectar ao servidor para salvar.",
      });
    } finally {
      setSaving(false);
    }
  };

  // CRUD do Banco de Perguntas
  const resetBancoForm = () => {
    setEditingBancoId(null);
    setBancoRotulo("");
    setBancoCategoria("");
    setBancoTexto("");
  };

  const handleOpenNewInBankTab = () => {
    resetBancoForm();
    setActiveTab("banco");
    setTimeout(() => {
      bancoPerguntaInputRef.current?.focus();
    }, 80);
  };

  const handleStartEditBanco = (item) => {
    setEditingBancoId(item.id);
    setBancoRotulo(item.rotuloCurto || "");
    setBancoCategoria(item.categoria || "");
    setBancoTexto(item.pergunta || "");
    setTimeout(() => {
      bancoPerguntaInputRef.current?.focus();
    }, 60);
  };

  const handleSubmitBanco = async (e) => {
    e.preventDefault();
    const texto = bancoTexto.trim();
    if (!texto) {
      toast.error("Informe o texto da pergunta.");
      return;
    }

    setSavingBanco(true);
    try {
      const isEdit = Boolean(editingBancoId);
      const response = await apiFetch("/api/recrutamento/rating/perguntas", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingBancoId } : {}),
          rotuloCurto: bancoRotulo.trim(),
          categoria: bancoCategoria.trim(),
          pergunta: texto,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error(
          isEdit ? "Erro ao atualizar pergunta" : "Erro ao cadastrar pergunta",
          {
            description: data?.error || "Não foi possível salvar no banco.",
          }
        );
        return;
      }

      const saved = data.pergunta;
      if (saved) {
        setBancoPerguntas((prev) => {
          const next = isEdit
            ? prev.map((p) => (p.id === saved.id ? saved : p))
            : [...prev, saved];
          return next.slice().sort((a, b) => {
            const catCmp = (a.categoria || "ZZZ").localeCompare(
              b.categoria || "ZZZ",
              "pt-BR"
            );
            if (catCmp !== 0) return catCmp;
            return (a.rotuloCurto || a.pergunta).localeCompare(
              b.rotuloCurto || b.pergunta,
              "pt-BR"
            );
          });
        });
      }

      resetBancoForm();
      toast.success(
        isEdit
          ? "Pergunta atualizada no banco!"
          : "Pergunta adicionada ao banco!",
        {
          description:
            "Agora você pode arrastá-la para qualquer UEN da Diretoria de Inteligência.",
        }
      );
    } catch {
      toast.error("Falha de conexão ao salvar pergunta.");
    } finally {
      setSavingBanco(false);
    }
  };

  const handleDeleteBanco = async (id) => {
    setDeletingBancoId(id);
    try {
      const response = await apiFetch(
        `/api/recrutamento/rating/perguntas?id=${encodeURIComponent(id)}`,
        {
          method: "DELETE",
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error("Erro ao excluir pergunta", {
          description: data?.error || "Não foi possível remover a pergunta.",
        });
        return;
      }

      setBancoPerguntas((prev) => prev.filter((p) => p.id !== id));
      setConfirmDeleteId(null);
      if (editingBancoId === id) {
        resetBancoForm();
      }
      toast.success("Pergunta removida do banco.");
    } catch {
      toast.error("Falha de conexão ao excluir pergunta.");
    } finally {
      setDeletingBancoId(null);
    }
  };

  const handleCopyFromBankTabToUen = (bancoItem) => {
    const targetId = copyTargetUenByPergunta[bancoItem.id] || selectedUenId;
    const targetUen = uens.find((u) => u.id === targetId);
    if (!targetUen) {
      toast.error("Selecione uma UEN de destino.");
      return;
    }

    const baseDraft =
      targetUen.id === selectedUenId
        ? draftPerguntas
        : normalizeRatingPerguntas(targetUen.perguntas);

    const emptyIdx = baseDraft.findIndex((p) => !p.pergunta.trim());
    setSelectedUenId(targetUen.id);
    setActiveTab("uens");

    if (emptyIdx === -1) {
      setDraftPerguntas(baseDraft);
      toast.info(`UEN "${targetUen.nome}" já possui 5/5 perguntas`, {
        description:
          "Arraste a pergunta sobre o slot que deseja substituir na aba Configuração por UEN.",
      });
      return;
    }

    const next = baseDraft.map((item, idx) =>
      idx === emptyIdx
        ? {
            id: RATING_PERGUNTA_SLOTS[idx],
            rotuloCurto: bancoItem.rotuloCurto || "",
            pergunta: bancoItem.pergunta,
            bancoPerguntaId: bancoItem.id,
          }
        : item
    );
    setDraftPerguntas(next);
    setDirty(true);
    toast.success(`Copiada para "${targetUen.nome}" (critério ${emptyIdx + 1})`, {
      description: "Clique em Salvar Configuração para confirmar.",
    });
  };

  // Derivações e filtros
  const kpis = useMemo(() => {
    const total = uens.length;
    const configuradas = uens.filter((u) => u.configured).length;
    return {
      total,
      configuradas,
      pendentes: Math.max(0, total - configuradas),
      banco: bancoPerguntas.length,
    };
  }, [uens, bancoPerguntas.length]);

  const categoriasDisponiveis = useMemo(() => {
    const set = new Set();
    for (const item of bancoPerguntas) {
      if (item.categoria) set.add(item.categoria);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [bancoPerguntas]);

  const uensFiltradas = useMemo(() => {
    const term = uenSearch.trim().toLowerCase();
    if (!term) return uens;
    return uens.filter(
      (u) =>
        u.nome?.toLowerCase().includes(term) ||
        u.diretoriaNome?.toLowerCase().includes(term)
    );
  }, [uens, uenSearch]);

  const otherConfiguredUens = useMemo(
    () =>
      uens.filter((u) => u.id !== selectedUenId && u.configured),
    [uens, selectedUenId]
  );

  const poolPerguntasFiltradas = useMemo(() => {
    const term = poolSearch.trim().toLowerCase();
    return bancoPerguntas.filter((item) => {
      if (poolCategoria && item.categoria !== poolCategoria) return false;
      if (!term) return true;
      return (
        item.pergunta?.toLowerCase().includes(term) ||
        item.rotuloCurto?.toLowerCase().includes(term) ||
        item.categoria?.toLowerCase().includes(term)
      );
    });
  }, [bancoPerguntas, poolSearch, poolCategoria]);

  const bankTabFiltradas = useMemo(() => {
    const term = bankSearch.trim().toLowerCase();
    return bancoPerguntas.filter((item) => {
      if (bankCategoriaFilter && item.categoria !== bankCategoriaFilter) {
        return false;
      }
      if (!term) return true;
      return (
        item.pergunta?.toLowerCase().includes(term) ||
        item.rotuloCurto?.toLowerCase().includes(term) ||
        item.categoria?.toLowerCase().includes(term)
      );
    });
  }, [bancoPerguntas, bankSearch, bankCategoriaFilter]);

  const usoPorPerguntaMap = useMemo(() => {
    const map = new Map();
    for (const item of bancoPerguntas) {
      const usadas = uens
        .filter((u) =>
          (u.perguntas || []).some((slot) => slotMatchesBancoPergunta(slot, item))
        )
        .map((u) => u.nome);
      map.set(item.id, usadas);
    }
    return map;
  }, [bancoPerguntas, uens]);

  const draftPreenchidas = useMemo(
    () => draftPerguntas.filter((p) => p.pergunta.trim().length > 0).length,
    [draftPerguntas]
  );

  const previewData = useMemo(() => {
    const eixos = draftPerguntas.map((item, idx) => {
      const slotId = RATING_PERGUNTA_SLOTS[idx];
      const nota = Number(previewNotas[slotId]) || 0;
      return {
        id: slotId,
        label: getRadarAxisLabel(item, idx),
        pergunta: item.pergunta || `Critério ${idx + 1}`,
        media: nota,
      };
    });
    const soma = eixos.reduce((acc, item) => acc + item.media, 0);
    const media = Math.round((soma / RATING_PERGUNTAS_COUNT) * 100) / 100;
    const estrelas = roundRatingToHalfStar(media);
    return { eixos, media, estrelas };
  }, [draftPerguntas, previewNotas]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Recrutamento</span>
            <span>&bull;</span>
            <span>Rating</span>
            <span className="inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-blue-700 dark:text-blue-300">
              Diretoria de Inteligência (DIPS)
            </span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Star className="h-7 w-7 text-amber-500" />
            Rating de Agentes
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Por ora, a avaliação obrigatória nos pagamentos se aplica apenas às
            UENs da <strong>Diretoria de Inteligência (DIPS)</strong>. Cadastre
            perguntas reutilizáveis no Banco de Perguntas e arraste-as para os 5
            critérios de cada UEN.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleRefresh}
          disabled={loading || refreshing}
        >
          <RefreshCw
            className={cn("h-4 w-4", (loading || refreshing) && "animate-spin")}
          />
          Atualizar
        </Button>
      </motion.div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                UENs Inteligência
              </p>
              <p className="text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 tabular-nums">
                {kpis.total}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
              <Network className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-emerald-500/25 bg-emerald-500/[0.03] dark:bg-emerald-950/10">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Configuradas (5/5)
              </p>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                {kpis.configuradas}
              </p>
              <p className="text-[10.5px] text-emerald-700/80 dark:text-emerald-400/80">
                Pagamentos liberados
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-500/25 bg-amber-500/[0.03] dark:bg-amber-950/10">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Pendentes
              </p>
              <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-0.5 tabular-nums">
                {kpis.pendentes}
              </p>
              <p className="text-[10.5px] text-amber-700/80 dark:text-amber-400/80">
                Pagamentos bloqueados
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Lock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-blue-500/25 bg-blue-500/[0.03] dark:bg-blue-950/10">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Banco de Perguntas
              </p>
              <p className="text-2xl font-bold text-blue-700 dark:text-blue-400 mt-0.5 tabular-nums">
                {kpis.banco}
              </p>
              <p className="text-[10.5px] text-blue-700/80 dark:text-blue-400/80">
                Prontas para arrastar
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <BookOpen className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Navegação por Abas */}
      <div className="flex border-b border-zinc-200 dark:border-zinc-800 gap-6">
        <button
          type="button"
          onClick={() => setActiveTab("uens")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors cursor-pointer",
            activeTab === "uens"
              ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-amber-500 -mb-px"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          )}
        >
          <Network className="h-4 w-4" />
          Configuração por UEN
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {uens.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("banco")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors cursor-pointer",
            activeTab === "banco"
              ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-amber-500 -mb-px"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          )}
        >
          <BookOpen className="h-4 w-4" />
          Banco de Perguntas
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {bancoPerguntas.length}
          </span>
        </button>
      </div>

      {/* Conteúdo Principal */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-zinc-500 gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-amber-500" />
          <span className="text-xs">
            Carregando UENs de Inteligência e Banco de Perguntas...
          </span>
        </div>
      ) : activeTab === "uens" ? (
        uens.length === 0 ? (
          <Card className="border-dashed border-zinc-300 dark:border-zinc-800">
            <CardContent className="py-16 text-center space-y-2">
              <Network className="h-8 w-8 mx-auto text-zinc-400" />
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                Nenhuma UEN da Diretoria de Inteligência encontrada
              </p>
              <p className="text-xs text-zinc-500">
                Verifique em Gerência &gt; Diretorias e UENs se as UENs estão
                vinculadas à diretoria DIPS / Inteligência.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Barra de Seleção de UEN (DIPS) */}
            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                    Selecione a UEN (Diretoria de Inteligência)
                  </span>
                  {uens.length > 4 && (
                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                      <Input
                        type="search"
                        value={uenSearch}
                        onChange={(e) => setUenSearch(e.target.value)}
                        placeholder="Filtrar UEN..."
                        className="h-8 pl-8 text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {uensFiltradas.map((uen) => {
                    const isSelected = uen.id === selectedUenId;
                    return (
                      <button
                        key={uen.id}
                        type="button"
                        onClick={() => handleSelectUen(uen)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer",
                          isSelected
                            ? "border-amber-500 bg-amber-500/15 text-amber-900 shadow-xs dark:text-amber-200"
                            : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        )}
                      >
                        <span>{uen.nome}</span>
                        {uen.configured ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            5/5
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {uen.preenchidas || 0}/5
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Área Drag & Drop: Banco Arrastável (esq) + 5 Slots da UEN (dir) */}
            {selectedUen && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Coluna Esquerda: Banco de Perguntas Arrastável */}
                <Card className="lg:col-span-5 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 lg:sticky lg:top-6">
                  <CardHeader className="pb-3 space-y-3 border-b border-zinc-200/70 dark:border-zinc-800/70">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                          <BookOpen className="h-3.5 w-3.5 text-blue-500" />
                          Banco de Perguntas
                        </h2>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Arraste uma pergunta até um dos 5 critérios ao lado ou
                          clique em <strong>Copiar</strong>.
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleOpenNewInBankTab}
                        className="h-8 px-2.5 text-xs shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Nova
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-7 relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                        <Input
                          type="search"
                          value={poolSearch}
                          onChange={(e) => setPoolSearch(e.target.value)}
                          placeholder="Buscar pergunta..."
                          className="h-8 pl-8 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <select
                          value={poolCategoria}
                          onChange={(e) => setPoolCategoria(e.target.value)}
                          className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                        >
                          <option value="">Todas categorias</option>
                          {categoriasDisponiveis.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-3 space-y-2 max-h-[600px] overflow-y-auto">
                    {bancoPerguntas.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center space-y-2">
                        <BookOpen className="h-6 w-6 mx-auto text-zinc-400" />
                        <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          Nenhuma pergunta no banco ainda
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Cadastre perguntas na aba Banco de Perguntas para
                          reutilizar e arrastar entre as UENs.
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleOpenNewInBankTab}
                          className="mt-1"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Cadastrar Primeira Pergunta
                        </Button>
                      </div>
                    ) : poolPerguntasFiltradas.length === 0 ? (
                      <p className="py-8 text-center text-xs text-zinc-500">
                        Nenhuma pergunta encontrada para o filtro aplicado.
                      </p>
                    ) : (
                      poolPerguntasFiltradas.map((item) => {
                        const emUsoNaUenAtual = draftPerguntas.some((slot) =>
                          slotMatchesBancoPergunta(slot, item)
                        );
                        const isDraggingThis =
                          dragPayload?.source === "bank" &&
                          dragPayload?.item?.id === item.id;

                        return (
                          <div
                            key={item.id}
                            draggable
                            onDragStart={(e) => handleBankDragStart(e, item)}
                            onDragEnd={handleDragEnd}
                            className={cn(
                              "group rounded-xl border p-3 transition-all cursor-grab active:cursor-grabbing select-none space-y-1.5",
                              isDraggingThis
                                ? "border-amber-500 bg-amber-500/10 opacity-70 scale-[0.98]"
                                : emUsoNaUenAtual
                                ? "border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-950/15"
                                : "border-zinc-200/80 bg-zinc-50/60 hover:border-amber-500/50 hover:bg-amber-500/[0.04] dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-amber-500/40"
                            )}
                          >
                            <div className="flex items-start gap-2">
                              <GripVertical className="h-4 w-4 text-zinc-400 group-hover:text-amber-500 shrink-0 mt-0.5" />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {item.rotuloCurto && (
                                    <span className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200">
                                      {item.rotuloCurto}
                                    </span>
                                  )}
                                  {item.categoria && (
                                    <span className="inline-flex items-center rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                                      {item.categoria}
                                    </span>
                                  )}
                                  {emUsoNaUenAtual && (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                      <CheckCircle2 className="h-2.5 w-2.5" />
                                      Em uso
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-snug">
                                  {item.pergunta}
                                </p>
                              </div>
                            </div>

                            <div className="flex justify-end pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  applyBancoPerguntaToDraft(item, null)
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-zinc-700 hover:border-amber-500/50 hover:text-amber-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:text-amber-300 cursor-pointer"
                              >
                                <Copy className="h-3 w-3" />
                                Copiar para slot vazio
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                {/* Coluna Direita: Editor dos 5 Slots da UEN (Drop Zones) */}
                <div className="lg:col-span-7 space-y-6">
                  <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
                    <CardHeader className="pb-4 border-b border-zinc-200/70 dark:border-zinc-800/70 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                              UEN: {selectedUen.nome}
                            </h2>
                            {selectedUen.configured ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" />
                                Configurada (5/5)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-400">
                                <Lock className="h-3 w-3" />
                                Pagamentos bloqueados
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Diretoria: {selectedUen.diretoriaNome || "DIPS"}
                            {selectedUen.atualizadoEm && (
                              <>
                                {" "}
                                • Atualizado em{" "}
                                {formatDataHora(selectedUen.atualizadoEm)}
                                {selectedUen.atualizadoPorNome
                                  ? ` por ${selectedUen.atualizadoPorNome}`
                                  : ""}
                              </>
                            )}
                          </p>
                        </div>

                        <span className="text-xs font-semibold tabular-nums text-zinc-600 dark:text-zinc-400">
                          {draftPreenchidas}/{RATING_PERGUNTAS_COUNT} preenchidas
                        </span>
                      </div>

                      {/* Ações rápidas: copiar de outra UEN ou limpar */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {otherConfiguredUens.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
                            <select
                              value={copySourceUenId}
                              onChange={(e) => setCopySourceUenId(e.target.value)}
                              className="h-8 flex-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                            >
                              <option value="">
                                Copiar 5 perguntas de outra UEN...
                              </option>
                              {otherConfiguredUens.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.nome} (5/5)
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!copySourceUenId}
                              onClick={() => handleCopyFromUen(copySourceUenId)}
                              className="h-8 px-2.5 text-xs"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copiar
                            </Button>
                          </div>
                        )}

                        {draftPreenchidas > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={handleClearAllSlots}
                            className="h-8 px-2.5 text-xs text-zinc-500 hover:text-red-600 dark:hover:text-red-400 ml-auto"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Limpar slots
                          </Button>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="pt-5">
                      <form onSubmit={handleSaveUenConfig} className="space-y-4">
                        <div
                          onDragOver={(e) => {
                            if (dragPayload?.source === "bank") {
                              e.preventDefault();
                              setIsOverContainer(true);
                            }
                          }}
                          onDragLeave={(e) => {
                            if (e.currentTarget === e.target) {
                              setIsOverContainer(false);
                            }
                          }}
                          onDrop={handleDropOnContainer}
                          className={cn(
                            "space-y-3 rounded-xl transition-colors",
                            isOverContainer &&
                              dropTargetSlot === null &&
                              dragPayload?.source === "bank" &&
                              "ring-2 ring-amber-500/40 ring-offset-2 ring-offset-white dark:ring-offset-zinc-950"
                          )}
                        >
                          {draftPerguntas.map((item, idx) => {
                            const isTarget = dropTargetSlot === idx;
                            const isEmpty = !item.pergunta.trim();
                            const isBeingDragged =
                              dragPayload?.source === "slot" &&
                              dragPayload?.fromIndex === idx;

                            return (
                              <div
                                key={item.id}
                                draggable={!isEmpty}
                                onDragStart={(e) => handleSlotDragStart(e, idx)}
                                onDragEnd={handleDragEnd}
                                onDragOver={(e) => {
                                  if (!dragPayload) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (dropTargetSlot !== idx) {
                                    setDropTargetSlot(idx);
                                  }
                                }}
                                onDragLeave={(e) => {
                                  if (!e.currentTarget.contains(e.relatedTarget)) {
                                    setDropTargetSlot((prev) =>
                                      prev === idx ? null : prev
                                    );
                                  }
                                }}
                                onDrop={(e) => handleDropOnSlot(e, idx)}
                                className={cn(
                                  "rounded-xl border p-3.5 transition-all space-y-2.5",
                                  isTarget
                                    ? "border-amber-500 bg-amber-500/15 ring-2 ring-amber-500/40 border-dashed"
                                    : isBeingDragged
                                    ? "border-zinc-300 opacity-50 dark:border-zinc-700"
                                    : isEmpty
                                    ? "border-dashed border-zinc-300 bg-zinc-50/40 dark:border-zinc-700 dark:bg-zinc-900/20"
                                    : "border-zinc-200/90 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40"
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span
                                      title="Arraste para reordenar os critérios"
                                      className={cn(
                                        "text-zinc-400",
                                        !isEmpty &&
                                          "cursor-grab active:cursor-grabbing hover:text-amber-500"
                                      )}
                                    >
                                      <GripVertical className="h-4 w-4" />
                                    </span>
                                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 font-mono text-xs font-bold">
                                      {idx + 1}
                                    </span>
                                    <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                                      Critério #{idx + 1}
                                    </span>
                                    {item.bancoPerguntaId && (
                                      <span className="inline-flex items-center rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                                        Do banco
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    {isTarget && (
                                      <span className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                                        {dragPayload?.source === "slot"
                                          ? "Soltar para trocar ordem"
                                          : isEmpty
                                          ? "Soltar aqui"
                                          : "Soltar para substituir"}
                                      </span>
                                    )}
                                    {!isEmpty && (
                                      <button
                                        type="button"
                                        onClick={() => handleClearSlot(idx)}
                                        title="Limpar critério"
                                        className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-red-600 dark:hover:bg-zinc-800 dark:hover:text-red-400 cursor-pointer"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                                  <div className="sm:col-span-4 space-y-1">
                                    <Label
                                      htmlFor={`rotulo-${item.id}`}
                                      className="text-[10.5px] font-semibold text-zinc-500"
                                    >
                                      Rótulo curto (radar)
                                    </Label>
                                    <Input
                                      id={`rotulo-${item.id}`}
                                      type="text"
                                      maxLength={RATING_MAX_ROTULO_LENGTH}
                                      value={item.rotuloCurto}
                                      onChange={(e) =>
                                        handleChangePerguntaField(
                                          idx,
                                          "rotuloCurto",
                                          e.target.value
                                        )
                                      }
                                      placeholder="Ex.: Pontualidade"
                                      className="h-8 text-xs bg-white dark:bg-zinc-950"
                                    />
                                  </div>

                                  <div className="sm:col-span-8 space-y-1">
                                    <Label
                                      htmlFor={`pergunta-${item.id}`}
                                      className="text-[10.5px] font-semibold text-zinc-500"
                                    >
                                      Pergunta exibida no pagamento{" "}
                                      <span className="text-red-500">*</span>
                                    </Label>
                                    <Input
                                      id={`pergunta-${item.id}`}
                                      type="text"
                                      required
                                      maxLength={RATING_MAX_PERGUNTA_LENGTH}
                                      value={item.pergunta}
                                      onChange={(e) =>
                                        handleChangePerguntaField(
                                          idx,
                                          "pergunta",
                                          e.target.value
                                        )
                                      }
                                      placeholder="Arraste uma pergunta do banco ou digite aqui..."
                                      className="h-8 text-xs bg-white dark:bg-zinc-950"
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {dirty
                              ? "Há alterações não salvas para esta UEN."
                              : "Arraste critérios entre si para reordenar a exibição no radar e no pagamento."}
                          </p>

                          <Button
                            type="submit"
                            disabled={saving}
                            className="bg-amber-600 text-white hover:bg-amber-700"
                          >
                            {saving ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Salvando...
                              </>
                            ) : (
                              <>
                                <Save className="h-4 w-4" />
                                Salvar Configuração
                              </>
                            )}
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>

                  {/* Pré-visualização ao vivo */}
                  <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                            Pré-visualização do Radar e Estrelas
                          </h3>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Simule notas de 1 a 5 para visualizar como ficará em
                            Agentes e no SGR.
                          </p>
                        </div>
                        <div className="flex flex-col items-end">
                          <RatingStarsDisplay
                            estrelas={previewData.estrelas}
                            media={previewData.media}
                            quantidade={0}
                            showCount={false}
                            size="md"
                          />
                          <span className="text-[10px] text-zinc-500 font-mono">
                            Média: {formatRatingMedia(previewData.media, 2)} •
                            Estrelas: {formatRatingMedia(previewData.estrelas, 1)}
                          </span>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center pt-1">
                      <div className="md:col-span-6 space-y-2">
                        {draftPerguntas.map((item, idx) => {
                          const slotId = RATING_PERGUNTA_SLOTS[idx];
                          return (
                            <div
                              key={`prev-${slotId}`}
                              className="flex flex-col gap-1 rounded-lg border border-zinc-200/70 dark:border-zinc-800 px-3 py-1.5"
                            >
                              <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 truncate">
                                {idx + 1}. {getRadarAxisLabel(item, idx)}
                              </span>
                              <RatingStarsInput
                                value={previewNotas[slotId]}
                                size="sm"
                                onChange={(val) =>
                                  setPreviewNotas((prev) => ({
                                    ...prev,
                                    [slotId]: val,
                                  }))
                                }
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="md:col-span-6">
                        <AgentRadarChart eixos={previewData.eixos} size={220} />
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        /* ABA 2: BANCO DE PERGUNTAS (CRUD) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Formulário de Cadastro / Edição */}
          <Card className="lg:col-span-4 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 lg:sticky lg:top-6">
            <CardHeader className="pb-3 border-b border-zinc-200/70 dark:border-zinc-800/70">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                  {editingBancoId ? (
                    <>
                      <Pencil className="h-4 w-4 text-amber-500" />
                      Editar Pergunta
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 text-blue-500" />
                      Nova Pergunta no Banco
                    </>
                  )}
                </h2>
                {editingBancoId && (
                  <button
                    type="button"
                    onClick={resetBancoForm}
                    className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Perguntas cadastradas aqui ficam disponíveis para arrastar e
                copiar para qualquer UEN de Inteligência.
              </p>
            </CardHeader>

            <CardContent className="pt-4">
              <form onSubmit={handleSubmitBanco} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="banco-rotulo"
                      className="text-xs font-semibold"
                    >
                      Rótulo curto (eixo do radar)
                    </Label>
                    <span className="text-[10px] text-zinc-400">
                      {bancoRotulo.length}/{RATING_MAX_ROTULO_LENGTH}
                    </span>
                  </div>
                  <Input
                    id="banco-rotulo"
                    type="text"
                    maxLength={RATING_MAX_ROTULO_LENGTH}
                    value={bancoRotulo}
                    onChange={(e) => setBancoRotulo(e.target.value)}
                    placeholder="Ex.: Pontualidade"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="banco-categoria"
                      className="text-xs font-semibold"
                    >
                      Categoria (opcional)
                    </Label>
                    <span className="text-[10px] text-zinc-400">
                      {bancoCategoria.length}/{RATING_MAX_CATEGORIA_LENGTH}
                    </span>
                  </div>
                  <Input
                    id="banco-categoria"
                    type="text"
                    maxLength={RATING_MAX_CATEGORIA_LENGTH}
                    value={bancoCategoria}
                    onChange={(e) => setBancoCategoria(e.target.value)}
                    placeholder="Ex.: Qualidade, Postura..."
                    className="h-9 text-xs"
                  />
                  <div className="flex flex-wrap gap-1 pt-1">
                    {CATEGORIA_SUGESTOES.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => setBancoCategoria(sug)}
                        className={cn(
                          "rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer",
                          bancoCategoria === sug
                            ? "border-blue-500/50 bg-blue-500/15 text-blue-700 dark:text-blue-300"
                            : "border-zinc-200 bg-zinc-50 text-zinc-500 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                        )}
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="banco-texto"
                      className="text-xs font-semibold"
                    >
                      Texto da pergunta <span className="text-red-500">*</span>
                    </Label>
                    <span className="text-[10px] text-zinc-400">
                      {bancoTexto.length}/{RATING_MAX_PERGUNTA_LENGTH}
                    </span>
                  </div>
                  <textarea
                    ref={bancoPerguntaInputRef}
                    id="banco-texto"
                    rows={3}
                    required
                    maxLength={RATING_MAX_PERGUNTA_LENGTH}
                    value={bancoTexto}
                    onChange={(e) => setBancoTexto(e.target.value)}
                    placeholder="Ex.: O agente chegou no local dentro do prazo acordado?"
                    className="w-full rounded-md border border-zinc-200 bg-transparent px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:text-zinc-100 dark:focus-visible:ring-zinc-300 resize-none"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={savingBanco}
                  className="w-full bg-blue-600 text-white hover:bg-blue-700"
                >
                  {savingBanco ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Salvando...
                    </>
                  ) : editingBancoId ? (
                    <>
                      <Save className="h-4 w-4" />
                      Salvar Alterações
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Adicionar ao Banco
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Lista de Perguntas Cadastradas */}
          <Card className="lg:col-span-8 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
            <CardHeader className="pb-4 space-y-3 border-b border-zinc-200/70 dark:border-zinc-800/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Perguntas Cadastradas ({bankTabFiltradas.length})
                </h2>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("uens")}
                  className="h-8 text-xs"
                >
                  Ir para Drag &amp; Drop nas UENs
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-8 relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    type="search"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Buscar por rótulo, categoria ou texto..."
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <select
                    value={bankCategoriaFilter}
                    onChange={(e) => setBankCategoriaFilter(e.target.value)}
                    className="h-9 w-full rounded-md border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                  >
                    <option value="">Todas as categorias</option>
                    {categoriasDisponiveis.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-3">
              {bancoPerguntas.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 py-14 text-center space-y-2">
                  <BookOpen className="h-8 w-8 mx-auto text-zinc-400" />
                  <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                    Seu banco de perguntas está vazio
                  </p>
                  <p className="text-xs text-zinc-500">
                    Use o formulário ao lado para registrar perguntas padrão e
                    reaproveitá-las nas UENs de Inteligência.
                  </p>
                </div>
              ) : bankTabFiltradas.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-500">
                  Nenhuma pergunta encontrada para os filtros aplicados.
                </p>
              ) : (
                bankTabFiltradas.map((item) => {
                  const uensUsando = usoPorPerguntaMap.get(item.id) || [];
                  const isConfirmingDelete = confirmDeleteId === item.id;
                  const isDeleting = deletingBancoId === item.id;
                  const targetUenVal =
                    copyTargetUenByPergunta[item.id] || selectedUenId || "";

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.rotuloCurto && (
                              <span className="inline-flex items-center rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-[11px] font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100">
                                {item.rotuloCurto}
                              </span>
                            )}
                            {item.categoria && (
                              <span className="inline-flex items-center rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 dark:text-blue-300">
                                {item.categoria}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-snug">
                            {item.pergunta}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {uensUsando.length > 0 ? (
                              <>
                                <span>Em uso em:</span>
                                {uensUsando.map((uenNome) => (
                                  <span
                                    key={uenNome}
                                    className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
                                  >
                                    {uenNome}
                                  </span>
                                ))}
                              </>
                            ) : (
                              <span className="italic">
                                Ainda não vinculada a nenhuma UEN
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleStartEditBanco(item)}
                            className="h-7 px-2 text-xs"
                            title="Editar pergunta"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>

                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2 py-0.5">
                              <span className="text-[10.5px] font-semibold text-red-700 dark:text-red-300">
                                Excluir?
                              </span>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleDeleteBanco(item.id)}
                                className="rounded px-1.5 py-0.5 text-[10.5px] font-bold text-red-700 hover:bg-red-500/20 dark:text-red-300 cursor-pointer"
                              >
                                {isDeleting ? "..." : "Sim"}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-600 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="h-7 px-2 text-xs text-zinc-500 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                              title="Excluir pergunta do banco"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>

                      {uens.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200/70 dark:border-zinc-800/80 pt-2.5">
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Copiar para UEN:
                          </span>
                          <select
                            value={targetUenVal}
                            onChange={(e) =>
                              setCopyTargetUenByPergunta((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                          >
                            {uens.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.nome}
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleCopyFromBankTabToUen(item)}
                            className="h-7 px-2.5 text-[11px] border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                          >
                            <Copy className="h-3 w-3" />
                            Copiar para UEN
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
