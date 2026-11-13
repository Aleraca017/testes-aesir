"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Building,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  Palette,
  Network,
  Users,
  Layers,
  ClipboardList,
  Check,
  X,
  CheckCircle2,
  Clock,
  Coins,
  Shield,
  Activity,
  Ticket,
  Radar,
  Globe,
  Smile,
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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const MODULOS_DEFINICAO = [
  {
    chave: "monitoramentoWebRedesSociais",
    nome: "Monitoramento Web - Redes Sociais",
    descricao: "Varredura contínua e inteligência em plataformas sociais.",
    icone: Radar,
  },
  {
    chave: "monitoramentoWebSentimento",
    nome: "Monitoramento Web - Sentimento",
    descricao: "Classificação analítica de menções e polaridade.",
    icone: Smile,
  },
  {
    chave: "webMonitoramento",
    nome: "Web Monitoramento",
    descricao: "Rastreio e alertas de fontes web abertas e indexadas.",
    icone: Globe,
  },
  {
    chave: "protection",
    nome: "Protection",
    descricao: "Módulo tático e defesa contra exposições corporativas.",
    icone: Shield,
  },
  {
    chave: "tickets",
    nome: "Tickets",
    descricao: "Sistema integrado de chamados, suporte e despachos.",
    icone: Ticket,
  },
];

const CORES_PRESET = [
  { hex: "#3b82f6", nome: "Azul Corporativo" },
  { hex: "#10b981", nome: "Esmeralda" },
  { hex: "#f59e0b", nome: "Âmbar" },
  { hex: "#ef4444", nome: "Vermelho" },
  { hex: "#8b5cf6", nome: "Roxo" },
  { hex: "#ec4899", nome: "Rosa" },
  { hex: "#71717a", nome: "Grafite" },
];

