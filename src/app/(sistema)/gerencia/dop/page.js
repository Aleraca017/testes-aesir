"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Radio,
  Users,
  Shield,
  Save,
  RefreshCw,
  Loader2,
  Building,
  Plus,
  Trash2,
  GripVertical,
  Search,
  Activity,
  CheckCircle2,
  Briefcase,
  GitBranch,
  Layers,
  ArrowRight,
  RotateCcw,
  FileArchive,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const POSTOS = [
  {
    id: "Alfa",
    keyLower: "alfa",
    label: "Posto Alfa",
    shortLabel: "Alfa",
    badgeClass:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
    headerBorderClass: "border-t-blue-500",
    dotClass: "bg-blue-500",
    dropActiveClass:
      "border-blue-500 bg-blue-500/5 dark:border-blue-400 dark:bg-blue-500/10",
  },
  {
    id: "Bravo",
    keyLower: "bravo",
    label: "Posto Bravo",
    shortLabel: "Bravo",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    headerBorderClass: "border-t-amber-500",
    dotClass: "bg-amber-500",
    dropActiveClass:
      "border-amber-500 bg-amber-500/5 dark:border-amber-400 dark:bg-amber-500/10",
  },
  {
    id: "Charlie",
    keyLower: "charlie",
    label: "Posto Charlie",
    shortLabel: "Charlie",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    headerBorderClass: "border-t-emerald-500",
    dotClass: "bg-emerald-500",
    dropActiveClass:
      "border-emerald-500 bg-emerald-500/5 dark:border-emerald-400 dark:bg-emerald-500/10",
  },
];

