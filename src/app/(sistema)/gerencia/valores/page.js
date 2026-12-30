"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Coins,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  Clock,
  Route,
  Zap,
  Check,
  Calculator,
  DollarSign,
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

function formatMoeda(valor) {
  const num = Number(valor) || 0;
  return num.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatNumero(valor) {
  const num = Number(valor) || 0;
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export default function GerenciaValoresPage() {
  const { apiFetch } = useApiAuth();
  const [valores, setValores] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const podeGerenciarValores = Boolean(minhasPermissoes?.gerenciar_valores);

  // Estado da Sheet (Criação e Edição)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedValor, setSelectedValor] = useState(null);

  // Campos do formulário
  const [tipo, setTipo] = useState("");
  const [valorFixo, setValorFixo] = useState("0");
  const [franquiaHoras, setFranquiaHoras] = useState("0");
  const [franquiaKm, setFranquiaKm] = useState("0");
  const [valorHoraAdicional, setValorHoraAdicional] = useState("0");
  const [valorKmAdicional, setValorKmAdicional] = useState("0");
  const [submitting, setSubmitting] = useState(false);

  const carregarValores = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingList(true);
    try {
      const response = await apiFetch("/api/gerencia/valores", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar valores", {
          description: data.error || "Não foi possível consultar os registros.",
        });
        return;
      }

      setValores(data.valores || []);
      if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
        setMinhasPermissoes(data.minhasPermissoes);
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível buscar a lista de acionamentos e valores.",
      });
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [apiFetch]);

  const handleRefresh = () => {
    setLoadingList(true);
    carregarValores();
  };

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch("/api/gerencia/valores", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (isMounted) {
          if (!response.ok) {
            toast.error("Erro ao carregar valores", {
              description:
                data.error || "Não foi possível consultar os registros.",
            });
            setLoadingList(false);
            return;
          }

          setValores(data.valores || []);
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
            description: "Não foi possível buscar a lista de valores.",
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
    if (!podeGerenciarValores) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_valores' habilitada.",
      });
      return;
    }
    setSheetMode("create");
    setSelectedValor(null);
    setTipo("");
    setValorFixo("0");
    setFranquiaHoras("0");
    setFranquiaKm("0");
    setValorHoraAdicional("0");
    setValorKmAdicional("0");
    setSheetOpen(true);
  };

  // Abertura para Edição
  const handleOpenEditSheet = (item) => {
    if (!podeGerenciarValores) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_valores' habilitada.",
      });
      return;
    }
    setSheetMode("edit");
    setSelectedValor(item);
    setTipo(item.tipo || "");
    setValorFixo(String(item.valorFixo ?? 0));
    setFranquiaHoras(String(item.franquiaHoras ?? 0));
    setFranquiaKm(String(item.franquiaKm ?? 0));
    setValorHoraAdicional(String(item.valorHoraAdicional ?? 0));
    setValorKmAdicional(String(item.valorKmAdicional ?? 0));
    setSheetOpen(true);
  };

  // Submissão do formulário
  const handleSubmitSheet = async (e) => {
    e.preventDefault();

    if (!podeGerenciarValores) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_valores' habilitada.",
      });
      return;
    }

    setSubmitting(true);

    const payload = {
      tipo: tipo.trim(),
      valorFixo: parseFloat(valorFixo) || 0,
      franquiaHoras: parseFloat(franquiaHoras) || 0,
      franquiaKm: parseFloat(franquiaKm) || 0,
      valorHoraAdicional: parseFloat(valorHoraAdicional) || 0,
      valorKmAdicional: parseFloat(valorKmAdicional) || 0,
    };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/gerencia/valores", {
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

        toast.success("Tipo de acionamento cadastrado", {
          description: `${data.valor.tipo} foi salvo com sucesso na coleção valores.`,
        });

        setValores((prev) =>
          [...prev, data.valor].sort((a, b) =>
            a.tipo.localeCompare(b.tipo, "pt-BR")
          )
        );
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedValor) {
        const response = await apiFetch("/api/gerencia/valores", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedValor.id,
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

        toast.success("Acionamento atualizado", {
          description: `Os valores de ${payload.tipo} foram salvos com sucesso.`,
        });

        setValores((prev) =>
          prev
            .map((item) =>
              item.id === selectedValor.id
                ? {
                    ...item,
                    ...payload,
                    ...(data.valor || {}),
                  }
                : item
            )
            .sort((a, b) => a.tipo.localeCompare(b.tipo, "pt-BR"))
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

  // Exclusão de acionamento
  const handleDelete = async (item) => {
    if (!podeGerenciarValores) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'gerenciar_valores' habilitada.",
      });
      return;
    }

    setDeletingId(item.id);
    try {
      const response = await apiFetch("/api/gerencia/valores", {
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

      setValores((prev) => prev.filter((v) => v.id !== item.id));
      toast.info("Acionamento removido", {
        description: `${item.tipo} foi excluído com sucesso.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível concluir a remoção.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const valoresFiltrados = valores.filter((item) => {
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return true;
    return item.tipo?.toLowerCase().includes(termo);
  });

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="valores-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Valores</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Coins className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Gestão de Valores e Acionamentos
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Parametrize tipos de acionamentos, valores fixos, franquias de horas/quilômetros e tarifas de excedentes.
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
            data-tour="valores-novo"
            onClick={handleOpenCreateSheet}
            disabled={!podeGerenciarValores}
            title={
              !podeGerenciarValores
                ? "Sem permissão para gerenciar valores (gerenciar_valores = true)"
                : "Novo tipo de acionamento"
            }
            className={cn(
              !podeGerenciarValores &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Novo Acionamento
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
              <div data-tour="valores-busca" className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por tipo de acionamento..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Total: <strong>{valoresFiltrados.length}</strong> tipo(s) de acionamento
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">
                  Carregando tabela de valores e acionamentos...
                </span>
              </div>
            ) : valoresFiltrados.length === 0 ? (
              <div data-tour="valores-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <Coins className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum tipo de acionamento cadastrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Novo Acionamento&rdquo; para criar o primeiro registro na coleção valores.
                </p>
              </div>
            ) : (
              <div data-tour="valores-tabela" className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-1/4">Tipo de Acionamento</TableHead>
                      <TableHead>Valor Fixo</TableHead>
                      <TableHead>Franquia Horas</TableHead>
                      <TableHead>Franquia KM</TableHead>
                      <TableHead>Hora Adicional</TableHead>
                      <TableHead>KM Adicional</TableHead>
                      <TableHead className="text-right w-40">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {valoresFiltrados.map((v) => {
                      const isDeleting = deletingId === v.id;

                      return (
                        <TableRow key={v.id}>
                          {/* Tipo */}
                          <TableCell className="font-semibold text-zinc-900 dark:text-zinc-100 align-middle">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                <Zap className="h-4 w-4" />
                              </div>
                              <span className="truncate">{v.tipo}</span>
                            </div>
                          </TableCell>

                          {/* Valor Fixo */}
                          <TableCell className="text-xs align-middle">
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                              <Coins className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                              {formatMoeda(v.valorFixo)}
                            </span>
                          </TableCell>

                          {/* Franquia de Horas */}
                          <TableCell className="text-xs align-middle">
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                              <Clock className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                              {formatNumero(v.franquiaHoras)}h
                            </span>
                          </TableCell>

                          {/* Franquia de KM */}
                          <TableCell className="text-xs align-middle">
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                              <Route className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                              {formatNumero(v.franquiaKm)} km
                            </span>
                          </TableCell>

                          {/* Valor Hora Adicional */}
                          <TableCell className="text-xs align-middle">
                            <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 bg-white px-2.5 py-1 font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                              {formatMoeda(v.valorHoraAdicional)}
                              <span className="text-[10px] text-zinc-400">/h</span>
                            </span>
                          </TableCell>

                          {/* Valor KM Adicional */}
                          <TableCell className="text-xs align-middle">
                            <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 bg-white px-2.5 py-1 font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                              {formatMoeda(v.valorKmAdicional)}
                              <span className="text-[10px] text-zinc-400">/km</span>
                            </span>
                          </TableCell>

                          {/* Ações */}
                          <TableCell className="text-right align-middle">
                            <div className="inline-flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!podeGerenciarValores}
                                onClick={() => handleOpenEditSheet(v)}
                                title={
                                  !podeGerenciarValores
                                    ? "Sem permissão para editar valores (gerenciar_valores = true)"
                                    : "Editar acionamento"
                                }
                                className={cn(
                                  "h-8 px-3 text-xs",
                                  !podeGerenciarValores &&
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
                                disabled={isDeleting || !podeGerenciarValores}
                                onClick={() => handleDelete(v)}
                                title={
                                  !podeGerenciarValores
                                    ? "Sem permissão para excluir valores (gerenciar_valores = true)"
                                    : "Excluir acionamento"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarValores &&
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

      {/* Sheet de Metade da Tela (lg:w-1/2) para Criação e Edição */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <Coins className="h-3.5 w-3.5" />
                {sheetMode === "create"
                  ? "Novo Tipo de Acionamento"
                  : "Edição de Acionamento"}
              </div>
              <SheetTitle>
                {sheetMode === "create"
                  ? "Cadastrar Tipo de Acionamento"
                  : `Editar: ${selectedValor?.tipo}`}
              </SheetTitle>
              <SheetDescription>
                {sheetMode === "create"
                  ? "Defina o nome do tipo de acionamento, valor fixo base, franquias inclusas e valores para horas e quilômetros excedentes."
                  : "Atualize os parâmetros financeiros e limites de franquia deste tipo de acionamento."}
              </SheetDescription>
            </SheetHeader>

            <form
              id="valores-sheet-form"
              onSubmit={handleSubmitSheet}
              className="space-y-6 pt-2"
            >
              {/* Identificação e Valor Base */}
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <Zap className="h-3.5 w-3.5" />
                  <span>Identificação e Valor Base</span>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sheet-valor-tipo">Tipo de Acionamento</Label>
                  <div className="relative">
                    <Zap className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      id="sheet-valor-tipo"
                      name="tipo"
                      type="text"
                      placeholder="Ex.: Pronta Resposta, Preservação, Escolta, Averiguação..."
                      required
                      value={tipo}
                      onChange={(e) => setTipo(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sheet-valor-fixo">Valor Fixo (R$)</Label>
                  <div className="relative">
                    <DollarSign className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      id="sheet-valor-fixo"
                      name="valorFixo"
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      placeholder="Ex.: 250.00"
                      value={valorFixo}
                      onChange={(e) => setValorFixo(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Valor inicial cobrado pelo acionamento dentro do limite de franquia.
                  </p>
                </div>
              </div>

              {/* Franquias Inclusas */}
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Franquias Inclusas</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="sheet-franquia-horas">
                      Franquia de Horas (h)
                    </Label>
                    <div className="relative">
                      <Clock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="sheet-franquia-horas"
                        name="franquiaHoras"
                        type="number"
                        min={0}
                        step="0.5"
                        required
                        placeholder="Ex.: 3"
                        value={franquiaHoras}
                        onChange={(e) => setFranquiaHoras(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="sheet-franquia-km">
                      Franquia de Quilômetros (km)
                    </Label>
                    <div className="relative">
                      <Route className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="sheet-franquia-km"
                        name="franquiaKm"
                        type="number"
                        min={0}
                        step="1"
                        required
                        placeholder="Ex.: 50"
                        value={franquiaKm}
                        onChange={(e) => setFranquiaKm(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Tarifas Adicionais / Excedentes */}
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <Calculator className="h-3.5 w-3.5" />
                  <span>Valores Excedentes (Adicionais)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="sheet-hora-adicional">
                      Valor por Hora Adicional (R$)
                    </Label>
                    <div className="relative">
                      <Coins className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="sheet-hora-adicional"
                        name="valorHoraAdicional"
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        placeholder="Ex.: 50.00"
                        value={valorHoraAdicional}
                        onChange={(e) => setValorHoraAdicional(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="sheet-km-adicional">
                      Valor por KM Adicional (R$)
                    </Label>
                    <div className="relative">
                      <Coins className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="sheet-km-adicional"
                        name="valorKmAdicional"
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        placeholder="Ex.: 2.50"
                        value={valorKmAdicional}
                        onChange={(e) => setValorKmAdicional(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Resumo Visual do Modelo */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950 space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Resumo da Parametrização
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 text-xs">
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">
                      Valor Fixo:
                    </span>
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {formatMoeda(valorFixo)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">
                      Franquia Inclusa:
                    </span>
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {formatNumero(franquiaHoras)}h / {formatNumero(franquiaKm)} km
                    </strong>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">
                      Excedentes:
                    </span>
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      +{formatMoeda(valorHoraAdicional)}/h &bull; +
                      {formatMoeda(valorKmAdicional)}/km
                    </strong>
                  </div>
                </div>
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
              form="valores-sheet-form"
              disabled={submitting || !podeGerenciarValores}
              title={
                !podeGerenciarValores
                  ? "Sem permissão para salvar valores (gerenciar_valores = true)"
                  : undefined
              }
              className={cn(
                !podeGerenciarValores &&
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
                  Cadastrar Acionamento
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