export default function GerenciaClientesPage() {
  const { apiFetch } = useApiAuth();
  const [clientes, setClientes] = useState([]);
  const [auxiliares, setAuxiliares] = useState({
    uens: [],
    diretorias: [],
    solicitacoes: [],
  });
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const podeGerenciarClientes = Boolean(minhasPermissoes?.gerenciar_clientes);

  // Estado da Sheet (metade da tela lg:w-1/2)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedCliente, setSelectedCliente] = useState(null);

  // Formulário
  const [nome, setNome] = useState("");
  const [corSistema, setCorSistema] = useState("#3b82f6");
  const [uenResponsavelId, setUenResponsavelId] = useState("");
  const [times, setTimes] = useState([]);
  const [novoTimeInput, setNovoTimeInput] = useState("");
  const [modulosContratados, setModulosContratados] = useState({
    monitoramentoWebRedesSociais: { ativo: false },
    monitoramentoWebSentimento: { ativo: false },
    webMonitoramento: { ativo: false },
    protection: { ativo: false },
    tickets: { ativo: false },
  });
  const [tiposPermitidos, setTiposPermitidos] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const carregarDados = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingList(true);
    try {
      const response = await apiFetch("/api/gerencia/clientes", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar clientes", {
          description: data.error || "Não foi possível carregar os registros.",
        });
        return;
      }

      setClientes(data.clientes || []);
      setAuxiliares(
        data.auxiliares || { uens: [], diretorias: [], solicitacoes: [] }
      );
      setMinhasPermissoes(data.minhasPermissoes || {});
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível consultar os clientes cadastrados.",
      });
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [apiFetch]);

  const handleRefresh = useCallback(() => {
    setLoadingList(true);
    carregarDados();
  }, [carregarDados]);

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const response = await apiFetch("/api/gerencia/clientes", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar clientes", {
            description: data.error || "Não foi possível carregar os registros.",
          });
          setLoadingList(false);
          return;
        }

        setClientes(data.clientes || []);
        setAuxiliares(
          data.auxiliares || { uens: [], diretorias: [], solicitacoes: [] }
        );
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar os clientes cadastrados.",
          });
        }
      } finally {
        if (isMounted) setLoadingList(false);
      }
    }

    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  // Abertura para Criação
  const handleOpenCreateSheet = () => {
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para cadastrar clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setSheetMode("create");
    setSelectedCliente(null);
    setNome("");
    setCorSistema("#3b82f6");
    setUenResponsavelId(auxiliares.uens[0]?.id || "");
    setTimes([]);
    setNovoTimeInput("");
    setModulosContratados({
      monitoramentoWebRedesSociais: { ativo: false },
      monitoramentoWebSentimento: { ativo: false },
      webMonitoramento: { ativo: false },
      protection: { ativo: false },
      tickets: { ativo: false },
    });
    setTiposPermitidos({});
    setSheetOpen(true);
  };

  // Abertura para Edição
  const handleOpenEditSheet = (cliente) => {
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para editar clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setSheetMode("edit");
    setSelectedCliente(cliente);
    setNome(cliente.nome || "");
    setCorSistema(cliente.corSistema || "#3b82f6");
    setUenResponsavelId(cliente.uenResponsavelId || auxiliares.uens[0]?.id || "");
    setTimes(Array.isArray(cliente.times) ? [...cliente.times] : []);
    setNovoTimeInput("");
    setModulosContratados(
      cliente.modulosContratados || {
        monitoramentoWebRedesSociais: { ativo: false },
        monitoramentoWebSentimento: { ativo: false },
        webMonitoramento: { ativo: false },
        protection: { ativo: false },
        tickets: { ativo: false },
      }
    );
    setTiposPermitidos(cliente.tiposPermitidos || {});
    setSheetOpen(true);
  };

  // Adicionar Time
  const handleAddTime = () => {
    if (!podeGerenciarClientes) return;
    const trimmed = novoTimeInput.trim();
    if (!trimmed) return;
    if (times.includes(trimmed)) {
      toast.info("Time já adicionado");
      return;
    }
    setTimes((prev) => [...prev, trimmed]);
    setNovoTimeInput("");
  };

  // Remover Time
  const handleRemoveTime = (timeToRemove) => {
    if (!podeGerenciarClientes) return;
    setTimes((prev) => prev.filter((t) => t !== timeToRemove));
    // Limpa o time removido das configurações de solicitações permitidas
    setTiposPermitidos((prev) => {
      const updated = { ...prev };
      for (const [key, val] of Object.entries(updated)) {
        if (Array.isArray(val?.times) && val.times.includes(timeToRemove)) {
          updated[key] = {
            ...val,
            times: val.times.filter((t) => t !== timeToRemove),
          };
        }
      }
      return updated;
    });
  };

  // Alternar Módulo Contratado
  const handleToggleModulo = (chave) => {
    if (!podeGerenciarClientes) return;
    setModulosContratados((prev) => ({
      ...prev,
      [chave]: { ativo: !prev[chave]?.ativo },
    }));
  };

  // Alternar Permissão de Solicitação
  const handleToggleSolicitacaoPermitida = (solic) => {
    if (!podeGerenciarClientes) return;
    setTiposPermitidos((prev) => {
      const exists = Boolean(prev[solic.id]);
      if (exists) {
        const copy = { ...prev };
        delete copy[solic.id];
        return copy;
      }

      // Adiciona com valores herdados da solicitação ou da UEN do cliente
      return {
        ...prev,
        [solic.id]: {
          sla: solic.slaPadrao ?? 24,
          valor: solic.valorPadrao ?? 0,
          uenId: uenResponsavelId || auxiliares.uens[0]?.id || "",
          times: [],
        },
      };
    });
  };

  // Atualizar campo em solicitação permitida
  const handleUpdateTipoPermitido = (solicId, field, value) => {
    if (!podeGerenciarClientes) return;
    setTiposPermitidos((prev) => ({
      ...prev,
      [solicId]: {
        ...prev[solicId],
        [field]: value,
      },
    }));
  };

  // Alternar Time vinculado a uma solicitação permitida
  const handleToggleTimeInTipoPermitido = (solicId, timeNome) => {
    if (!podeGerenciarClientes) return;
    setTiposPermitidos((prev) => {
      const current = prev[solicId] || {};
      const currentTimes = Array.isArray(current.times) ? current.times : [];
      const hasTime = currentTimes.includes(timeNome);

      const nextTimes = hasTime
        ? currentTimes.filter((t) => t !== timeNome)
        : [...currentTimes, timeNome];

      return {
        ...prev,
        [solicId]: {
          ...current,
          times: nextTimes,
        },
      };
    });
  };

  // Submissão do formulário
  const handleSubmitSheet = async (e) => {
    e.preventDefault();
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para salvar alterações de clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setSubmitting(true);

    const listaTimesFinal = [...times];
    const pendingTime = novoTimeInput.trim();
    if (pendingTime && !listaTimesFinal.includes(pendingTime)) {
      listaTimesFinal.push(pendingTime);
    }

    const payload = {
      nome,
      corSistema,
      uenResponsavelId,
      times: listaTimesFinal,
      modulosContratados,
      tiposPermitidos,
    };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/gerencia/clientes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(data.title || "Erro ao cadastrar", {
            description: data.error || "Verifique os campos informados.",
          });
          setSubmitting(false);
          return;
        }

        toast.success("Cliente cadastrado com sucesso", {
          description: `${data.cliente.nome} registrado no sistema.`,
        });

        setClientes((prev) =>
          [...prev, data.cliente].sort((a, b) =>
            a.nome.localeCompare(b.nome, "pt-BR")
          )
        );
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedCliente) {
        const response = await apiFetch("/api/gerencia/clientes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedCliente.id,
            ...payload,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(data.title || "Erro ao atualizar", {
            description: data.error || "Não foi possível salvar as alterações.",
          });
          setSubmitting(false);
          return;
        }

        toast.success("Cliente atualizado", {
          description: `Configurações de ${nome} salvas com sucesso.`,
        });

        carregarDados();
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

  // Excluir Cliente
  const handleDelete = async (cliente) => {
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para excluir clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setDeletingId(cliente.id);
    try {
      const response = await apiFetch("/api/gerencia/clientes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cliente.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao remover", {
          description: data.error || "Tente novamente em instantes.",
        });
        setDeletingId(null);
        return;
      }

      setClientes((prev) => prev.filter((c) => c.id !== cliente.id));
      toast.info("Cliente removido", {
        description: `${cliente.nome} foi excluído do sistema.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível concluir a remoção.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const uenSelecionadaInfo = auxiliares.uens.find(
    (u) => u.id === uenResponsavelId
  );

  const opcoesUens = React.useMemo(() => {
    return auxiliares.uens.map((u) => {
      const dir = auxiliares.diretorias.find((d) => d.id === u.diretoriaID);
      return {
        value: u.id,
        label: u.nome,
        description: dir ? `Diretoria: ${dir.nome}` : undefined,
      };
    });
  }, [auxiliares.uens, auxiliares.diretorias]);

  const clientesFiltrados = clientes.filter((c) => {
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return true;
    return (
      c.nome?.toLowerCase().includes(termo) ||
      c.uenResponsavelNome?.toLowerCase().includes(termo) ||
      c.diretoriaResponsavelNome?.toLowerCase().includes(termo) ||
      c.times?.some((t) => t.toLowerCase().includes(termo))
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Clientes</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Building className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Gestão de Clientes
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Configure clientes corporativos, identidade cromática, UEN/Diretoria responsável, times, módulos e solicitações autorizadas.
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
            disabled={!podeGerenciarClientes}
            onClick={handleOpenCreateSheet}
            title={
              !podeGerenciarClientes
                ? "Sem permissão para cadastrar clientes (gerenciar_clientes = true)"
                : "Cadastrar novo cliente"
            }
            className={cn(
              !podeGerenciarClientes &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Cadastrar Cliente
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
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por nome, UEN, diretoria ou time..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Total: <strong>{clientesFiltrados.length}</strong> cliente(s)
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">Carregando lista de clientes...</span>
              </div>
            ) : clientesFiltrados.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <Building className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum cliente cadastrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Cadastrar Cliente&rdquo; para criar o primeiro registro.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-1/4">Cliente</TableHead>
                      <TableHead className="w-1/5">UEN / Diretoria</TableHead>
                      <TableHead>Times</TableHead>
                      <TableHead>Módulos Ativos</TableHead>
                      <TableHead className="w-28 text-center">Permissões</TableHead>
                      <TableHead className="text-right w-36">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {clientesFiltrados.map((c) => {
                      const isDeleting = deletingId === c.id;
                      const modulosAtivos = MODULOS_DEFINICAO.filter(
                        (m) => c.modulosContratados?.[m.chave]?.ativo
                      );
                      const qtdPermitidas = Object.keys(
                        c.tiposPermitidos || {}
                      ).length;

                      return (
                        <TableRow key={c.id}>
                          {/* Nome e Cor */}
                          <TableCell className="font-semibold text-zinc-900 dark:text-zinc-100 align-top">
                            <div className="flex items-center gap-3">
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white dark:ring-zinc-900 shadow-xs"
                                style={{ backgroundColor: c.corSistema || "#3b82f6" }}
                                title={`Cor do Sistema: ${c.corSistema}`}
                              />
                              <span className="truncate">{c.nome}</span>
                            </div>
                          </TableCell>

                          {/* UEN / Diretoria */}
                          <TableCell className="text-xs align-top">
                            <div className="space-y-0.5">
                              <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                                {c.uenResponsavelNome || "UEN não informada"}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {c.diretoriaResponsavelNome || "Diretoria não informada"}
                              </p>
                            </div>
                          </TableCell>

                          {/* Times */}
                          <TableCell className="text-xs align-top">
                            {c.times?.length === 0 ? (
                              <span className="italic text-zinc-400 text-[11px]">
                                Nenhum time
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {c.times?.map((t, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                                  >
                                    {t}
                                  </span>
                                ))}
                              </div>
                            )}
                          </TableCell>

                          {/* Módulos Contratados */}
                          <TableCell className="text-xs align-top">
                            {modulosAtivos.length === 0 ? (
                              <span className="italic text-zinc-400 text-[11px]">
                                Nenhum módulo
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {modulosAtivos.map((mod) => (
                                  <span
                                    key={mod.chave}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
                                  >
                                    <Check className="h-3 w-3" />
                                    {mod.nome.split(" - ")[1] || mod.nome}
                                  </span>
                                ))}
                              </div>
                            )}
                          </TableCell>

                          {/* Permissões */}
                          <TableCell className="text-center align-top">
                            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300">
                              <ClipboardList className="h-3 w-3 text-zinc-500" />
                              {qtdPermitidas}
                            </span>
                          </TableCell>

                          {/* Ações */}
                          <TableCell className="text-right align-top">
                            <div className="inline-flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!podeGerenciarClientes}
                                onClick={() => handleOpenEditSheet(c)}
                                title={
                                  !podeGerenciarClientes
                                    ? "Sem permissão para editar clientes (gerenciar_clientes = true)"
                                    : "Editar cliente"
                                }
                                className={cn(
                                  "h-8 px-3 text-xs",
                                  !podeGerenciarClientes &&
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
                                disabled={isDeleting || !podeGerenciarClientes}
                                onClick={() => handleDelete(c)}
                                title={
                                  !podeGerenciarClientes
                                    ? "Sem permissão para excluir clientes (gerenciar_clientes = true)"
                                    : "Excluir cliente"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarClientes &&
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
                <Building className="h-3.5 w-3.5" />
                {sheetMode === "create" ? "Novo Cliente" : "Edição de Cliente"}
              </div>
              <SheetTitle>
                {sheetMode === "create"
                  ? "Cadastrar Novo Cliente"
                  : `Editar: ${selectedCliente?.nome}`}
              </SheetTitle>
              <SheetDescription>
                Configure os dados corporativos, módulos contratados e parametrize as solicitações autorizadas para este cliente.
              </SheetDescription>
            </SheetHeader>

            <form
              id="cliente-sheet-form"
              onSubmit={handleSubmitSheet}
              className="space-y-6 pt-2"
            >
              {/* DADOS BÁSICOS */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="cliente-nome">Nome do Cliente</Label>
                  <Input
                    id="cliente-nome"
                    type="text"
                    placeholder="Ex.: Grupo Safra, Petrobras, Vale S/A..."
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                  />
                </div>

                {/* Cor do Sistema */}
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Palette className="h-4 w-4 text-zinc-500" />
                    Cor do Sistema (Identidade Visual)
                  </Label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {CORES_PRESET.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setCorSistema(c.hex)}
                        title={c.nome}
                        className={cn(
                          "h-8 w-8 rounded-full border-2 transition-all cursor-pointer flex items-center justify-center",
                          corSistema === c.hex
                            ? "border-zinc-950 scale-110 dark:border-white shadow-xs"
                            : "border-transparent opacity-80 hover:opacity-100"
                        )}
                        style={{ backgroundColor: c.hex }}
                      >
                        {corSistema === c.hex && (
                          <Check className="h-4 w-4 text-white drop-shadow-xs" />
                        )}
                      </button>
                    ))}
                    <div className="flex items-center gap-2 ml-2">
                      <input
                        type="color"
                        value={corSistema}
                        onChange={(e) => setCorSistema(e.target.value)}
                        className="h-8 w-8 cursor-pointer rounded-lg border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-800"
                        title="Escolha uma cor personalizada"
                      />
                      <span className="font-mono text-xs uppercase text-zinc-500 dark:text-zinc-400">
                        {corSistema}
                      </span>
                    </div>
                  </div>
                </div>

                {/* UEN Responsável e Diretoria Responsável (automática) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="cliente-uen">UEN Responsável</Label>
                    <SearchableSelect
                      id="cliente-uen"
                      value={uenResponsavelId}
                      onValueChange={(val) => setUenResponsavelId(val || "")}
                      options={opcoesUens}
                      placeholder="Selecione a UEN responsável..."
                      searchPlaceholder="Buscar UEN..."
                      emptyMessage="Nenhuma UEN encontrada."
                      icon={Network}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Diretoria Responsável</Label>
                    <div className="flex h-10 w-full items-center rounded-md border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                      {uenSelecionadaInfo?.diretoriaNome || (
                        <span className="italic text-zinc-400">
                          Vinculada conforme a UEN
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* TIMES DO CLIENTE */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Times do Cliente
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {times.length}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Cadastre os times/equipes deste cliente. Eles poderão ser selecionados nas solicitações permitidas abaixo.
                  </p>
                </div>

                <div className="flex gap-2">
                  <Input
                    type="text"
                    placeholder="Nome do time (ex.: Time Segurança, Operação Sul, DIPS...)"
                    value={novoTimeInput}
                    onChange={(e) => setNovoTimeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTime();
                      }
                    }}
                    className="h-9 text-xs"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!podeGerenciarClientes}
                    onClick={handleAddTime}
                    title={
                      !podeGerenciarClientes
                        ? "Sem permissão (gerenciar_clientes = true)"
                        : undefined
                    }
                    className={cn(
                      !podeGerenciarClientes &&
                        "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar
                  </Button>
                </div>

                {times.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {times.map((t, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        <Users className="h-3 w-3 text-zinc-400" />
                        <span>{t}</span>
                        <button
                          type="button"
                          disabled={!podeGerenciarClientes}
                          onClick={() => handleRemoveTime(t)}
                          className={cn(
                            "ml-1 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-500 dark:hover:bg-zinc-800",
                            !podeGerenciarClientes
                              ? "opacity-50 cursor-not-allowed pointer-events-auto"
                              : "cursor-pointer"
                          )}
                          title={
                            !podeGerenciarClientes
                              ? "Sem permissão (gerenciar_clientes = true)"
                              : "Remover"
                          }
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] italic text-zinc-400 pt-1">
                    Nenhum time cadastrado ainda.
                  </p>
                )}
              </div>

              {/* MÓDULOS CONTRATADOS */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Módulos Contratados
                    </Label>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Selecione quais serviços e módulos estão ativos para este cliente.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {MODULOS_DEFINICAO.map((mod) => {
                    const ativo = Boolean(modulosContratados[mod.chave]?.ativo);
                    const Icon = mod.icone;

                    return (
                      <button
                        key={mod.chave}
                        type="button"
                        disabled={!podeGerenciarClientes}
                        onClick={() => handleToggleModulo(mod.chave)}
                        title={
                          !podeGerenciarClientes
                            ? "Sem permissão (gerenciar_clientes = true)"
                            : undefined
                        }
                        className={cn(
                          "flex items-start gap-3 rounded-xl border p-3 text-left transition-all",
                          !podeGerenciarClientes
                            ? "opacity-60 cursor-not-allowed pointer-events-auto"
                            : "cursor-pointer",
                          ativo
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100 shadow-2xs"
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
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
                            {mod.nome}
                          </p>
                          <p className="text-[11px] opacity-80 line-clamp-1 mt-0.5">
                            {mod.descricao}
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
                    );
                  })}
                </div>
              </div>

              {/* TIPOS PERMITIDOS (SOLICITAÇÕES) */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Tipos de Solicitações Permitidas
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {Object.keys(tiposPermitidos).length}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Defina quais modelos de solicitação este cliente pode abrir, parametrizando SLA, valor, UEN e times autorizados.
                  </p>
                </div>

                {auxiliares.solicitacoes.length === 0 ? (
                  <p className="text-xs italic text-zinc-400 py-2">
                    Nenhuma solicitação cadastrada no sistema. Cadastre modelos em Gerência &gt; Solicitações antes de parametrizar clientes.
                  </p>
                ) : (
                  <div className="space-y-3 pt-1">
                    {auxiliares.solicitacoes.map((solic) => {
                      const permitida = Boolean(tiposPermitidos[solic.id]);
                      const config = tiposPermitidos[solic.id] || {};

                      return (
                        <div
                          key={solic.id}
                          className={cn(
                            "rounded-xl border transition-all",
                            permitida
                              ? "border-zinc-300 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-950 shadow-xs"
                              : "border-zinc-200 bg-zinc-50/50 p-3 dark:border-zinc-800/80 dark:bg-zinc-900/30"
                          )}
                        >
                          {/* Topo do Card de Solicitação: Checkbox / Toggle */}
                          <div className="flex items-center justify-between">
                            <label className="flex items-center gap-2.5 font-semibold text-xs text-zinc-900 dark:text-zinc-100 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                disabled={!podeGerenciarClientes}
                                checked={permitida}
                                onChange={() =>
                                  handleToggleSolicitacaoPermitida(solic)
                                }
                                className={cn(
                                  "h-4 w-4 rounded accent-zinc-900 dark:accent-zinc-100",
                                  !podeGerenciarClientes
                                    ? "cursor-not-allowed opacity-60"
                                    : "cursor-pointer"
                                )}
                              />
                              <span>{solic.nome}</span>
                            </label>

                            <span
                              className={cn(
                                "text-[11px] font-medium px-2 py-0.5 rounded-full border",
                                permitida
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : "border-zinc-200 bg-zinc-100 text-zinc-400 dark:border-zinc-800 dark:bg-zinc-800"
                              )}
                            >
                              {permitida ? "Permitida" : "Desabilitada"}
                            </span>
                          </div>

                          {/* Se permitida, exibe os campos de SLA, Valor, UEN e Times */}
                          {permitida && (
                            <div className="mt-3.5 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-3 text-xs">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {/* SLA Customizado */}
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-zinc-500">
                                    SLA (horas)
                                  </Label>
                                  <div className="relative">
                                    <Clock className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                                    <Input
                                      type="number"
                                      min={0}
                                      value={config.sla ?? 24}
                                      onChange={(e) =>
                                        handleUpdateTipoPermitido(
                                          solic.id,
                                          "sla",
                                          parseInt(e.target.value, 10) || 0
                                        )
                                      }
                                      className="h-8 pl-8 text-xs"
                                    />
                                  </div>
                                </div>

                                {/* Valor Customizado */}
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-zinc-500">
                                    Valor (R$)
                                  </Label>
                                  <div className="relative">
                                    <Coins className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                                    <Input
                                      type="number"
                                      min={0}
                                      value={config.valor ?? 0}
                                      onChange={(e) =>
                                        handleUpdateTipoPermitido(
                                          solic.id,
                                          "valor",
                                          parseInt(e.target.value, 10) || 0
                                        )
                                      }
                                      className="h-8 pl-8 text-xs"
                                    />
                                  </div>
                                </div>

                                {/* UEN Selecionável */}
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-zinc-500">
                                    UEN Responsável
                                  </Label>
                                  <SearchableSelect
                                    value={config.uenId || ""}
                                    onValueChange={(val) =>
                                      handleUpdateTipoPermitido(
                                        solic.id,
                                        "uenId",
                                        val || ""
                                      )
                                    }
                                    options={opcoesUens}
                                    placeholder="Selecione a UEN..."
                                    searchPlaceholder="Buscar UEN..."
                                    emptyMessage="Nenhuma UEN encontrada."
                                    className="h-8 text-xs px-2.5"
                                  />
                                </div>
                              </div>

                              {/* Times do Cliente Selecionáveis para esta Solicitação */}
                              <div className="space-y-1.5 pt-1">
                                <Label className="text-[11px] text-zinc-500">
                                  Times Autorizados a Abrir esta Solicitação
                                </Label>
                                {times.length === 0 ? (
                                  <p className="text-[11px] italic text-zinc-400">
                                    Adicione times no bloco &ldquo;Times do Cliente&rdquo; acima para selecioná-los aqui.
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {times.map((timeNome) => {
                                      const isSelected =
                                        Array.isArray(config.times) &&
                                        config.times.includes(timeNome);

                                      return (
                                        <button
                                          key={timeNome}
                                          type="button"
                                          disabled={!podeGerenciarClientes}
                                          onClick={() =>
                                            handleToggleTimeInTipoPermitido(
                                              solic.id,
                                              timeNome
                                            )
                                          }
                                          title={
                                            !podeGerenciarClientes
                                              ? "Sem permissão (gerenciar_clientes = true)"
                                              : undefined
                                          }
                                          className={cn(
                                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all",
                                            !podeGerenciarClientes
                                              ? "opacity-60 cursor-not-allowed pointer-events-auto"
                                              : "cursor-pointer",
                                            isSelected
                                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                                              : "border-zinc-200 bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                                          )}
                                        >
                                          <Users className="h-3 w-3" />
                                          <span>{timeNome}</span>
                                          {isSelected && (
                                            <Check className="h-3 w-3 ml-0.5" />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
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
              form="cliente-sheet-form"
              disabled={submitting || !podeGerenciarClientes}
              title={
                !podeGerenciarClientes
                  ? "Sem permissão para salvar alterações de clientes (gerenciar_clientes = true)"
                  : undefined
              }
              className={cn(
                !podeGerenciarClientes &&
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
                  <Plus className="h-4 w-4" />
                  Cadastrar Cliente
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

