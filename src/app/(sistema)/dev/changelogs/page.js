"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ScrollText,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  Eye,
  Check,
  X,
  AlertTriangle,
  Wrench,
  Sparkles,
  Layers,
  Users,
  Calendar,
  User,
  PlusCircle,
  FileEdit,
  Ban,
  Tag,
  Clock,
  ArrowRight,
  ShieldAlert,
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

const TIPOS_CHANGELOG = [
  {
    value: "base",
    label: "Alteração Base",
    descricao: "Atualizações rotineiras, novas funcionalidades e melhorias de estabilidade.",
    icone: Sparkles,
    badgeClass:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400",
  },
  {
    value: "migracao",
    label: "Migração do Sistema",
    descricao: "Avisa que o sistema passará por migração e poderá apresentar instabilidade ou indisponibilidade temporária.",
    icone: AlertTriangle,
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400",
  },
  {
    value: "reset_config",
    label: "Reset de Configurações",
    descricao: "Alerta e orienta o usuário sobre a necessidade de redefinir configurações específicas.",
    icone: Wrench,
    badgeClass:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-400",
  },
];

const TIPOS_ALTERACAO = [
  {
    value: "add",
    label: "Adição",
    icone: PlusCircle,
    colorClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  {
    value: "alt",
    label: "Alteração",
    icone: FileEdit,
    colorClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400",
  },
  {
    value: "cancel",
    label: "Cancelamento",
    icone: Ban,
    colorClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400",
  },
];

const SUGESTOES_PAGINAS = [
  "Gerência > Usuários",
  "Gerência > Equipes",
  "Gerência > Solicitações",
  "Gerência > Clientes",
  "Gerência > Changelogs",
  "Autenticação & Sessão",
  "Painel Geral / Dashboard",
  "Configurações Gerais",
];

function parseSemver(versaoStr) {
  const parts = String(versaoStr || "1.0.0")
    .replace(/[^0-9.]/g, "")
    .split(".")
    .map((p) => parseInt(p, 10) || 0);

  const major = parts[0] ?? 1;
  const minor = parts[1] ?? 0;
  const patch = parts[2] ?? 0;

  return { major, minor, patch };
}

function calcularProximaVersao(ultimaVersaoStr, tipoIncremento) {
  const { major, minor, patch } = parseSemver(ultimaVersaoStr || "1.0.0");

  if (tipoIncremento === "completa") {
    // Altera a primeira casa decimal (Major)
    return `${major + 1}.0.0`;
  }

  if (tipoIncremento === "simples_menor") {
    // Altera a segunda casa decimal (Minor)
    return `${major}.${minor + 1}.0`;
  }

  // simples_correcao / patch: altera a terceira casa decimal
  return `${major}.${minor}.${patch + 1}`;
}

function formatarData(dataIso) {
  if (!dataIso) return "Data não registrada";
  try {
    const data = new Date(dataIso);
    return data.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dataIso;
  }
}

export default function GerenciaChangelogsPage() {
  const { apiFetch } = useApiAuth();
  const [changelogs, setChangelogs] = useState([]);
  const [gruposAcesso, setGruposAcesso] = useState([]);
  const [ultimaVersao, setUltimaVersao] = useState("1.0.0");
  const [usuarioAtual, setUsuarioAtual] = useState({ uid: "", nome: "" });
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("todos");
  const [deletingId, setDeletingId] = useState(null);

  // Sheet de Criação / Edição
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedChangelog, setSelectedChangelog] = useState(null);

  // Sheet de Visualização de Detalhes
  const [detailOpen, setDetailOpen] = useState(false);
  const [changelogDetalhe, setChangelogDetalhe] = useState(null);

  // Formulário do Criador de Changelog
  const [titulo, setTitulo] = useState("");
  const [tipoIncremento, setTipoIncremento] = useState("simples_correcao"); // "simples_correcao" | "simples_menor" | "completa" | "manual"
  const [versao, setVersao] = useState("1.0.1");
  const [tipo, setTipo] = useState("base"); // "base" | "migracao" | "reset_config"
  const [publicoAlvo, setPublicoAlvo] = useState(["todos"]); // array de group ids ou ["todos"]
  const [alteracoes, setAlteracoes] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Campos temporários para nova alteração dentro do sheet
  const [novaDescricao, setNovaDescricao] = useState("");
  const [novaPagina, setNovaPagina] = useState("");
  const [novoTipoAlteracao, setNovoTipoAlteracao] = useState("add");

  const podeGerenciarChangelogs = Boolean(
    minhasPermissoes?.gerenciar_changelogs
  );

  const carregarDados = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingList(true);
    try {
      const response = await apiFetch("/api/dev/changelogs", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar changelogs", {
          description: data.error || "Não foi possível consultar os registros.",
        });
        return;
      }

      setChangelogs(data.changelogs || []);
      setGruposAcesso(data.gruposAcesso || []);
      setUltimaVersao(data.ultimaVersao || "1.0.0");
      setUsuarioAtual(data.usuarioAtual || { uid: "", nome: "" });
      setMinhasPermissoes(data.minhasPermissoes || {});
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível carregar o histórico de versões.",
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
        const response = await apiFetch("/api/dev/changelogs", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar changelogs", {
            description:
              data.error || "Não foi possível consultar os registros.",
          });
          setLoadingList(false);
          return;
        }

        setChangelogs(data.changelogs || []);
        setGruposAcesso(data.gruposAcesso || []);
        setUltimaVersao(data.ultimaVersao || "1.0.0");
        setUsuarioAtual(data.usuarioAtual || { uid: "", nome: "" });
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível carregar o histórico de versões.",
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

  // Quando o tipo de incremento mudar na criação, recalcula a versão sugerida
  const handleSelectTipoIncremento = (novoTipo) => {
    setTipoIncremento(novoTipo);
    if (novoTipo !== "manual") {
      const calculada = calcularProximaVersao(ultimaVersao, novoTipo);
      setVersao(calculada);
    }
  };

  // Abrir Sheet para Criar
  const handleOpenCreateSheet = () => {
    if (!podeGerenciarChangelogs) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para cadastrar changelogs (gerenciar_changelogs = true).",
      });
      return;
    }

    const versaoSugerida = calcularProximaVersao(
      ultimaVersao,
      "simples_correcao"
    );

    setSheetMode("create");
    setSelectedChangelog(null);
    setTitulo("");
    setTipoIncremento("simples_correcao");
    setVersao(versaoSugerida);
    setTipo("base");
    setPublicoAlvo(["todos"]);
    setAlteracoes([]);
    setNovaDescricao("");
    setNovaPagina(SUGESTOES_PAGINAS[0]);
    setNovoTipoAlteracao("add");
    setSheetOpen(true);
  };

  // Abrir Sheet para Editar
  const handleOpenEditSheet = (ch) => {
    if (!podeGerenciarChangelogs) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para editar changelogs (gerenciar_changelogs = true).",
      });
      return;
    }

    setSheetMode("edit");
    setSelectedChangelog(ch);
    setTitulo(ch.titulo || "");
    setTipoIncremento(ch.tipoIncremento || "manual");
    setVersao(ch.versao || "1.0.0");
    setTipo(ch.tipo || "base");
    setPublicoAlvo(Array.isArray(ch.publicoAlvo) ? [...ch.publicoAlvo] : ["todos"]);
    setAlteracoes(Array.isArray(ch.alteracoes) ? [...ch.alteracoes] : []);
    setNovaDescricao("");
    setNovaPagina(SUGESTOES_PAGINAS[0]);
    setNovoTipoAlteracao("add");
    setSheetOpen(true);
  };

  // Abrir Sheet de Detalhes
  const handleOpenDetailSheet = (ch) => {
    setChangelogDetalhe(ch);
    setDetailOpen(true);
  };

  // Alternar Público-Alvo (Grupos de Acesso)
  const handleToggleGrupoPublico = (grupoId) => {
    if (!podeGerenciarChangelogs) return;

    if (grupoId === "todos") {
      setPublicoAlvo(["todos"]);
      return;
    }

    setPublicoAlvo((prev) => {
      const semTodos = prev.filter((id) => id !== "todos");
      const jaExiste = semTodos.includes(grupoId);

      let proximo;
      if (jaExiste) {
        proximo = semTodos.filter((id) => id !== grupoId);
      } else {
        proximo = [...semTodos, grupoId];
      }

      return proximo.length === 0 ? ["todos"] : proximo;
    });
  };

  // Adicionar Alteração à lista
  const handleAddAlteracao = () => {
    if (!podeGerenciarChangelogs) return;

    const descTrim = novaDescricao.trim();
    if (!descTrim) {
      toast.warning("Descrição obrigatória", {
        description: "Informe o que foi adicionado, alterado ou cancelado.",
      });
      return;
    }

    const item = {
      descricao: descTrim,
      pagina: novaPagina.trim() || "Geral",
      tipo: novoTipoAlteracao,
    };

    setAlteracoes((prev) => [...prev, item]);
    setNovaDescricao("");
  };

  // Remover Alteração
  const handleRemoveAlteracao = (index) => {
    if (!podeGerenciarChangelogs) return;
    setAlteracoes((prev) => prev.filter((_, i) => i !== index));
  };

  // Submissão do Formulário
  const handleSubmitSheet = async (e) => {
    e.preventDefault();
    if (!podeGerenciarChangelogs) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para salvar changelogs (gerenciar_changelogs = true).",
      });
      return;
    }

    if (!titulo.trim()) {
      toast.warning("Título obrigatório", {
        description: "Informe um título representativo para o changelog.",
      });
      return;
    }

    if (!versao.trim()) {
      toast.warning("Versão obrigatória", {
        description: "Defina o identificador de versão do sistema.",
      });
      return;
    }

    let alteracoesFinais = [...alteracoes];
    const pendenteDesc = novaDescricao.trim();
    if (pendenteDesc) {
      alteracoesFinais.push({
        descricao: pendenteDesc,
        pagina: novaPagina.trim() || "Geral",
        tipo: novoTipoAlteracao,
      });
    }

    if (alteracoesFinais.length === 0) {
      toast.warning("Adicione alterações", {
        description:
          "Inclua ao menos uma alteração descritiva nesta publicação.",
      });
      return;
    }

    setSubmitting(true);

    const payload = {
      titulo: titulo.trim(),
      versao: versao.trim(),
      tipoIncremento,
      tipo,
      publicoAlvo,
      alteracoes: alteracoesFinais,
    };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/dev/changelogs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(data.title || "Erro ao publicar", {
            description: data.error || "Não foi possível salvar o changelog.",
          });
          setSubmitting(false);
          return;
        }

        toast.success("Changelog publicado!", {
          description: `Versão ${data.changelog.versao} registrada com sucesso.`,
        });

        setChangelogs((prev) => [data.changelog, ...prev]);
        setUltimaVersao(data.changelog.versao);
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedChangelog) {
        const response = await apiFetch("/api/dev/changelogs", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedChangelog.id,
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

        toast.success("Changelog atualizado", {
          description: `Alterações da versão ${versao} salvas com sucesso.`,
        });

        carregarDados();
        setSheetOpen(false);
      }
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao comunicar com o servidor de changelogs.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Excluir Changelog
  const handleDelete = async (ch) => {
    if (!podeGerenciarChangelogs) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para excluir changelogs (gerenciar_changelogs = true).",
      });
      return;
    }

    setDeletingId(ch.id);
    try {
      const response = await apiFetch("/api/dev/changelogs", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ch.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao remover", {
          description: data.error || "Tente novamente em instantes.",
        });
        setDeletingId(null);
        return;
      }

      setChangelogs((prev) => prev.filter((item) => item.id !== ch.id));
      toast.info("Changelog excluído", {
        description: `O registro da versão ${ch.versao} foi removido.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível concluir a exclusão.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  // Filtros de busca
  const changelogsFiltrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();

    return changelogs.filter((ch) => {
      const matchTipo =
        filtroTipo === "todos" ? true : ch.tipo === filtroTipo;

      if (!matchTipo) return false;
      if (!termo) return true;

      const tituloMatch = ch.titulo?.toLowerCase().includes(termo);
      const versaoMatch = ch.versao?.toLowerCase().includes(termo);
      const autorMatch = ch.autorNome?.toLowerCase().includes(termo);
      const alteracaoMatch = ch.alteracoes?.some(
        (a) =>
          a.descricao?.toLowerCase().includes(termo) ||
          a.pagina?.toLowerCase().includes(termo)
      );

      return tituloMatch || versaoMatch || autorMatch || alteracaoMatch;
    });
  }, [changelogs, searchQuery, filtroTipo]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="changelogs-cabecalho"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Desenvolvedor</span>
            <span>&bull;</span>
            <span>Versionamento</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <ScrollText className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Changelogs do Sistema
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Gerencie o histórico de versões, releases, migrações e notas de atualização para os grupos de acesso da plataforma.
          </p>
        </div>

        <div data-tour="changelogs-acoes" className="flex items-center gap-2.5">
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
            disabled={!podeGerenciarChangelogs}
            onClick={handleOpenCreateSheet}
            title={
              !podeGerenciarChangelogs
                ? "Sem permissão para cadastrar changelogs (gerenciar_changelogs = true)"
                : "Criar novo changelog"
            }
            className={cn(
              !podeGerenciarChangelogs &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Novo Changelog
          </Button>
        </div>
      </motion.div>

      {/* Barra de Filtros e Busca */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader data-tour="changelogs-filtros" className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar por versão, título, autor ou alteração..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                {/* Filtro por Tipo */}
                <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setFiltroTipo("todos")}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0",
                      filtroTipo === "todos"
                        ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    )}
                  >
                    Todos ({changelogs.length})
                  </button>
                  {TIPOS_CHANGELOG.map((t) => {
                    const count = changelogs.filter(
                      (c) => c.tipo === t.value
                    ).length;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setFiltroTipo(t.value)}
                        className={cn(
                          "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0",
                          filtroTipo === t.value
                            ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                            : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        )}
                      >
                        {t.label} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Última versão: <strong className="font-mono text-zinc-800 dark:text-zinc-200">v{ultimaVersao}</strong>
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">Carregando histórico de versões...</span>
              </div>
            ) : changelogsFiltrados.length === 0 ? (
              <div
                data-tour="changelogs-vazio"
                className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800"
              >
                <ScrollText className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum changelog encontrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique no botão &ldquo;Novo Changelog&rdquo; para registrar a primeira versão do sistema.
                </p>
              </div>
            ) : (
              <div
                data-tour="changelogs-tabela"
                className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden"
              >
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-28">Versão</TableHead>
                      <TableHead className="w-1/3">Título & Tipo</TableHead>
                      <TableHead>Público-Alvo</TableHead>
                      <TableHead className="w-44">Autor & Data</TableHead>
                      <TableHead className="w-24 text-center">Visualizações</TableHead>
                      <TableHead className="w-24 text-center">Alterações</TableHead>
                      <TableHead className="text-right w-36">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {changelogsFiltrados.map((ch) => {
                      const isDeleting = deletingId === ch.id;
                      const infoTipo =
                        TIPOS_CHANGELOG.find((t) => t.value === ch.tipo) ||
                        TIPOS_CHANGELOG[0];
                      const IconTipo = infoTipo.icone;
                      const qtdAlteracoes = ch.alteracoes?.length || 0;

                      return (
                        <TableRow key={ch.id}>
                          {/* Versão */}
                          <TableCell className="align-top font-mono font-bold text-sm text-zinc-950 dark:text-zinc-50">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                                v{ch.versao}
                              </span>
                            </div>
                          </TableCell>

                          {/* Título & Tipo */}
                          <TableCell className="align-top space-y-1.5">
                            <p className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 leading-snug">
                              {ch.titulo}
                            </p>
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                                  infoTipo.badgeClass
                                )}
                              >
                                <IconTipo className="h-3 w-3" />
                                {infoTipo.label}
                              </span>
                            </div>
                          </TableCell>

                          {/* Público-Alvo */}
                          <TableCell className="align-top text-xs">
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {ch.publicoAlvoNomes?.map((nomeGrupo, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                                >
                                  <Users className="h-2.5 w-2.5 text-zinc-400" />
                                  {nomeGrupo}
                                </span>
                              ))}
                            </div>
                          </TableCell>

                          {/* Autor & Data */}
                          <TableCell className="align-top text-xs space-y-0.5">
                            <div className="flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200 font-medium">
                              <User className="h-3 w-3 text-zinc-400" />
                              <span className="truncate">{ch.autorNome}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <Calendar className="h-3 w-3 text-zinc-400" />
                              <span>{formatarData(ch.dataCriacao)}</span>
                            </div>
                          </TableCell>

                          {/* Visualizações */}
                          <TableCell className="align-top text-center">
                            <span
                              className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300"
                              title={`${ch.vistoPor?.length || 0} usuário(s) visualizaram este changelog`}
                            >
                              <Eye className="h-3 w-3 text-zinc-500" />
                              {ch.vistoPor?.length || 0}
                            </span>
                          </TableCell>

                          {/* Quantidade de Alterações */}
                          <TableCell className="align-top text-center">
                            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300">
                              <Layers className="h-3 w-3 text-zinc-500" />
                              {qtdAlteracoes}
                            </span>
                          </TableCell>

                          {/* Ações */}
                          <TableCell className="align-top text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {/* Botão Ver Detalhes */}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenDetailSheet(ch)}
                                title="Visualizar detalhes do changelog"
                                className="h-8 px-2.5 text-xs"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>

                              {/* Botão Editar */}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!podeGerenciarChangelogs}
                                onClick={() => handleOpenEditSheet(ch)}
                                title={
                                  !podeGerenciarChangelogs
                                    ? "Sem permissão para editar changelogs (gerenciar_changelogs = true)"
                                    : "Editar changelog"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarChangelogs &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>

                              {/* Botão Excluir */}
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isDeleting || !podeGerenciarChangelogs}
                                onClick={() => handleDelete(ch)}
                                title={
                                  !podeGerenciarChangelogs
                                    ? "Sem permissão para excluir changelogs (gerenciar_changelogs = true)"
                                    : "Excluir changelog"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarChangelogs &&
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

      {/* Sheet Lateral (lg:w-1/2) para Criar / Editar Changelog */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <ScrollText className="h-3.5 w-3.5" />
                {sheetMode === "create" ? "Criador de Changelog" : "Edição de Changelog"}
              </div>
              <SheetTitle>
                {sheetMode === "create"
                  ? "Registrar Nova Versão do Sistema"
                  : `Editar Versão: v${selectedChangelog?.versao}`}
              </SheetTitle>
              <SheetDescription>
                Informe os parâmetros de versionamento, público-alvo e detalhe cada alteração realizada.
              </SheetDescription>
            </SheetHeader>

            <form
              id="changelog-form"
              onSubmit={handleSubmitSheet}
              className="space-y-6 pt-2"
            >
              {/* BLOCO 1: AUTOR & DATA */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-zinc-500" />
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Autor do Registro:
                  </span>
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {sheetMode === "create"
                      ? usuarioAtual.nome || "Colaborador"
                      : selectedChangelog?.autorNome || "Colaborador"}
                  </strong>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <Clock className="h-3.5 w-3.5 text-zinc-400" />
                  <span>
                    {sheetMode === "create"
                      ? "Data registrada automaticamente no salvamento"
                      : formatarData(selectedChangelog?.dataCriacao)}
                  </span>
                </div>
              </div>

              {/* BLOCO 2: TÍTULO DA ALTERAÇÃO */}
              <div className="space-y-2">
                <Label htmlFor="ch-titulo">Título da Alteração / Release</Label>
                <Input
                  id="ch-titulo"
                  type="text"
                  placeholder="Ex.: Lançamento do Módulo de Changelogs e Ajustes de Segurança"
                  value={titulo}
                  required
                  onChange={(e) => setTitulo(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              {/* BLOCO 3: VERSIONAMENTO AUTOMÁTICO / INTELIGENTE */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-sm font-semibold flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-400" />
                      Versionamento do Sistema
                    </Label>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Última versão detectada:{" "}
                      <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                        v{ultimaVersao}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-mono font-bold text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 shadow-2xs">
                    <span>Nova Versão:</span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      v{versao}
                    </span>
                  </div>
                </div>

                {/* Opções de Incremento (Simples vs Completa) */}
                <div className="space-y-1.5 pt-1">
                  <Label className="text-xs text-zinc-500">
                    Tipo de Incremento de Versão
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {/* Simples (Correção / 3 casas) */}
                    <button
                      type="button"
                      onClick={() => handleSelectTipoIncremento("simples_correcao")}
                      className={cn(
                        "flex flex-col items-start rounded-lg border p-2.5 text-left transition-all cursor-pointer",
                        tipoIncremento === "simples_correcao"
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      )}
                    >
                      <span className="text-xs font-semibold">Simples (3ª casa)</span>
                      <span className="text-[10px] opacity-80 mt-0.5">
                        Correções pontuais (+0.0.1)
                      </span>
                    </button>

                    {/* Simples (Funcionalidade / 2 casas) */}
                    <button
                      type="button"
                      onClick={() => handleSelectTipoIncremento("simples_menor")}
                      className={cn(
                        "flex flex-col items-start rounded-lg border p-2.5 text-left transition-all cursor-pointer",
                        tipoIncremento === "simples_menor"
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      )}
                    >
                      <span className="text-xs font-semibold">Simples (2ª casa)</span>
                      <span className="text-[10px] opacity-80 mt-0.5">
                        Novas funções menores (+0.1.0)
                      </span>
                    </button>

                    {/* Completa (Major / 1ª casa) */}
                    <button
                      type="button"
                      onClick={() => handleSelectTipoIncremento("completa")}
                      className={cn(
                        "flex flex-col items-start rounded-lg border p-2.5 text-left transition-all cursor-pointer",
                        tipoIncremento === "completa"
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      )}
                    >
                      <span className="text-xs font-semibold">Completa (1ª casa)</span>
                      <span className="text-[10px] opacity-80 mt-0.5">
                        Grandes reformulações (+1.0.0)
                      </span>
                    </button>
                  </div>
                </div>

                {/* Input manual de versão */}
                <div className="pt-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="ch-versao" className="text-xs text-zinc-500">
                      Identificador Numérico / Texto da Versão
                    </Label>
                    <span className="text-[11px] text-zinc-400">
                      Editável manualmente
                    </span>
                  </div>
                  <Input
                    id="ch-versao"
                    type="text"
                    value={versao}
                    required
                    onChange={(e) => {
                      setVersao(e.target.value);
                      setTipoIncremento("manual");
                    }}
                    className="font-mono h-8 text-xs"
                    placeholder="Ex.: 1.0.1"
                  />
                </div>
              </div>

              {/* BLOCO 4: TIPO DO CHANGELOG */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">
                  Classificação / Tipo do Changelog
                </Label>
                <div className="grid grid-cols-1 gap-2">
                  {TIPOS_CHANGELOG.map((t) => {
                    const isSelected = tipo === t.value;
                    const Icone = t.icone;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setTipo(t.value)}
                        className={cn(
                          "flex items-start gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer",
                          isSelected
                            ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        )}
                      >
                        <div
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                            isSelected
                              ? "border-white/30 bg-white/10 dark:border-zinc-900/30 dark:bg-zinc-900/10"
                              : "border-zinc-200 bg-zinc-100 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                          )}
                        >
                          <Icone className="h-4 w-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-xs">{t.label}</p>
                          <p className="text-[11px] opacity-80 mt-0.5 leading-tight">
                            {t.descricao}
                          </p>
                        </div>
                        <div
                          className={cn(
                            "h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-1",
                            isSelected
                              ? "border-white bg-white text-zinc-950 dark:border-zinc-950 dark:bg-zinc-950 dark:text-white"
                              : "border-zinc-300 dark:border-zinc-700"
                          )}
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* BLOCO 5: PÚBLICO-ALVO (GRUPOS DE ACESSO) */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">Público-Alvo</Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {publicoAlvo.includes("todos")
                        ? "Todos"
                        : `${publicoAlvo.length} grupo(s)`}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Defina quais grupos de acesso receberão e visualizarão este changelog.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {/* Opção Todos os Grupos */}
                  <button
                    type="button"
                    onClick={() => handleToggleGrupoPublico("todos")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer",
                      publicoAlvo.includes("todos")
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    )}
                  >
                    <span>Todos os Grupos de Acesso</span>
                    {publicoAlvo.includes("todos") && (
                      <Check className="h-3.5 w-3.5 ml-1" />
                    )}
                  </button>

                  {/* Lista de Grupos Individuais */}
                  {gruposAcesso.map((grupo) => {
                    const isSelected =
                      !publicoAlvo.includes("todos") &&
                      publicoAlvo.includes(grupo.id);

                    return (
                      <button
                        key={grupo.id}
                        type="button"
                        onClick={() => handleToggleGrupoPublico(grupo.id)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer",
                          isSelected
                            ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        )}
                      >
                        <span className="truncate max-w-44">{grupo.nome}</span>
                        {isSelected && <Check className="h-3 w-3 ml-0.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* BLOCO 6: ALTERAÇÕES DETALHADAS */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Alterações da Versão
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {alteracoes.length}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Estruture as adições, alterações ou cancelamentos de cada página/módulo.
                  </p>
                </div>

                {/* Subformulário para incluir uma alteração */}
                <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
                  {/* Seletor do Tipo de Alteração */}
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-500">
                      Tipo de Alteração
                    </Label>
                    <div className="grid grid-cols-3 gap-2">
                      {TIPOS_ALTERACAO.map((tipoItem) => {
                        const Icone = tipoItem.icone;
                        const isSelected =
                          novoTipoAlteracao === tipoItem.value;
                        return (
                          <button
                            key={tipoItem.value}
                            type="button"
                            onClick={() => setNovoTipoAlteracao(tipoItem.value)}
                            className={cn(
                              "flex items-center justify-center gap-1.5 rounded-lg border py-1.5 px-2 text-xs font-medium transition-all cursor-pointer",
                              isSelected
                                ? tipoItem.colorClass + " font-bold shadow-2xs"
                                : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                            )}
                          >
                            <Icone className="h-3.5 w-3.5" />
                            <span>{tipoItem.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Campo da Página Afetada */}
                  <div className="space-y-1">
                    <Label htmlFor="nova-pagina" className="text-xs text-zinc-500">
                      Página / Módulo Afetado
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="nova-pagina"
                        type="text"
                        placeholder="Ex.: Gerência > Usuários, Painel Geral..."
                        value={novaPagina}
                        onChange={(e) => setNovaPagina(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    {/* Atalhos rápidos de página */}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {SUGESTOES_PAGINAS.slice(0, 5).map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => setNovaPagina(sug)}
                          className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Campo da Descrição da Alteração */}
                  <div className="space-y-1">
                    <Label htmlFor="nova-descricao" className="text-xs text-zinc-500">
                      Descrição da Alteração
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="nova-descricao"
                        type="text"
                        placeholder="Descreva o que foi implementado, alterado ou removido..."
                        value={novaDescricao}
                        onChange={(e) => setNovaDescricao(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddAlteracao();
                          }
                        }}
                        className="h-9 text-xs"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleAddAlteracao}
                        className="h-9 px-3 shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Adicionar
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Lista de Alterações Cadastradas */}
                {alteracoes.length === 0 ? (
                  <p className="text-xs italic text-zinc-400 py-2 text-center">
                    Nenhuma alteração inserida ainda. Adicione as novidades no bloco acima.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1 pt-1">
                    {alteracoes.map((item, index) => {
                      const infoTipo =
                        TIPOS_ALTERACAO.find((t) => t.value === item.tipo) ||
                        TIPOS_ALTERACAO[1];
                      const Icone = infoTipo.icone;

                      return (
                        <div
                          key={index}
                          className="flex items-start justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950 text-xs shadow-2xs"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold shrink-0 mt-0.5",
                                infoTipo.colorClass
                              )}
                            >
                              <Icone className="h-3 w-3" />
                              {infoTipo.label}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100 block">
                                {item.pagina || "Geral"}
                              </span>
                              <p className="text-zinc-600 dark:text-zinc-400 text-[11px] leading-relaxed break-words">
                                {item.descricao}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveAlteracao(index)}
                            className="text-zinc-400 hover:text-red-500 rounded p-1 transition-colors cursor-pointer shrink-0"
                            title="Remover alteração"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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
              form="changelog-form"
              disabled={submitting || !podeGerenciarChangelogs}
              title={
                !podeGerenciarChangelogs
                  ? "Sem permissão para salvar changelogs (gerenciar_changelogs = true)"
                  : undefined
              }
              className={cn(
                !podeGerenciarChangelogs &&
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
                  Publicar Changelog
                </>
              ) : (
                "Salvar Alterações"
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Sheet Lateral para Visualização de Detalhes do Changelog */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent onClose={() => setDetailOpen(false)}>
          {changelogDetalhe && (
            <div className="space-y-6">
              <SheetHeader>
                <div className="inline-flex items-center gap-2">
                  <span className="font-mono rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                    v{changelogDetalhe.versao}
                  </span>
                  {(() => {
                    const infoTipo =
                      TIPOS_CHANGELOG.find(
                        (t) => t.value === changelogDetalhe.tipo
                      ) || TIPOS_CHANGELOG[0];
                    const Icone = infoTipo.icone;
                    return (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                          infoTipo.badgeClass
                        )}
                      >
                        <Icone className="h-3 w-3" />
                        {infoTipo.label}
                      </span>
                    );
                  })()}
                </div>
                <SheetTitle className="text-xl pt-1">
                  {changelogDetalhe.titulo}
                </SheetTitle>
                <SheetDescription>
                  Publicado por <strong>{changelogDetalhe.autorNome}</strong> em{" "}
                  {formatarData(changelogDetalhe.dataCriacao)}
                </SheetDescription>
              </SheetHeader>

              {/* Banner de Aviso de Migração ou Reset */}
              {changelogDetalhe.tipo === "migracao" && (
                <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <strong className="font-semibold block">
                      Aviso de Migração do Sistema
                    </strong>
                    <p className="opacity-90 leading-relaxed">
                      Esta versão envolve migração de infraestrutura e serviços. Durante a janela de atualização, o sistema poderá ficar temporariamente instável ou indisponível.
                    </p>
                  </div>
                </div>
              )}

              {changelogDetalhe.tipo === "reset_config" && (
                <div className="flex items-start gap-3 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3.5 text-purple-900 dark:text-purple-200">
                  <Wrench className="h-5 w-5 shrink-0 text-purple-600 dark:text-purple-400 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <strong className="font-semibold block">
                      Ação Necessária: Reset de Configurações
                    </strong>
                    <p className="opacity-90 leading-relaxed">
                      Os usuários impactados por esta atualização precisam redefinir ou validar parâmetros específicos em suas contas/módulos para garantir o correto funcionamento.
                    </p>
                  </div>
                </div>
              )}

              {/* Público-Alvo */}
              <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 text-xs">
                <Label className="text-xs font-semibold text-zinc-500">
                  Público-Alvo
                </Label>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {changelogDetalhe.publicoAlvoNomes?.map((nome, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 shadow-2xs"
                    >
                      <Users className="h-3 w-3 text-zinc-400" />
                      {nome}
                    </span>
                  ))}
                </div>
              </div>

              {/* Usuários que já visualizaram */}
              <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 text-xs">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-zinc-500 flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5 text-zinc-500" />
                    <span>Visualizado por</span>
                  </Label>
                  <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                    {changelogDetalhe.vistoPor?.length || 0} usuário(s)
                  </span>
                </div>

                {changelogDetalhe.vistoPor?.length > 0 ? (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1 pt-1">
                    {changelogDetalhe.vistoPor.map((u, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          {u.nome || "Colaborador"}
                        </span>
                        <span className="text-zinc-400 text-[10px]">
                          {formatarData(u.data)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] italic text-zinc-400 pt-1">
                    Nenhum usuário visualizou este changelog ainda.
                  </p>
                )}
              </div>

              {/* Lista Detalhada de Alterações */}
              <div className="space-y-3">
                <Label className="text-sm font-semibold flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                  Lista de Alterações Realizadas
                </Label>

                <div className="space-y-2.5">
                  {changelogDetalhe.alteracoes?.map((item, idx) => {
                    const infoTipo =
                      TIPOS_ALTERACAO.find((t) => t.value === item.tipo) ||
                      TIPOS_ALTERACAO[1];
                    const Icone = infoTipo.icone;

                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60 shadow-2xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                              infoTipo.colorClass
                            )}
                          >
                            <Icone className="h-3 w-3" />
                            {infoTipo.label}
                          </span>

                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            {item.pagina || "Geral"}
                          </span>
                        </div>

                        <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                          {item.descricao}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <SheetFooter className="pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDetailOpen(false)}
                >
                  Fechar
                </Button>
                {podeGerenciarChangelogs && (
                  <Button
                    type="button"
                    onClick={() => {
                      setDetailOpen(false);
                      handleOpenEditSheet(changelogDetalhe);
                    }}
                  >
                    <Pencil className="h-4 w-4 mr-1.5" />
                    Editar Changelog
                  </Button>
                )}
              </SheetFooter>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

