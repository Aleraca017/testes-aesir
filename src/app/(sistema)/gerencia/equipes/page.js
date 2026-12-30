"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Network,
  Building2,
  GitBranch,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  FolderPlus,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

export default function GerenciaEquipesPage() {
  const { apiFetch } = useApiAuth();
  const [diretorias, setDiretorias] = useState([]);
  const [uens, setUens] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  // Permissões ativas do usuário logado (inclusive para perfil 'adm')
  const podeGerenciarDiretoria = Boolean(minhasPermissoes?.gerenciar_diretoria);
  const podeGerenciarEquipes = Boolean(minhasPermissoes?.gerenciar_equipes);

  // Estado da Sheet (metade da tela lg:w-1/2)
  // Modos: "create-diretoria" | "edit-diretoria" | "create-uen" | "edit-uen"
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create-diretoria");
  const [selectedDiretoria, setSelectedDiretoria] = useState(null);
  const [selectedUen, setSelectedUen] = useState(null);

  // Campos de formulário da Sheet
  const [nomeDiretoria, setNomeDiretoria] = useState("");
  const [novasUensInput, setNovasUensInput] = useState("");
  const [uensParaCriar, setUensParaCriar] = useState([]);

  const [nomeUen, setNomeUen] = useState("");
  const [diretoriaIdVinculo, setDiretoriaIdVinculo] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const carregarEquipes = useCallback(async () => {
    try {
      const response = await apiFetch("/api/gerencia/equipes", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar equipes", {
          description: data.error || "Não foi possível consultar os registros.",
        });
        setLoadingList(false);
        return;
      }

      setDiretorias(data.diretorias || []);
      setUens(data.uens || []);
      if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
        setMinhasPermissoes(data.minhasPermissoes);
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível buscar as diretorias e UENs.",
      });
    } finally {
      setLoadingList(false);
    }
  }, [apiFetch]);

  const handleRefresh = () => {
    setLoadingList(true);
    carregarEquipes();
  };

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch("/api/gerencia/equipes", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (isMounted) {
          if (!response.ok) {
            toast.error("Erro ao carregar equipes", {
              description:
                data.error || "Não foi possível consultar os registros.",
            });
            setLoadingList(false);
            return;
          }

          setDiretorias(data.diretorias || []);
          setUens(data.uens || []);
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
            description: "Não foi possível buscar as diretorias e UENs.",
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

  // 1. Abrir Sheet para Cadastrar Nova Diretoria (e já permitir vincular UENs iniciais)
  const handleOpenCreateDiretoria = () => {
    if (!podeGerenciarDiretoria) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_diretoria' habilitada.",
      });
      return;
    }
    setSheetMode("create-diretoria");
    setSelectedDiretoria(null);
    setNomeDiretoria("");
    setNovasUensInput("");
    setUensParaCriar([]);
    setSheetOpen(true);
  };

  // 2. Abrir Sheet para Editar Diretoria e gerenciar/vincular suas UENs
  const handleOpenEditDiretoria = (dir) => {
    if (!podeGerenciarDiretoria) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_diretoria' habilitada.",
      });
      return;
    }
    setSheetMode("edit-diretoria");
    setSelectedDiretoria(dir);
    setNomeDiretoria(dir.nome || "");
    setNovasUensInput("");
    setSheetOpen(true);
  };

  // 3. Abrir Sheet para Cadastrar/Vincular Nova UEN diretamente
  const handleOpenCreateUen = (preselectedDiretoriaId = "") => {
    if (!podeGerenciarEquipes) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_equipes' habilitada.",
      });
      return;
    }
    setSheetMode("create-uen");
    setSelectedUen(null);
    setNomeUen("");
    setDiretoriaIdVinculo(
      preselectedDiretoriaId || diretorias[0]?.id || ""
    );
    setSheetOpen(true);
  };

  // 4. Abrir Sheet para Editar uma UEN específica (nome ou diretoria vinculada)
  const handleOpenEditUen = (uen) => {
    if (!podeGerenciarEquipes) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_equipes' habilitada.",
      });
      return;
    }
    setSheetMode("edit-uen");
    setSelectedUen(uen);
    setNomeUen(uen.nome || "");
    setDiretoriaIdVinculo(uen.diretoriaID || "");
    setSheetOpen(true);
  };

  // Adiciona uma UEN na lista temporária durante a criação de uma Diretoria
  const handleAddTempUen = () => {
    if (!podeGerenciarEquipes) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_equipes' habilitada.",
      });
      return;
    }
    const trimmed = novasUensInput.trim();
    if (!trimmed) return;
    if (uensParaCriar.includes(trimmed)) {
      toast.info("UEN já adicionada na lista");
      return;
    }
    setUensParaCriar((prev) => [...prev, trimmed]);
    setNovasUensInput("");
  };

  const handleRemoveTempUen = (nomeRemover) => {
    setUensParaCriar((prev) => prev.filter((item) => item !== nomeRemover));
  };

  // Vincular rapidamente uma nova UEN dentro da Sheet de Edição da Diretoria
  const handleQuickAddUenInDiretoria = async () => {
    if (!podeGerenciarEquipes) {
      toast.error("Ação bloqueada", {
        description: "Você não possui a permissão 'gerenciar_equipes' habilitada.",
      });
      return;
    }

    const trimmed = novasUensInput.trim();
    if (!trimmed || !selectedDiretoria) return;

    setSubmitting(true);
    try {
      const response = await apiFetch("/api/gerencia/equipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: "uen",
          nome: trimmed,
          diretoriaID: selectedDiretoria.id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : data.title || "Erro ao vincular UEN",
          {
            description: data.error || "Não foi possível criar a UEN.",
          }
        );
        setSubmitting(false);
        return;
      }

      setUens((prev) =>
        [...prev, data.uen].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      );
      setNovasUensInput("");
      toast.success("UEN vinculada", {
        description: `${data.uen.nome} vinculada à diretoria ${selectedDiretoria.nome}.`,
      });
    } catch {
      toast.error("Erro de comunicação", {
        description: "Não foi possível vincular a UEN no momento.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Submissão principal da Sheet
  const handleSubmitSheet = async (e) => {
    e.preventDefault();

    if (
      (sheetMode === "create-diretoria" || sheetMode === "edit-diretoria") &&
      !podeGerenciarDiretoria
    ) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_diretoria' habilitada.",
      });
      return;
    }

    if (
      (sheetMode === "create-uen" || sheetMode === "edit-uen") &&
      !podeGerenciarEquipes
    ) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_equipes' habilitada.",
      });
      return;
    }

    setSubmitting(true);

    try {
      if (sheetMode === "create-diretoria") {
        // Inclui eventual texto que o usuário digitou no campo de UEN mas não clicou em "+"
        const listaFinalUens = [...uensParaCriar];
        if (
          novasUensInput.trim() &&
          !listaFinalUens.includes(novasUensInput.trim())
        ) {
          listaFinalUens.push(novasUensInput.trim());
        }

        const response = await apiFetch("/api/gerencia/equipes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tipo: "diretoria",
            nome: nomeDiretoria,
            uensNomes: listaFinalUens,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data.title || "Erro ao criar diretoria",
            {
              description: data.error || "Verifique os dados informados.",
            }
          );
          setSubmitting(false);
          return;
        }

        setDiretorias((prev) =>
          [...prev, data.diretoria].sort((a, b) =>
            a.nome.localeCompare(b.nome, "pt-BR")
          )
        );
        if (Array.isArray(data.uensCriadas) && data.uensCriadas.length > 0) {
          setUens((prev) =>
            [...prev, ...data.uensCriadas].sort((a, b) =>
              a.nome.localeCompare(b.nome, "pt-BR")
            )
          );
        }

        toast.success("Diretoria cadastrada com sucesso", {
          description:
            data.uensCriadas?.length > 0
              ? `${data.diretoria.nome} criada com ${data.uensCriadas.length} UEN(s) vinculada(s).`
              : `${data.diretoria.nome} registrada com sucesso.`,
        });

        setSheetOpen(false);
      } else if (sheetMode === "edit-diretoria" && selectedDiretoria) {
        const response = await apiFetch("/api/gerencia/equipes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tipo: "diretoria",
            id: selectedDiretoria.id,
            nome: nomeDiretoria,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data.title || "Erro ao atualizar diretoria",
            {
              description: data.error || "Não foi possível salvar as alterações.",
            }
          );
          setSubmitting(false);
          return;
        }

        setDiretorias((prev) =>
          prev
            .map((d) =>
              d.id === selectedDiretoria.id ? { ...d, nome: nomeDiretoria } : d
            )
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        );

        toast.success("Diretoria atualizada", {
          description: `Dados de ${nomeDiretoria} salvos com sucesso.`,
        });
        setSheetOpen(false);
      } else if (sheetMode === "create-uen") {
        const response = await apiFetch("/api/gerencia/equipes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tipo: "uen",
            nome: nomeUen,
            diretoriaID: diretoriaIdVinculo,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data.title || "Erro ao cadastrar UEN",
            {
              description: data.error || "Verifique os campos informados.",
            }
          );
          setSubmitting(false);
          return;
        }

        setUens((prev) =>
          [...prev, data.uen].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        );

        const dirNome =
          diretorias.find((d) => d.id === diretoriaIdVinculo)?.nome || "";

        toast.success("UEN cadastrada e vinculada", {
          description: `${data.uen.nome} vinculada à diretoria ${dirNome}.`,
        });
        setSheetOpen(false);
      } else if (sheetMode === "edit-uen" && selectedUen) {
        const response = await apiFetch("/api/gerencia/equipes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tipo: "uen",
            id: selectedUen.id,
            nome: nomeUen,
            diretoriaID: diretoriaIdVinculo,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data.title || "Erro ao editar UEN",
            {
              description: data.error || "Não foi possível salvar as alterações.",
            }
          );
          setSubmitting(false);
          return;
        }

        setUens((prev) =>
          prev
            .map((u) =>
              u.id === selectedUen.id
                ? { ...u, nome: nomeUen, diretoriaID: diretoriaIdVinculo }
                : u
            )
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        );

        toast.success("UEN atualizada", {
          description: `O vínculo e o nome de ${nomeUen} foram atualizados.`,
        });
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

  // Excluir UEN ou Diretoria
  const handleDelete = async (tipo, item) => {
    if (tipo === "diretoria" && !podeGerenciarDiretoria) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_diretoria' habilitada.",
      });
      return;
    }

    if (tipo === "uen" && !podeGerenciarEquipes) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_equipes' habilitada.",
      });
      return;
    }

    setDeletingId(item.id);
    try {
      const response = await apiFetch("/api/gerencia/equipes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo, id: item.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Não foi possível remover",
          {
            description: data.error || "Tente novamente em instantes.",
          }
        );
        setDeletingId(null);
        return;
      }

      if (tipo === "uen") {
        setUens((prev) => prev.filter((u) => u.id !== item.id));
        toast.info("UEN removida", {
          description: `${item.nome} foi desvinculada e removida.`,
        });
      } else {
        setDiretorias((prev) => prev.filter((d) => d.id !== item.id));
        setUens((prev) => prev.filter((u) => u.diretoriaID !== item.id));
        toast.info("Diretoria removida", {
          description: `${item.nome} e suas UENs vinculadas foram removidas.`,
        });
      }
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível concluir a remoção.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  // Filtra diretorias por nome da diretoria ou por nome de qualquer UEN vinculada a ela
  const diretoriasFiltradas = diretorias.filter((dir) => {
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return true;
    const uensDaDiretoria = uens.filter((u) => u.diretoriaID === dir.id);
    return (
      dir.nome?.toLowerCase().includes(termo) ||
      uensDaDiretoria.some((u) => u.nome?.toLowerCase().includes(termo))
    );
  });

  const uensDaDiretoriaSelecionada = selectedDiretoria
    ? uens.filter((u) => u.diretoriaID === selectedDiretoria.id)
    : [];

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho com Título e Botões de Ação */}
      <motion.div
        data-tour="equipes-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Equipes</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Network className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Diretorias e UENs
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Estruturação organizacional de diretorias e vinculação de Unidades Estratégicas de Negócios (UENs).
          </p>
        </div>

        <div data-tour="equipes-acoes" className="flex flex-wrap items-center gap-2.5">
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
            variant="secondary"
            onClick={() => handleOpenCreateUen("")}
            disabled={diretorias.length === 0 || !podeGerenciarEquipes}
            title={
              !podeGerenciarEquipes
                ? "Sem permissão para gerenciar UENs (gerenciar_equipes = true)"
                : diretorias.length === 0
                ? "Cadastre ao menos uma diretoria antes de vincular uma UEN"
                : "Vincular nova UEN a uma diretoria"
            }
            className={cn(
              !podeGerenciarEquipes &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <GitBranch className="h-4 w-4" />
            Nova UEN
          </Button>

          <Button
            type="button"
            onClick={handleOpenCreateDiretoria}
            disabled={!podeGerenciarDiretoria}
            title={
              !podeGerenciarDiretoria
                ? "Sem permissão para gerenciar diretorias (gerenciar_diretoria = true)"
                : "Cadastrar nova diretoria"
            }
            className={cn(
              !podeGerenciarDiretoria &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <FolderPlus className="h-4 w-4" />
            Cadastrar Diretoria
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
              <div data-tour="equipes-busca" className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por diretoria ou UEN..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <div className="flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  Diretorias: <strong>{diretorias.length}</strong>
                </span>
                <span>&bull;</span>
                <span>
                  UENs vinculadas: <strong>{uens.length}</strong>
                </span>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">
                  Carregando diretorias e UENs...
                </span>
              </div>
            ) : diretoriasFiltradas.length === 0 ? (
              <div data-tour="equipes-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <Building2 className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhuma diretoria encontrada
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Cadastrar Diretoria&rdquo; para criar a primeira diretoria e vincular suas UENs.
                </p>
              </div>
            ) : (
              <div data-tour="equipes-tabela" className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-1/3">Diretoria</TableHead>
                      <TableHead>UENs Vinculadas</TableHead>
                      <TableHead className="text-right w-52">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {diretoriasFiltradas.map((dir) => {
                      const uensVinculadas = uens.filter(
                        (u) => u.diretoriaID === dir.id
                      );
                      const isDeletingDir = deletingId === dir.id;

                      return (
                        <TableRow key={dir.id}>
                          {/* Coluna: Diretoria */}
                          <TableCell className="font-medium text-zinc-900 dark:text-zinc-100 align-top">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                <Building2 className="h-4 w-4" />
                              </div>
                              <div>
                                <p className="font-semibold">{dir.nome}</p>
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                  {uensVinculadas.length} UEN(s)
                                </span>
                              </div>
                            </div>
                          </TableCell>

                          {/* Coluna: UENs Vinculadas */}
                          <TableCell className="align-top">
                            {uensVinculadas.length === 0 ? (
                              <span className="text-xs italic text-zinc-400 dark:text-zinc-500">
                                Nenhuma UEN vinculada
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {uensVinculadas.map((uen) => (
                                  <button
                                    key={uen.id}
                                    type="button"
                                    onClick={() => handleOpenEditUen(uen)}
                                    disabled={!podeGerenciarEquipes}
                                    title={
                                      !podeGerenciarEquipes
                                        ? "Sem permissão para editar UENs (gerenciar_equipes = true)"
                                        : "Clique para editar esta UEN"
                                    }
                                    className={cn(
                                      "group inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
                                      podeGerenciarEquipes
                                        ? "hover:border-zinc-400 hover:bg-zinc-100 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                                        : "opacity-60 cursor-not-allowed"
                                    )}
                                  >
                                    <GitBranch className="h-3 w-3 text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200" />
                                    <span>{uen.nome}</span>
                                    {podeGerenciarEquipes && (
                                      <Pencil className="h-2.5 w-2.5 opacity-0 group-hover:opacity-100 transition-opacity ml-0.5" />
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                          </TableCell>

                          {/* Coluna: Ações */}
                          <TableCell className="text-right align-top">
                            <div className="inline-flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={!podeGerenciarEquipes}
                                onClick={() => handleOpenCreateUen(dir.id)}
                                title={
                                  !podeGerenciarEquipes
                                    ? "Sem permissão para vincular UENs (gerenciar_equipes = true)"
                                    : "Vincular nova UEN a esta diretoria"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarEquipes &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Vincular UEN
                              </Button>

                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!podeGerenciarDiretoria}
                                onClick={() => handleOpenEditDiretoria(dir)}
                                title={
                                  !podeGerenciarDiretoria
                                    ? "Sem permissão para editar diretorias (gerenciar_diretoria = true)"
                                    : "Editar diretoria e suas UENs"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarDiretoria &&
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
                                disabled={isDeletingDir || !podeGerenciarDiretoria}
                                onClick={() => handleDelete("diretoria", dir)}
                                title={
                                  !podeGerenciarDiretoria
                                    ? "Sem permissão para excluir diretorias (gerenciar_diretoria = true)"
                                    : "Excluir diretoria"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarDiretoria &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                {isDeletingDir ? (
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

      {/* Sheet de Metade da Tela (lg:w-1/2) para Criar/Editar Diretorias e UENs */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <Network className="h-3.5 w-3.5" />
                {sheetMode === "create-diretoria" && "Nova Diretoria"}
                {sheetMode === "edit-diretoria" && "Gerenciar Diretoria"}
                {sheetMode === "create-uen" && "Novo Vínculo de UEN"}
                {sheetMode === "edit-uen" && "Configuração de UEN"}
              </div>
              <SheetTitle>
                {sheetMode === "create-diretoria" && "Cadastrar Nova Diretoria"}
                {sheetMode === "edit-diretoria" &&
                  `Editar Diretoria: ${selectedDiretoria?.nome}`}
                {sheetMode === "create-uen" && "Vincular Nova UEN"}
                {sheetMode === "edit-uen" && `Editar UEN: ${selectedUen?.nome}`}
              </SheetTitle>
              <SheetDescription>
                {sheetMode === "create-diretoria" &&
                  "Informe o nome da diretoria. Você também já pode adicionar as UENs que ficarão vinculadas a ela."}
                {sheetMode === "edit-diretoria" &&
                  "Altere o nome da diretoria ou gerencie as UENs vinculadas a ela."}
                {sheetMode === "create-uen" &&
                  "Informe o nome da UEN e selecione a qual diretoria ela ficará vinculada."}
                {sheetMode === "edit-uen" &&
                  "Atualize o nome da UEN ou transfira o vínculo para outra diretoria."}
              </SheetDescription>
            </SheetHeader>

            <form
              id="equipes-sheet-form"
              onSubmit={handleSubmitSheet}
              className="space-y-6 pt-2"
            >
              {/* MODO: CRIAR OU EDITAR DIRETORIA */}
              {(sheetMode === "create-diretoria" ||
                sheetMode === "edit-diretoria") && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="sheet-nome-diretoria">
                      Nome da Diretoria
                    </Label>
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="sheet-nome-diretoria"
                        type="text"
                        placeholder="Ex.: Diretoria de Operações, Diretoria de Inteligência..."
                        required
                        value={nomeDiretoria}
                        onChange={(e) => setNomeDiretoria(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  {/* Vinculação de UENs na Criação da Diretoria */}
                  {sheetMode === "create-diretoria" && (
                    <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                      <div className="space-y-0.5">
                        <Label htmlFor="nova-uen-temp">
                          Vincular UENs a esta Diretoria (opcional)
                        </Label>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Digite o nome da UEN e clique em adicionar para já vinculá-la na criação.
                        </p>
                      </div>

                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <GitBranch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                          <Input
                            id="nova-uen-temp"
                            type="text"
                            placeholder="Nome da UEN..."
                            value={novasUensInput}
                            onChange={(e) => setNovasUensInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddTempUen();
                              }
                            }}
                            className="pl-9"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!podeGerenciarEquipes}
                          onClick={handleAddTempUen}
                          title={
                            !podeGerenciarEquipes
                              ? "Sem permissão para adicionar UENs (gerenciar_equipes = true)"
                              : undefined
                          }
                          className={cn(
                            !podeGerenciarEquipes &&
                              "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                          )}
                        >
                          <Plus className="h-4 w-4" />
                          Adicionar
                        </Button>
                      </div>

                      {uensParaCriar.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-2">
                          {uensParaCriar.map((uNome) => (
                            <span
                              key={uNome}
                              className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                            >
                              <GitBranch className="h-3 w-3 text-zinc-400" />
                              {uNome}
                              <button
                                type="button"
                                onClick={() => handleRemoveTempUen(uNome)}
                                className="text-zinc-400 hover:text-red-500 cursor-pointer"
                              >
                                &times;
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Gestão de UENs vinculadas na Edição da Diretoria */}
                  {sheetMode === "edit-diretoria" && selectedDiretoria && (
                    <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                      <div className="space-y-0.5">
                        <Label htmlFor="add-uen-diretoria">
                          UENs Vinculadas ({uensDaDiretoriaSelecionada.length})
                        </Label>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Adicione novas UENs ou remova vínculos existentes desta diretoria.
                        </p>
                      </div>

                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <GitBranch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                          <Input
                            id="add-uen-diretoria"
                            type="text"
                            placeholder="Nova UEN para vincular..."
                            value={novasUensInput}
                            onChange={(e) => setNovasUensInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleQuickAddUenInDiretoria();
                              }
                            }}
                            className="pl-9"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={submitting || !novasUensInput.trim() || !podeGerenciarEquipes}
                          onClick={handleQuickAddUenInDiretoria}
                          title={
                            !podeGerenciarEquipes
                              ? "Sem permissão para vincular UENs (gerenciar_equipes = true)"
                              : undefined
                          }
                          className={cn(
                            !podeGerenciarEquipes &&
                              "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                          )}
                        >
                          <Plus className="h-4 w-4" />
                          Vincular
                        </Button>
                      </div>

                      {uensDaDiretoriaSelecionada.length === 0 ? (
                        <p className="text-xs italic text-zinc-400 py-2">
                          Nenhuma UEN vinculada a esta diretoria ainda.
                        </p>
                      ) : (
                        <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
                          {uensDaDiretoriaSelecionada.map((u) => (
                            <div
                              key={u.id}
                              className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-2 font-medium text-zinc-800 dark:text-zinc-200">
                                <GitBranch className="h-3.5 w-3.5 text-zinc-400" />
                                <span>{u.nome}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={!podeGerenciarEquipes}
                                  onClick={() => handleOpenEditUen(u)}
                                  title={
                                    !podeGerenciarEquipes
                                      ? "Sem permissão para editar UENs (gerenciar_equipes = true)"
                                      : undefined
                                  }
                                  className={cn(
                                    "h-7 px-2 text-xs",
                                    !podeGerenciarEquipes &&
                                      "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                  )}
                                >
                                  <Pencil className="h-3 w-3" />
                                  Editar
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={deletingId === u.id || !podeGerenciarEquipes}
                                  onClick={() => handleDelete("uen", u)}
                                  title={
                                    !podeGerenciarEquipes
                                      ? "Sem permissão para excluir UENs (gerenciar_equipes = true)"
                                      : undefined
                                  }
                                  className={cn(
                                    "h-7 px-2 text-xs text-red-600 hover:text-red-700 dark:text-red-400",
                                    !podeGerenciarEquipes &&
                                      "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                  )}
                                >
                                  {deletingId === u.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3 w-3" />
                                  )}
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* MODO: CRIAR OU EDITAR UEN */}
              {(sheetMode === "create-uen" || sheetMode === "edit-uen") && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="sheet-nome-uen">Nome da UEN</Label>
                    <div className="relative">
                      <GitBranch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="sheet-nome-uen"
                        type="text"
                        placeholder="Ex.: UEN Sul, UEN Telecomunicações..."
                        required
                        value={nomeUen}
                        onChange={(e) => setNomeUen(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <Label>Diretoria Vinculada</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto p-0.5">
                      {diretorias.map((dir) => {
                        const active = diretoriaIdVinculo === dir.id;
                        return (
                          <button
                            key={dir.id}
                            type="button"
                            onClick={() => setDiretoriaIdVinculo(dir.id)}
                            className={cn(
                              "flex items-center justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                              active
                                ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-sm"
                                : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                            )}
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <Building2 className="h-4 w-4 shrink-0 opacity-80" />
                              <span className="text-xs font-semibold truncate">
                                {dir.nome}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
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
              form="equipes-sheet-form"
              disabled={
                submitting ||
                (sheetMode === "create-diretoria" || sheetMode === "edit-diretoria"
                  ? !podeGerenciarDiretoria
                  : !podeGerenciarEquipes)
              }
              title={
                (sheetMode === "create-diretoria" ||
                  sheetMode === "edit-diretoria") &&
                !podeGerenciarDiretoria
                  ? "Sem permissão para gerenciar diretorias (gerenciar_diretoria = true)"
                  : (sheetMode === "create-uen" || sheetMode === "edit-uen") &&
                    !podeGerenciarEquipes
                  ? "Sem permissão para gerenciar UENs (gerenciar_equipes = true)"
                  : undefined
              }
              className={cn(
                ((sheetMode === "create-diretoria" ||
                  sheetMode === "edit-diretoria")
                  ? !podeGerenciarDiretoria
                  : !podeGerenciarEquipes) &&
                  "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
              )}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : sheetMode === "create-diretoria" ? (
                <>
                  <FolderPlus className="h-4 w-4" />
                  Cadastrar Diretoria
                </>
              ) : sheetMode === "create-uen" ? (
                <>
                  <GitBranch className="h-4 w-4" />
                  Vincular UEN
                </>
              ) : (
                "Salvar Alterações"
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}

