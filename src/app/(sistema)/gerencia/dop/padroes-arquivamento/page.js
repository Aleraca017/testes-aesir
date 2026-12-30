"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  FileArchive,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Trash2,
  ArrowLeft,
  CheckCircle2,
  Lightbulb,
  Check,
  User,
  Calendar,
  AlignLeft,
  Type,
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

function formatDataHora(isoString) {
  if (!isoString) return "—";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export default function PadroesArquivamentoPage() {
  const { apiFetch } = useApiAuth();
  const [padroes, setPadroes] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("padroes"); // "padroes" (aprovado: true) | "sugestoes" (aprovado: false)

  const podeGerenciarPadrao = Boolean(
    minhasPermissoes?.gerenciar_padrao_arquivamento
  );

  // Estados de ação nas linhas da tabela
  const [processingId, setProcessingId] = useState(null);

  // Estado da Sheet de criação de novo padrão
  const [sheetOpen, setSheetOpen] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const carregarPadroes = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const response = await apiFetch("/api/gerencia/dop/padroes-arquivamento", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar padrões", {
          description:
            data.error ||
            "Não foi possível consultar a coleção arquivamento_opcoes.",
        });
        return;
      }

      setPadroes(data.padroes || []);
      if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
        setMinhasPermissoes(data.minhasPermissoes);
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível carregar os padrões de arquivamento.",
      });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    carregarPadroes();
  }, [carregarPadroes]);

  // Separação entre padrões aprovados (aprovado === true) e sugestões (aprovado === false)
  // Todos os itens retornados já possuem ativo === true
  const padroesAprovados = useMemo(
    () => padroes.filter((item) => item.aprovado !== false),
    [padroes]
  );

  const sugestoesPendentes = useMemo(
    () => padroes.filter((item) => item.aprovado === false),
    [padroes]
  );

  const listaExibida = useMemo(() => {
    const base =
      activeTab === "sugestoes" ? sugestoesPendentes : padroesAprovados;
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return base;

    return base.filter(
      (item) =>
        item.titulo?.toLowerCase().includes(termo) ||
        item.descricao?.toLowerCase().includes(termo) ||
        item.registradoPorNome?.toLowerCase().includes(termo) ||
        item.registradoPorEmail?.toLowerCase().includes(termo)
    );
  }, [activeTab, padroesAprovados, sugestoesPendentes, searchQuery]);

  // Abrir Sheet para cadastrar novo padrão
  const handleOpenCreateSheet = () => {
    if (!podeGerenciarPadrao) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_padrao_arquivamento' habilitada.",
      });
      return;
    }
    setTitulo("");
    setDescricao("");
    setSheetOpen(true);
  };

  // Criar novo padrão em arquivamento_opcoes
  const handleCreatePadrao = async (e) => {
    e.preventDefault();
    if (!podeGerenciarPadrao) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_padrao_arquivamento' habilitada.",
      });
      return;
    }
    if (!titulo.trim() || !descricao.trim()) return;

    setSubmitting(true);
    try {
      const response = await apiFetch("/api/gerencia/dop/padroes-arquivamento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: titulo.trim(),
          descricao: descricao.trim(),
          aprovado: true,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : data.title || "Erro ao criar padrão",
          {
            description:
              data.error || "Verifique os campos informados e tente novamente.",
          }
        );
        return;
      }

      setPadroes((prev) => [data.padrao, ...prev]);
      setSheetOpen(false);
      setTitulo("");
      setDescricao("");
      toast.success("Padrão de arquivamento criado", {
        description: `"${data.padrao.titulo}" foi salvo em arquivamento_opcoes.`,
      });
    } catch {
      toast.error("Erro de comunicação", {
        description: "Não foi possível salvar o padrão no momento.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Exclusão via Soft Delete (ativo = false)
  const handleSoftDelete = async (item) => {
    if (!podeGerenciarPadrao) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_padrao_arquivamento' habilitada.",
      });
      return;
    }
    setProcessingId(item.id);
    try {
      const response = await apiFetch("/api/gerencia/dop/padroes-arquivamento", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          ativo: false,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Erro ao excluir",
          {
            description:
              data.error ||
              "Não foi possível desativar o registro selecionado.",
          }
        );
        return;
      }

      // Remove da lista local (pois exibimos apenas os com ativo = true)
      setPadroes((prev) => prev.filter((p) => p.id !== item.id));
      toast.info("Item removido", {
        description: `"${item.titulo}" foi marcado como inativo (ativo = false).`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível concluir a exclusão.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  // Aprovar sugestão (aprovado = true)
  const handleAprovarSugestao = async (item) => {
    if (!podeGerenciarPadrao) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_padrao_arquivamento' habilitada.",
      });
      return;
    }
    setProcessingId(item.id);
    try {
      const response = await apiFetch("/api/gerencia/dop/padroes-arquivamento", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          aprovado: true,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Erro ao aprovar sugestão",
          {
            description: data.error || "Não foi possível aprovar este item.",
          }
        );
        return;
      }

      setPadroes((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, aprovado: true } : p))
      );
      toast.success("Sugestão aprovada", {
        description: `"${item.titulo}" agora faz parte dos padrões aprovados.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Falha ao aprovar sugestão.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="dop-padroes-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <Link
              href="/gerencia/dop"
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              DOP
            </Link>
            <span>&bull;</span>
            <span>Padrões de Arquivamento</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <FileArchive className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Padrões de Arquivamento
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Gerencie textos padronizados com título e descrição utilizados no
            plantão (<code className="font-mono text-xs">arquivamento_opcoes</code>
            ) e avalie sugestões enviadas.
          </p>
        </div>

        <div className="flex flex-row items-center gap-2.5">
          
           
          

          <Button
            type="button"
            variant="outline"
            onClick={() => carregarPadroes()}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>

          <Button
            type="button"
            data-tour="dop-padroes-novo"
            onClick={handleOpenCreateSheet}
            disabled={!podeGerenciarPadrao}
            title={
              !podeGerenciarPadrao
                ? "Sem permissão para cadastrar padrões (gerenciar_padrao_arquivamento = true)"
                : "Cadastrar novo padrão de arquivamento"
            }
            className={cn(
              !podeGerenciarPadrao &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Novo Padrão
          </Button>
        </div>
      </motion.div>

      {/* Navegação de Abas: Padrões Ativos vs Sugestões (com contador) */}
      <motion.div
        data-tour="dop-padroes-abas"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05 }}
        className="flex flex-wrap items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3"
      >
        <button
          type="button"
          onClick={() => setActiveTab("padroes")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer",
            activeTab === "padroes"
              ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
              : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          )}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Padrões Aprovados</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-bold",
              activeTab === "padroes"
                ? "bg-zinc-700 text-zinc-100 dark:bg-zinc-300 dark:text-zinc-900"
                : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            )}
          >
            {padroesAprovados.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("sugestoes")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer",
            activeTab === "sugestoes"
              ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
              : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          )}
        >
          <Lightbulb className="h-4 w-4" />
          <span>Sugestões</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-bold",
              sugestoesPendentes.length > 0
                ? "bg-amber-500 text-zinc-950"
                : activeTab === "sugestoes"
                ? "bg-zinc-700 text-zinc-100 dark:bg-zinc-300 dark:text-zinc-900"
                : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            )}
          >
            {sugestoesPendentes.length}
          </span>
        </button>
      </motion.div>

      {/* Card com Tabela */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.08 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div data-tour="dop-padroes-busca" className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por título, descrição ou autor..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Exibindo: <strong>{listaExibida.length}</strong>{" "}
                {activeTab === "sugestoes"
                  ? "sugestão(ões) pendente(s)"
                  : "padrão(ões) ativo(s)"}
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">
                  Carregando padrões de arquivamento...
                </span>
              </div>
            ) : listaExibida.length === 0 ? (
              <div data-tour="dop-padroes-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800 px-4">
                {activeTab === "sugestoes" ? (
                  <>
                    <Lightbulb className="h-8 w-8 text-zinc-400 mb-2" />
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Nenhuma sugestão pendente
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      Não há documentos com{" "}
                      <code className="font-mono">aprovado = false</code> no
                      momento.
                    </p>
                  </>
                ) : (
                  <>
                    <FileArchive className="h-8 w-8 text-zinc-400 mb-2" />
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Nenhum padrão de arquivamento encontrado
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      Clique em &ldquo;Novo Padrão&rdquo; para cadastrar um
                      texto de arquivamento para o plantão.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div data-tour="dop-padroes-tabela" className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-1/4">Título</TableHead>
                      <TableHead>Descrição (Texto do Plantão)</TableHead>
                      <TableHead className="w-52">Registrado por</TableHead>
                      <TableHead className="w-40">Criado em</TableHead>
                      <TableHead className="text-right w-44">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {listaExibida.map((item) => {
                      const isBusy = processingId === item.id;
                      return (
                        <TableRow key={item.id}>
                          {/* Título */}
                          <TableCell className="font-semibold text-zinc-900 dark:text-zinc-100 align-top">
                            <div className="flex items-start gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 mt-0.5">
                                <FileArchive className="h-4 w-4" />
                              </div>
                              <div className="space-y-1">
                                <p className="leading-snug">{item.titulo}</p>
                                {item.aprovado === false && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-400">
                                    Sugestão
                                  </span>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          {/* Descrição */}
                          <TableCell className="text-xs text-zinc-700 dark:text-zinc-300 align-top whitespace-pre-wrap leading-relaxed max-w-xl">
                            {item.descricao}
                          </TableCell>

                          {/* Registrado por */}
                          <TableCell className="text-xs align-top">
                            <div className="space-y-0.5">
                              <p className="font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                <span className="truncate">
                                  {item.registradoPorNome || "—"}
                                </span>
                              </p>
                              {item.registradoPorEmail && (
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                  {item.registradoPorEmail}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          {/* Criado em */}
                          <TableCell className="text-xs text-zinc-500 dark:text-zinc-400 align-top">
                            <div className="inline-flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                              <span>{formatDataHora(item.criadoEm)}</span>
                            </div>
                          </TableCell>

                          {/* Ações */}
                          <TableCell className="text-right align-top">
                            <div className="inline-flex items-center justify-end gap-2">
                              {activeTab === "sugestoes" && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={isBusy || !podeGerenciarPadrao}
                                  onClick={() => handleAprovarSugestao(item)}
                                  className={cn(
                                    "h-8 px-3 text-xs",
                                    !podeGerenciarPadrao &&
                                      "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                  )}
                                  title={
                                    !podeGerenciarPadrao
                                      ? "Sem permissão para aprovar sugestões (gerenciar_padrao_arquivamento = true)"
                                      : "Aprovar sugestão para uso no plantão"
                                  }
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <>
                                      <Check className="h-3.5 w-3.5" />
                                      Aprovar
                                    </>
                                  )}
                                </Button>
                              )}

                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isBusy || !podeGerenciarPadrao}
                                onClick={() => handleSoftDelete(item)}
                                className={cn(
                                  "h-8 px-3 text-xs",
                                  !podeGerenciarPadrao &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                                title={
                                  !podeGerenciarPadrao
                                    ? "Sem permissão para excluir padrões (gerenciar_padrao_arquivamento = true)"
                                    : "Excluir (Soft Delete: ativo = false)"
                                }
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <>
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Excluir
                                  </>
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

      {/* Sheet de Criação de Novo Padrão */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <FileArchive className="h-3.5 w-3.5" />
                Novo Padrão de Arquivamento
              </div>
              <SheetTitle>Cadastrar Texto de Arquivamento</SheetTitle>
              <SheetDescription>
                Crie um texto padronizado com título e descrição para utilização
                pelos operadores no plantão da DOP.
              </SheetDescription>
            </SheetHeader>

            <form
              id="padrao-arquivamento-form"
              onSubmit={handleCreatePadrao}
              className="space-y-5 pt-2"
            >
              <div className="space-y-2">
                <Label htmlFor="padrao-titulo">Título</Label>
                <div className="relative">
                  <Type className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    id="padrao-titulo"
                    type="text"
                    required
                    placeholder="Ex.: Alarme Falso - Sensor Perimetral, Sem Anormalidades..."
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="padrao-descricao"
                  className="flex items-center gap-2"
                >
                  <AlignLeft className="h-4 w-4 text-zinc-500" />
                  Descrição (Texto para o Plantão)
                </Label>
                <textarea
                  id="padrao-descricao"
                  required
                  rows={6}
                  placeholder="Digite o texto completo que será utilizado no arquivamento durante o plantão..."
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-xs transition-colors placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:ring-zinc-300"
                />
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
              form="padrao-arquivamento-form"
              disabled={
                submitting ||
                !titulo.trim() ||
                !descricao.trim() ||
                !podeGerenciarPadrao
              }
              title={
                !podeGerenciarPadrao
                  ? "Sem permissão (gerenciar_padrao_arquivamento = true)"
                  : undefined
              }
              className={cn(
                !podeGerenciarPadrao &&
                  "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
              )}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Salvar Padrão
                </>
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}