export default function GerenciaDopPage() {
  const { apiFetch } = useApiAuth();
  const [loading, setLoading] = useState(true);
  const [plantaoAtual, setPlantaoAtual] = useState({
    alfa: null,
    bravo: null,
    charlie: null,
    atualizadoEm: null,
  });
  const [funcionariosDop, setFuncionariosDop] = useState([]);
  const [cargosEquipe, setCargosEquipe] = useState({}); // { [uid]: "Alfa" | "Bravo" | "Charlie" }
  const [savedCargosEquipe, setSavedCargosEquipe] = useState({});
  const [clientesDop, setClientesDop] = useState([]);
  const [tiposAtuacao, setTiposAtuacao] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});

  const podeGerenciarDop = Boolean(minhasPermissoes?.gerenciar_dop);

  // Estados de Drag and Drop e filtros
  const [draggedUid, setDraggedUid] = useState(null);
  const [dragOverTarget, setDragOverTarget] = useState(null); // "pool" | "Alfa" | "Bravo" | "Charlie"
  const [searchFuncionario, setSearchFuncionario] = useState("");
  const [savingPostos, setSavingPostos] = useState(false);

  // Estados de Clientes DOP (Switch selPlantao)
  const [searchCliente, setSearchCliente] = useState("");
  const [togglingClienteId, setTogglingClienteId] = useState(null);

  // Estados de Tipos de Atuações
  const [novoTipoInput, setNovoTipoInput] = useState("");
  const [addingTipo, setAddingTipo] = useState(false);
  const [removingTipo, setRemovingTipo] = useState(null);

  const carregarDadosDop = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const response = await apiFetch("/api/gerencia/dop", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar dados da DOP", {
          description:
            data.error || "Não foi possível consultar as configurações.",
        });
        return;
      }

      setPlantaoAtual(
        data.plantaoAtual || {
          alfa: null,
          bravo: null,
          charlie: null,
          atualizadoEm: null,
        }
      );
      setFuncionariosDop(data.funcionariosDop || []);
      setCargosEquipe(data.cargosEquipe || {});
      setSavedCargosEquipe(data.cargosEquipe || {});
      setClientesDop(data.clientesDop || []);
      setTiposAtuacao(data.tiposAtuacao || []);
      if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
        setMinhasPermissoes(data.minhasPermissoes);
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível conectar ao servidor para buscar a DOP.",
      });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    carregarDadosDop();
  }, [carregarDadosDop]);

  // Verifica se há alterações pendentes nos postos
  const hasUnsavedPostos = useMemo(() => {
    const keysA = Object.keys(cargosEquipe);
    const keysB = Object.keys(savedCargosEquipe);
    if (keysA.length !== keysB.length) return true;
    return keysA.some((k) => cargosEquipe[k] !== savedCargosEquipe[k]);
  }, [cargosEquipe, savedCargosEquipe]);

  // Move um funcionário para um posto ("Alfa" | "Bravo" | "Charlie") ou de volta para a caixa geral (null)
  const handleMoveFuncionario = (uid, targetPosto) => {
    if (!podeGerenciarDop) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_dop' habilitada.",
      });
      return;
    }
    if (!uid) return;
    setCargosEquipe((prev) => {
      const next = { ...prev };
      if (!targetPosto || targetPosto === "pool") {
        delete next[uid];
      } else {
        next[uid] = targetPosto;
      }
      return next;
    });
  };

  // Handlers de Drag and Drop nativos HTML5
  const handleDragStart = (e, uid) => {
    if (!podeGerenciarDop) {
      e.preventDefault();
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_dop' habilitada.",
      });
      return;
    }
    setDraggedUid(uid);
    e.dataTransfer.setData("text/plain", uid);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnd = () => {
    setDraggedUid(null);
    setDragOverTarget(null);
  };

  const handleDragOverBox = (e, targetId) => {
    if (!podeGerenciarDop) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverTarget !== targetId) {
      setDragOverTarget(targetId);
    }
  };

  const handleDragLeaveBox = (e, targetId) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      if (dragOverTarget === targetId) {
        setDragOverTarget(null);
      }
    }
  };

  const handleDropOnBox = (e, targetId) => {
    if (!podeGerenciarDop) return;
    e.preventDefault();
    const uidFromData = e.dataTransfer.getData("text/plain") || draggedUid;
    if (uidFromData) {
      handleMoveFuncionario(
        uidFromData,
        targetId === "pool" ? null : targetId
      );
    }
    setDraggedUid(null);
    setDragOverTarget(null);
  };

  // Salvar configuração dos postos no banco 'centrais' -> config_plantao_dop/cargos_equipe
  const handleSalvarPostos = async () => {
    if (!podeGerenciarDop) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_dop' habilitada.",
      });
      return;
    }
    setSavingPostos(true);
    try {
      const response = await apiFetch("/api/gerencia/dop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "salvar_postos",
          cargosEquipe,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Erro ao salvar postos",
          {
            description:
              data.error ||
              "Não foi possível gravar os postos no banco centrais.",
          }
        );
        return;
      }

      setCargosEquipe(data.cargosEquipe || {});
      setSavedCargosEquipe(data.cargosEquipe || {});
      toast.success("Postos da equipe salvos", {
        description:
          "A distribuição nos postos Alfa, Bravo e Charlie foi atualizada em config_plantao_dop/cargos_equipe.",
      });
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao salvar os postos da equipe.",
      });
    } finally {
      setSavingPostos(false);
    }
  };

  // Alterna switch selPlantao de um cliente da DOP
  const handleToggleClientePlantao = async (cliente) => {
    if (!podeGerenciarDop) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_dop' habilitada.",
      });
      return;
    }

    const nextValue = !cliente.selPlantao;
    setTogglingClienteId(cliente.id);

    // Atualização otimista
    setClientesDop((prev) =>
      prev.map((c) =>
        c.id === cliente.id ? { ...c, selPlantao: nextValue } : c
      )
    );

    try {
      const response = await apiFetch("/api/gerencia/dop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_cliente_plantao",
          clienteId: cliente.id,
          selPlantao: nextValue,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        // Reverte caso ocorra erro
        setClientesDop((prev) =>
          prev.map((c) =>
            c.id === cliente.id ? { ...c, selPlantao: !nextValue } : c
          )
        );
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Erro ao atualizar cliente",
          {
            description:
              data.error || "Não foi possível alterar o status de plantão.",
          }
        );
        return;
      }

      toast.success(
        nextValue ? "Cliente habilitado no plantão" : "Cliente removido do plantão",
        {
          description: `${cliente.nome} agora está com selPlantao = ${String(
            nextValue
          )}.`,
        }
      );
    } catch {
      setClientesDop((prev) =>
        prev.map((c) =>
          c.id === cliente.id ? { ...c, selPlantao: !nextValue } : c
        )
      );
      toast.error("Erro de conexão", {
        description: "Não foi possível atualizar o cliente no momento.",
      });
    } finally {
      setTogglingClienteId(null);
    }
  };

  // Adicionar tipo de atuação em config_plantao_dop/tipo_atuacoes
  const handleAddTipoAtuacao = async (e) => {
    e?.preventDefault();
    if (!podeGerenciarDop) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_dop' habilitada.",
      });
      return;
    }
    const trimmed = novoTipoInput.trim();
    if (!trimmed) return;

    setAddingTipo(true);
    try {
      const response = await apiFetch("/api/gerencia/dop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "adicionar_tipo_atuacao",
          tipo: trimmed,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Não foi possível adicionar",
          {
            description:
              data.error || "Verifique se o tipo já existe e tente novamente.",
          }
        );
        return;
      }

      setTiposAtuacao(data.tiposAtuacao || []);
      setNovoTipoInput("");
      toast.success("Tipo de atuação adicionado", {
        description: `"${trimmed}" foi salvo em config_plantao_dop/tipo_atuacoes.`,
      });
    } catch {
      toast.error("Erro de comunicação", {
        description: "Não foi possível salvar o tipo de atuação.",
      });
    } finally {
      setAddingTipo(false);
    }
  };

  // Remover tipo de atuação de config_plantao_dop/tipo_atuacoes
  const handleRemoveTipoAtuacao = async (tipoNome) => {
    if (!podeGerenciarDop) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_dop' habilitada.",
      });
      return;
    }
    setRemovingTipo(tipoNome);
    try {
      const response = await apiFetch("/api/gerencia/dop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "remover_tipo_atuacao",
          tipo: tipoNome,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Erro ao remover tipo",
          {
            description:
              data.error || "Não foi possível excluir o tipo de atuação.",
          }
        );
        return;
      }

      setTiposAtuacao(data.tiposAtuacao || []);
      toast.info("Tipo de atuação removido", {
        description: `"${tipoNome}" foi removido da lista.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Falha ao remover tipo de atuação.",
      });
    } finally {
      setRemovingTipo(null);
    }
  };

  // Separação dos funcionários entre a caixa geral (sem posto) e as caixas Alfa, Bravo e Charlie
  const funcionariosSemPosto = useMemo(() => {
    const termo = searchFuncionario.toLowerCase().trim();
    return funcionariosDop.filter((f) => {
      const postoAtual = cargosEquipe[f.uid];
      if (postoAtual && ["Alfa", "Bravo", "Charlie"].includes(postoAtual)) {
        return false;
      }
      if (!termo) return true;
      return (
        f.nome?.toLowerCase().includes(termo) ||
        f.cargo?.toLowerCase().includes(termo) ||
        f.uenNome?.toLowerCase().includes(termo)
      );
    });
  }, [funcionariosDop, cargosEquipe, searchFuncionario]);

  const funcionariosPorPosto = useMemo(() => {
    const map = { Alfa: [], Bravo: [], Charlie: [] };
    const dopMap = new Map(funcionariosDop.map((f) => [f.uid, f]));

    for (const [uid, posto] of Object.entries(cargosEquipe)) {
      if (map[posto]) {
        const func = dopMap.get(uid) || {
          uid,
          nome: `Colaborador (${uid.slice(0, 6)})`,
          cargo: "",
          uenNome: "",
        };
        map[posto].push(func);
      }
    }

    for (const p of ["Alfa", "Bravo", "Charlie"]) {
      map[p].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    }

    return map;
  }, [funcionariosDop, cargosEquipe]);

  const clientesDopFiltrados = useMemo(() => {
    const termo = searchCliente.toLowerCase().trim();
    if (!termo) return clientesDop;
    return clientesDop.filter(
      (c) =>
        c.nome?.toLowerCase().includes(termo) ||
        c.uenNome?.toLowerCase().includes(termo)
    );
  }, [clientesDop, searchCliente]);

  const totalClientesAtivosPlantao = useMemo(
    () => clientesDop.filter((c) => c.selPlantao).length,
    [clientesDop]
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-8">
      {/* CABEÇALHO DA PÁGINA */}
      <motion.div
        data-tour="dop-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>DOP</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Radio className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Configuração e Plantão DOP
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Monitoramento do plantão atual, alocação de postos da equipe (Alfa,
            Bravo e Charlie), clientes habilitados para plantão e tipos de
            atuações.
          </p>
        </div>

        <div className="flex  flex-row items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => carregarDadosDop()}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>

          <Button variant="outline" asChild>
            <Link href="/gerencia/dop/padroes-arquivamento" className="w-full flex flex-row items-center justify-center gap-2">
              <FileArchive className="h-4 w-4" />
              Padrões de Arquivamento
            </Link>
          </Button>
        </div>
      </motion.div>

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200/80 bg-white py-24 text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-950 dark:text-zinc-400 gap-3">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-xs font-medium">
            Consultando dados da DOP nos bancos interno e centrais...
          </span>
        </div>
      ) : (
        <>
          {/* 1. PRIMEIRA SEÇÃO: INFORMAÇÕES DO PLANTÃO ATUAL (plantao_dop/atual -> postosAtivos) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
          >
            <Card data-tour="dop-plantao-atual" className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm overflow-hidden">
              <CardHeader className="border-b border-zinc-100 dark:border-zinc-900 pb-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                      </span>
                      Plantão em Tempo Real
                    </div>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Activity className="h-5 w-5 text-zinc-700 dark:text-zinc-300" />
                      Operadores no Plantão Atual
                    </CardTitle>
                    <CardDescription>
                      Leitura direta do banco{" "}
                      <code className="text-[11px] font-mono bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 rounded">
                        centrais
                      </code>{" "}
                      em{" "}
                      <code className="text-[11px] font-mono bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 rounded">
                        plantao_dop / atual (postosAtivos)
                      </code>
                      .
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {POSTOS.map((posto) => {
                    const operadorAtivo = plantaoAtual?.[posto.keyLower];
                    return (
                      <div
                        key={posto.id}
                        className={cn(
                          "rounded-xl border border-zinc-200/90 bg-zinc-50/60 p-4 dark:border-zinc-800/90 dark:bg-zinc-900/40 border-t-4 transition-all",
                          posto.headerBorderClass
                        )}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider",
                              posto.badgeClass
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                posto.dotClass
                              )}
                            />
                            {posto.label}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                            postosAtivos.{posto.keyLower}
                          </span>
                        </div>

                        {operadorAtivo ? (
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-300 bg-white text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 shadow-2xs">
                              {(operadorAtivo.nome || "U")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                {operadorAtivo.nome}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                                <span>
                                  {operadorAtivo.cargo || "Operador DOP"}
                                </span>
                                {operadorAtivo.uenNome && (
                                  <>
                                    <span>&bull;</span>
                                    <span>{operadorAtivo.uenNome}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3 py-1 text-zinc-400 dark:text-zinc-500">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 text-xs">
                              —
                            </div>
                            <div>
                              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                Sem operador ativo no momento
                              </p>
                              <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                Posto {posto.shortLabel} livre
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* 2. SEGUNDA SEÇÃO: DRAG AND DROP DE POSTOS DA EQUIPE DOP (Alfa, Bravo, Charlie) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
          >
            <Card data-tour="dop-postos" className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
              <CardHeader className="border-b border-zinc-100 dark:border-zinc-900 pb-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Users className="h-5 w-5 text-zinc-700 dark:text-zinc-300" />
                      Distribuição de Postos da Equipe DOP
                    </CardTitle>
                    <CardDescription>
                      Arraste os colaboradores da diretoria{" "}
                      <strong>DOP</strong> entre a caixa geral e os postos{" "}
                      <strong>Alfa</strong>, <strong>Bravo</strong> e{" "}
                      <strong>Charlie</strong>. Ao salvar, os vínculos são
                      gravados em{" "}
                      <code className="text-[11px] font-mono bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 rounded">
                        config_plantao_dop / cargos_equipe
                      </code>
                      .
                    </CardDescription>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {hasUnsavedPostos && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCargosEquipe(savedCargosEquipe)}
                        disabled={savingPostos || !podeGerenciarDop}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Descartar
                      </Button>
                    )}

                    <Button
                      type="button"
                      onClick={handleSalvarPostos}
                      disabled={savingPostos || !podeGerenciarDop}
                      title={
                        !podeGerenciarDop
                          ? "Sem permissão para salvar postos (gerenciar_dop = true)"
                          : "Salvar postos da equipe DOP"
                      }
                      className={cn(
                        "gap-2",
                        !podeGerenciarDop &&
                          "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                      )}
                    >
                      {savingPostos ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Salvando Postos...
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          Salvar Postos
                          {hasUnsavedPostos && (
                            <span className="ml-0.5 h-2 w-2 rounded-full bg-amber-400" />
                          )}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-6">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
                  {/* CAIXA 1: TODOS OS FUNCIONÁRIOS DA DOP (SEM POSTO ATRIBUÍDO) */}
                  <div
                    onDragOver={(e) => handleDragOverBox(e, "pool")}
                    onDragLeave={(e) => handleDragLeaveBox(e, "pool")}
                    onDrop={(e) => handleDropOnBox(e, "pool")}
                    className={cn(
                      "rounded-xl border-2 border-dashed p-4 transition-all min-h-[380px] flex flex-col",
                      dragOverTarget === "pool"
                        ? "border-zinc-900 bg-zinc-100/70 dark:border-zinc-100 dark:bg-zinc-900/70"
                        : "border-zinc-200 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-900/30"
                    )}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                          Funcionários DOP
                        </h3>
                      </div>
                      <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                        {funcionariosSemPosto.length}
                      </span>
                    </div>

                    <div className="relative mb-3">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                      <Input
                        type="search"
                        placeholder="Filtrar colaborador..."
                        value={searchFuncionario}
                        onChange={(e) => setSearchFuncionario(e.target.value)}
                        className="h-8 pl-8 text-xs bg-white dark:bg-zinc-950"
                      />
                    </div>

                    <div className="flex-1 space-y-2 overflow-y-auto max-h-[420px] pr-0.5">
                      {funcionariosSemPosto.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center px-3">
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            {funcionariosDop.length === 0
                              ? "Nenhum usuário com diretoriaNome = DOP encontrado."
                              : "Todos os funcionários filtrados já estão alocados em postos."}
                          </p>
                          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
                            Arraste um colaborador de volta para cá para remover
                            seu posto.
                          </p>
                        </div>
                      ) : (
                        funcionariosSemPosto.map((func) => (
                          <div
                            key={func.uid}
                            draggable={podeGerenciarDop}
                            onDragStart={(e) => handleDragStart(e, func.uid)}
                            onDragEnd={handleDragEnd}
                            className={cn(
                              "group rounded-xl border border-zinc-200 bg-white p-3 shadow-2xs transition-all dark:border-zinc-800 dark:bg-zinc-950",
                              podeGerenciarDop
                                ? "cursor-grab active:cursor-grabbing hover:border-zinc-400 dark:hover:border-zinc-700"
                                : "cursor-not-allowed opacity-75",
                              draggedUid === func.uid && "opacity-40 scale-95"
                            )}
                          >
                            <div className="flex items-start gap-2.5">
                              <GripVertical className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                  {func.nome}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                  {func.cargo || "Sem cargo informado"}
                                </p>
                                {func.uenNome && (
                                  <span className="mt-1 inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                                    <GitBranch className="h-2.5 w-2.5" />
                                    {func.uenNome}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Atalhos rápidos por clique além do Drag & Drop */}
                            <div className="mt-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-900 flex items-center justify-between gap-1">
                              <span className="text-[10px] text-zinc-400">
                                Mover para:
                              </span>
                              <div className="flex items-center gap-1">
                                {POSTOS.map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    disabled={!podeGerenciarDop}
                                    onClick={() =>
                                      handleMoveFuncionario(func.uid, p.id)
                                    }
                                    className={cn(
                                      "rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 transition-colors dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
                                      podeGerenciarDop
                                        ? "hover:bg-zinc-900 hover:text-white dark:hover:bg-zinc-100 dark:hover:text-zinc-900 cursor-pointer"
                                        : "opacity-50 cursor-not-allowed"
                                    )}
                                    title={
                                      !podeGerenciarDop
                                        ? "Sem permissão (gerenciar_dop = true)"
                                        : `Alocar em ${p.label}`
                                    }
                                  >
                                    {p.shortLabel}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* CAIXAS 2, 3 e 4: ALFA, BRAVO e CHARLIE */}
                  {POSTOS.map((posto) => {
                    const listaNoPosto = funcionariosPorPosto[posto.id] || [];
                    const isOver = dragOverTarget === posto.id;

                    return (
                      <div
                        key={posto.id}
                        onDragOver={(e) => handleDragOverBox(e, posto.id)}
                        onDragLeave={(e) => handleDragLeaveBox(e, posto.id)}
                        onDrop={(e) => handleDropOnBox(e, posto.id)}
                        className={cn(
                          "rounded-xl border-2 p-4 transition-all min-h-[380px] flex flex-col border-t-4",
                          posto.headerBorderClass,
                          isOver
                            ? posto.dropActiveClass
                            : "border-zinc-200/90 bg-zinc-50/40 dark:border-zinc-800/90 dark:bg-zinc-900/25"
                        )}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "h-2.5 w-2.5 rounded-full",
                                posto.dotClass
                              )}
                            />
                            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                              {posto.shortLabel}
                            </h3>
                          </div>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[11px] font-bold",
                              posto.badgeClass
                            )}
                          >
                            {listaNoPosto.length}
                          </span>
                        </div>

                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-3">
                          Arraste colaboradores para a caixa{" "}
                          <strong>{posto.shortLabel}</strong>.
                        </p>

                        <div className="flex-1 space-y-2 overflow-y-auto max-h-[420px] pr-0.5">
                          {listaNoPosto.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-56 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-center px-4">
                              <Shield className="h-6 w-6 text-zinc-300 dark:text-zinc-700 mb-1.5" />
                              <p className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
                                Nenhum funcionário em {posto.shortLabel}
                              </p>
                              <p className="text-[11px] text-zinc-400/80 dark:text-zinc-600 mt-0.5">
                                Solte um colaborador aqui
                              </p>
                            </div>
                          ) : (
                            listaNoPosto.map((func) => (
                              <div
                                key={func.uid}
                                draggable={podeGerenciarDop}
                                onDragStart={(e) =>
                                  handleDragStart(e, func.uid)
                                }
                                onDragEnd={handleDragEnd}
                                className={cn(
                                  "group rounded-xl border border-zinc-200 bg-white p-3 shadow-2xs transition-all dark:border-zinc-800 dark:bg-zinc-950",
                                  podeGerenciarDop
                                    ? "cursor-grab active:cursor-grabbing hover:border-zinc-400 dark:hover:border-zinc-700"
                                    : "cursor-not-allowed opacity-75",
                                  draggedUid === func.uid &&
                                    "opacity-40 scale-95"
                                )}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2 min-w-0">
                                    <GripVertical className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                        {func.nome}
                                      </p>
                                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                        {func.cargo || "Colaborador DOP"}
                                      </p>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={!podeGerenciarDop}
                                    onClick={() =>
                                      handleMoveFuncionario(func.uid, null)
                                    }
                                    title={
                                      !podeGerenciarDop
                                        ? "Sem permissão (gerenciar_dop = true)"
                                        : "Remover deste posto"
                                    }
                                    className={cn(
                                      "rounded p-1 text-zinc-400 transition-colors",
                                      podeGerenciarDop
                                        ? "hover:bg-zinc-100 hover:text-red-500 dark:hover:bg-zinc-900 cursor-pointer"
                                        : "opacity-50 cursor-not-allowed"
                                    )}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-900 flex items-center justify-between gap-1">
                                  <span className="text-[10px] text-zinc-400">
                                    Trocar posto:
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {POSTOS.filter(
                                      (other) => other.id !== posto.id
                                    ).map((other) => (
                                      <button
                                        key={other.id}
                                        type="button"
                                        disabled={!podeGerenciarDop}
                                        onClick={() =>
                                          handleMoveFuncionario(
                                            func.uid,
                                            other.id
                                          )
                                        }
                                        title={
                                          !podeGerenciarDop
                                            ? "Sem permissão (gerenciar_dop = true)"
                                            : `Mover para ${other.label}`
                                        }
                                        className={cn(
                                          "rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 transition-colors dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
                                          podeGerenciarDop
                                            ? "hover:bg-zinc-900 hover:text-white dark:hover:bg-zinc-100 dark:hover:text-zinc-900 cursor-pointer"
                                            : "opacity-50 cursor-not-allowed"
                                        )}
                                      >
                                        {other.shortLabel}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* 3. TERCEIRA SEÇÃO: CLIENTES DA DOP (selPlantao) E TIPOS DE ATUAÇÕES */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.15 }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            {/* CAIXA DE SELEÇÃO DE CLIENTES DA DOP (Switch selPlantao) */}
            <Card data-tour="dop-clientes" className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm flex flex-col">
              <CardHeader className="border-b border-zinc-100 dark:border-zinc-900 pb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Building className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                      Clientes da DOP no Plantão
                    </CardTitle>
                    <CardDescription>
                      Ative ou desative o campo{" "}
                      <code className="text-[11px] font-mono bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 rounded">
                        selPlantao
                      </code>{" "}
                      no documento de cada cliente pertencente à DOP.
                    </CardDescription>
                  </div>

                  <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                    {totalClientesAtivosPlantao} / {clientesDop.length} ativos
                  </span>
                </div>

                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar cliente da DOP..."
                    value={searchCliente}
                    onChange={(e) => setSearchCliente(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
              </CardHeader>

              <CardContent className="pt-4 flex-1">
                {clientesDopFiltrados.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-12 text-center dark:border-zinc-800 px-4">
                    <Building className="h-7 w-7 text-zinc-400 mb-2" />
                    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Nenhum cliente vinculado à diretoria DOP encontrado
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                      Vincule clientes a uma UEN pertencente à diretoria DOP em
                      Gerência &gt; Clientes.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {clientesDopFiltrados.map((cliente) => {
                      const isToggling = togglingClienteId === cliente.id;
                      const ativo = Boolean(cliente.selPlantao);

                      return (
                        <div
                          key={cliente.id}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-all",
                            ativo
                              ? "border-zinc-300 bg-zinc-50/80 dark:border-zinc-700 dark:bg-zinc-900/60"
                              : "border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950"
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white dark:ring-zinc-900"
                              style={{
                                backgroundColor:
                                  cliente.corSistema || "#3b82f6",
                              }}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {cliente.nome}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {cliente.uenNome
                                  ? `UEN: ${cliente.uenNome}`
                                  : "Diretoria DOP"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={cn(
                                "text-[11px] font-medium",
                                ativo
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-zinc-400 dark:text-zinc-500"
                              )}
                            >
                              {ativo ? "Habilitado" : "Desabilitado"}
                            </span>

                            {/* Switch estilo shadcn */}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={ativo}
                              disabled={isToggling || !podeGerenciarDop}
                              onClick={() => handleToggleClientePlantao(cliente)}
                              title={
                                !podeGerenciarDop
                                  ? "Sem permissão para alterar clientes do plantão (gerenciar_dop = true)"
                                  : ativo
                                  ? "Desabilitar cliente no plantão"
                                  : "Habilitar cliente no plantão"
                              }
                              className={cn(
                                "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-zinc-300",
                                !podeGerenciarDop &&
                                  "disabled:pointer-events-auto",
                                ativo
                                  ? "bg-zinc-900 dark:bg-zinc-100"
                                  : "bg-zinc-200 dark:bg-zinc-800"
                              )}
                            >
                              <span
                                className={cn(
                                  "pointer-events-none block h-5 w-5 rounded-full bg-white shadow-lg ring-0 transition-transform dark:bg-zinc-950",
                                  ativo ? "translate-x-5" : "translate-x-0"
                                )}
                              />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* CAIXA DE CONFIGURAÇÃO DE TIPOS DE ATUAÇÕES (config_plantao_dop/tipo_atuacoes) */}
            <Card data-tour="dop-atuacoes" className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm flex flex-col">
              <CardHeader className="border-b border-zinc-100 dark:border-zinc-900 pb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Layers className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                      Tipos de Atuações DOP
                    </CardTitle>
                    <CardDescription>
                      Gerencie a lista de tipos de atuações salva no banco{" "}
                      <code className="text-[11px] font-mono bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 rounded">
                        centrais
                      </code>{" "}
                      em{" "}
                      <code className="text-[11px] font-mono bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 rounded">
                        config_plantao_dop / tipo_atuacoes
                      </code>
                      .
                    </CardDescription>
                  </div>

                  <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                    {tiposAtuacao.length} tipo(s)
                  </span>
                </div>

                <form
                  onSubmit={handleAddTipoAtuacao}
                  className="flex items-center gap-2 mt-3"
                >
                  <Input
                    type="text"
                    disabled={!podeGerenciarDop}
                    placeholder="Novo tipo de atuação (ex.: Pronta Resposta, Monitoramento...)"
                    value={novoTipoInput}
                    onChange={(e) => setNovoTipoInput(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      addingTipo || !novoTipoInput.trim() || !podeGerenciarDop
                    }
                    title={
                      !podeGerenciarDop
                        ? "Sem permissão para adicionar tipos de atuação (gerenciar_dop = true)"
                        : "Adicionar tipo de atuação"
                    }
                    className={cn(
                      "h-9 px-3 shrink-0",
                      !podeGerenciarDop &&
                        "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                    )}
                  >
                    {addingTipo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        Adicionar
                      </>
                    )}
                  </Button>
                </form>
              </CardHeader>

              <CardContent className="pt-4 flex-1">
                {tiposAtuacao.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-12 text-center dark:border-zinc-800 px-4">
                    <Layers className="h-7 w-7 text-zinc-400 mb-2" />
                    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Nenhum tipo de atuação cadastrado
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                      Utilize o campo acima para adicionar tipos de atuação ao
                      documento <code className="font-mono">tipo_atuacoes</code>
                      .
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    <AnimatePresence initial={false}>
                      {tiposAtuacao.map((tipo) => {
                        const isRemoving = removingTipo === tipo;
                        return (
                          <motion.div
                            key={tipo}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96 }}
                            className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-3.5 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/40"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CheckCircle2 className="h-4 w-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
                              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                {tipo}
                              </span>
                            </div>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isRemoving || !podeGerenciarDop}
                              onClick={() => handleRemoveTipoAtuacao(tipo)}
                              className={cn(
                                "h-7 px-2 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400",
                                !podeGerenciarDop &&
                                  "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                              )}
                              title={
                                !podeGerenciarDop
                                  ? "Sem permissão para excluir tipo de atuação (gerenciar_dop = true)"
                                  : "Excluir tipo de atuação"
                              }
                            >
                              {isRemoving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </>
      )}
    </div>
  );
}

