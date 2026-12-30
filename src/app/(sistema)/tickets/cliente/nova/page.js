"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Ticket,
  RefreshCw,
  Loader2,
  Building,
  Users,
  ClipboardList,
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
  AlertCircle,
  Layers,
  RotateCcw,
  Paperclip,
  Upload,
  FileText,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { UfCidadeSelect } from "@/components/ui/uf-cidade-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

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
  data: {
    label: "Data",
    icon: Calendar,
    placeholder: "",
  },
  link: {
    label: "Link / URL",
    icon: LinkIcon,
    placeholder: "https://...",
  },
};

export default function NovaSolicitacaoClientePage() {
  const { apiFetch } = useApiAuth();

  const [loading, setLoading] = useState(true);
  const [usuario, setUsuario] = useState(null);
  const [cliente, setCliente] = useState(null);

  // Clientes disponíveis para operadores internos/admin (buscados apenas ao clicar no select)
  const [clientesDisponiveis, setClientesDisponiveis] = useState([]);
  const [loadingClientes, setLoadingClientes] = useState(false);
  const [selectedClienteId, setSelectedClienteId] = useState("");

  // Solicitações permitidas (buscadas apenas ao clicar no select de Tipo de Solicitação)
  const [solicitacoesPermitidas, setSolicitacoesPermitidas] = useState([]);
  const [solicitacoesPorTime, setSolicitacoesPorTime] = useState({});
  const [loadingSolicitacoes, setLoadingSolicitacoes] = useState(false);

  // Estado do formulário de abertura na página
  const [selectedTime, setSelectedTime] = useState("");
  const [selectedSolicitacaoId, setSelectedSolicitacaoId] = useState("");
  const [titulo, setTitulo] = useState("");
  const [respostas, setRespostas] = useState({});
  const [uf, setUf] = useState("");
  const [cidade, setCidade] = useState("");
  const [anexos, setAnexos] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ultimoTicketCriado, setUltimoTicketCriado] = useState(null);

  const aplicarDadosCarregados = useCallback((data) => {
    setUsuario(data.usuario || null);
    setCliente(data.cliente || null);
    if (data.cliente?.id) {
      setSelectedClienteId(data.cliente.id);
    }

    // Ao abrir a página, as solicitações começam vazias e só são buscadas quando o usuário clicar no select
    setSolicitacoesPermitidas([]);
    setSolicitacoesPorTime({});

    const userTime = data.usuario?.timeCliente;
    const clienteTimes = Array.isArray(data.cliente?.times)
      ? data.cliente.times
      : [];

    let timeInicial = "";
    if (userTime && clienteTimes.includes(userTime)) {
      timeInicial = userTime;
    } else if (clienteTimes.length === 1) {
      timeInicial = clienteTimes[0];
    }

    setSelectedTime(timeInicial);
    setSelectedSolicitacaoId("");
    setTitulo("");
    setRespostas({});
    setUf("");
    setCidade("");
    setAnexos([]);
  }, []);

  const carregarContexto = useCallback(
    async (targetClienteId = "") => {
      try {
        const url = targetClienteId
          ? `/api/tickets/cliente/nova?clienteId=${encodeURIComponent(targetClienteId)}`
          : "/api/tickets/cliente/nova";

        const response = await apiFetch(url, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          toast.error("Erro ao carregar configurações", {
            description:
              data.error ||
              "Não foi possível carregar o contexto do cliente.",
          });
          setLoading(false);
          return;
        }

        aplicarDadosCarregados(data);
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível consultar o contexto do cliente.",
        });
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, aplicarDadosCarregados]
  );

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch("/api/tickets/cliente/nova", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar configurações", {
            description:
              data.error ||
              "Não foi possível carregar o contexto do cliente.",
          });
          setLoading(false);
          return;
        }

        aplicarDadosCarregados(data);
        setLoading(false);
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description:
              "Não foi possível consultar o contexto do cliente.",
          });
          setLoading(false);
        }
      }
    }

    initialFetch();

    return () => {
      isMounted = false;
    };
  }, [apiFetch, aplicarDadosCarregados]);

  // Busca clientes em tempo real apenas quando um operador interno/admin clica no select de Cliente
  const handleFetchClientesOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen) return;
      setLoadingClientes(true);
      try {
        const response = await apiFetch(
          "/api/tickets/cliente/nova?scope=clientes",
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (response.ok) {
          setClientesDisponiveis(data.clientesDisponiveis || []);
        }
      } catch {
        toast.error("Erro ao carregar clientes", {
          description: "Não foi possível buscar a lista de clientes.",
        });
      } finally {
        setLoadingClientes(false);
      }
    },
    [apiFetch]
  );

  // Busca solicitações permitidas do cliente apenas quando o usuário clica no select "Selecione uma solicitação..."
  const handleFetchSolicitacoesOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || !cliente?.id) return;
      setLoadingSolicitacoes(true);
      try {
        const response = await apiFetch(
          `/api/tickets/cliente/nova?scope=solicitacoes&clienteId=${encodeURIComponent(cliente.id)}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (response.ok) {
          setSolicitacoesPermitidas(data.solicitacoesPermitidas || []);
          setSolicitacoesPorTime(data.solicitacoesPorTime || {});
        }
      } catch {
        toast.error("Erro ao carregar solicitações", {
          description:
            "Não foi possível buscar as solicitações permitidas para este cliente.",
        });
      } finally {
        setLoadingSolicitacoes(false);
      }
    },
    [apiFetch, cliente]
  );

  const handleTrocarClienteContexto = (novoClienteId) => {
    setSelectedClienteId(novoClienteId);
    setUltimoTicketCriado(null);
    setLoading(true);
    carregarContexto(novoClienteId);
  };

  const clienteTimes = useMemo(
    () => (Array.isArray(cliente?.times) ? cliente.times : []),
    [cliente]
  );

  const usuarioTimeFixo = usuario?.clienteId ? usuario?.timeCliente : null;

  // Times pelos quais o usuário logado tem permissão de abrir solicitações
  const timesPermitidosParaAbertura = useMemo(() => {
    if (clienteTimes.length === 0) return [];
    if (usuarioTimeFixo && clienteTimes.includes(usuarioTimeFixo)) {
      return [usuarioTimeFixo];
    }
    return clienteTimes;
  }, [clienteTimes, usuarioTimeFixo]);

  // Solicitações permitidas filtradas pelo time atualmente selecionado
  const solicitacoesDoTimeSelecionado = useMemo(() => {
    if (clienteTimes.length === 0) {
      return solicitacoesPermitidas;
    }
    const timeAlvo =
      selectedTime ||
      (timesPermitidosParaAbertura.length === 1
        ? timesPermitidosParaAbertura[0]
        : "");
    if (timeAlvo && solicitacoesPorTime[timeAlvo]) {
      return solicitacoesPorTime[timeAlvo];
    }
    return [];
  }, [
    clienteTimes,
    solicitacoesPermitidas,
    solicitacoesPorTime,
    selectedTime,
    timesPermitidosParaAbertura,
  ]);

  // Modelo da solicitação atualmente selecionada para preenchimento
  const modeloSelecionado = useMemo(() => {
    if (!selectedSolicitacaoId) return null;
    return (
      solicitacoesDoTimeSelecionado.find(
        (s) => s.id === selectedSolicitacaoId
      ) ||
      solicitacoesPermitidas.find((s) => s.id === selectedSolicitacaoId) ||
      null
    );
  }, [
    selectedSolicitacaoId,
    solicitacoesDoTimeSelecionado,
    solicitacoesPermitidas,
  ]);

  const handleSelectTime = (timeNome) => {
    const cleanTime = timeNome || "";
    setSelectedTime(cleanTime);
    setSelectedSolicitacaoId("");
    setTitulo("");
    setRespostas({});
    setUf("");
    setCidade("");
    setAnexos([]);
    setUltimoTicketCriado(null);
  };

  const handleSelectSolicitacao = (solicId) => {
    setSelectedSolicitacaoId(solicId || "");
    setTitulo("");
    setRespostas({});
    setUf("");
    setCidade("");
    setAnexos([]);
    setUltimoTicketCriado(null);
  };

  const handleUpdateResposta = (index, valor) => {
    setRespostas((prev) => ({
      ...prev,
      [index]: valor,
    }));
  };

  const handleAddArquivosAnexos = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const novos = Array.from(fileList);
    const MAX_SIZE = 15 * 1024 * 1024; // 15MB

    setAnexos((prev) => {
      const combined = [...prev];
      for (const f of novos) {
        if (f.size > MAX_SIZE) {
          toast.error("Arquivo muito grande", {
            description: `"${f.name}" excede o limite de 15 MB por arquivo.`,
          });
          continue;
        }
        if (combined.length >= 10) {
          toast.info("Limite de 10 anexos por solicitação atingido.");
          break;
        }
        const jaExiste = combined.some(
          (item) => item.name === f.name && item.size === f.size
        );
        if (!jaExiste) {
          combined.push(f);
        }
      }
      return combined;
    });
  };

  const handleRemoveAnexo = (indexToRemove) => {
    setAnexos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes <= 0) return "0 KB";
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  };

  const handleLimparFormulario = () => {
    setTitulo("");
    setRespostas({});
    setUf("");
    setCidade("");
    setAnexos([]);
    setUltimoTicketCriado(null);
  };

  const handleSubmitTicket = async (e) => {
    e.preventDefault();

    if (!cliente || !modeloSelecionado) {
      toast.error("Selecione um tipo de solicitação válido.");
      return;
    }

    if (clienteTimes.length > 0 && !selectedTime) {
      toast.error("Selecione o time", {
        description: "Escolha o time responsável por esta solicitação.",
      });
      return;
    }

    if (!titulo.trim()) {
      toast.error("Informe o título da solicitação", {
        description:
          "Preencha o título com os dados básicos para identificação dos analistas.",
      });
      return;
    }

    const perguntas = Array.isArray(modeloSelecionado.perguntas)
      ? modeloSelecionado.perguntas
      : [];

    for (let i = 0; i < perguntas.length; i++) {
      const p = perguntas[i];
      const val = (respostas[i] || "").trim();
      if (p.obrigatorio && !val) {
        toast.error("Pergunta obrigatória não preenchida", {
          description: `Preencha o campo: "${p.titulo}".`,
        });
        return;
      }
    }

    if (modeloSelecionado.resources?.estadoCidade && (!uf || !cidade)) {
      toast.error("Localização obrigatória", {
        description: "Selecione o Estado (UF) e a Cidade da solicitação.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const payloadObj = {
        clienteId: cliente.id,
        timeCliente: selectedTime || null,
        solicitacaoId: modeloSelecionado.id,
        titulo: titulo.trim(),
        respostas,
        estadoCidade: modeloSelecionado.resources?.estadoCidade
          ? { uf, cidade }
          : null,
      };

      let response;
      if (anexos.length > 0) {
        const formData = new FormData();
        formData.append("payload", JSON.stringify(payloadObj));
        anexos.forEach((file) => {
          formData.append("anexos", file);
        });

        response = await apiFetch("/api/tickets/cliente/nova", {
          method: "POST",
          body: formData,
        });
      } else {
        response = await apiFetch("/api/tickets/cliente/nova", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payloadObj),
        });
      }

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.title || "Não foi possível abrir a solicitação", {
          description: data.error || "Verifique os campos preenchidos.",
        });
        setSubmitting(false);
        return;
      }

      toast.success("Solicitação registrada com sucesso!", {
        description: `Protocolo ${data.ticket.protocolo} salvo na coleção tickets.`,
      });

      setUltimoTicketCriado(data.ticket);
      setTitulo("");
      setRespostas({});
      setUf("");
      setCidade("");
      setAnexos([]);
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao enviar a solicitação para o servidor.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const opcoesClientesContexto = useMemo(() => {
    const base = clientesDisponiveis.map((c) => ({
      value: c.id,
      label: c.nome,
      color: c.corSistema,
    }));
    if (
      cliente?.id &&
      !base.some((opt) => opt.value === cliente.id)
    ) {
      base.unshift({
        value: cliente.id,
        label: cliente.nome,
        color: cliente.corSistema || "#3b82f6",
      });
    }
    return base;
  }, [clientesDisponiveis, cliente]);

  const opcoesTimesSelect = useMemo(
    () =>
      timesPermitidosParaAbertura.map((t) => ({
        value: t,
        label: t,
      })),
    [timesPermitidosParaAbertura]
  );

  const opcoesSolicitacoesSelect = useMemo(
    () =>
      solicitacoesDoTimeSelecionado.map((s) => ({
        value: s.id,
        label: s.nome,
        description: `SLA: ${s.sla}h • ${s.perguntas?.length || 0} pergunta(s)`,
      })),
    [solicitacoesDoTimeSelecionado]
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* CABEÇALHO DA PÁGINA */}
      <motion.div
        data-tour="nova-solicitacao-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Tickets</span>
            <span>&bull;</span>
            <span>Portal do Cliente</span>
            {cliente && (
              <>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-bold normal-case tracking-normal text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: cliente.corSistema || "#3b82f6" }}
                  />
                  {cliente.nome}
                </span>
              </>
            )}
            {usuarioTimeFixo && (
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300">
                <Users className="h-3 w-3" />
                Time: {usuarioTimeFixo}
              </span>
            )}
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Ticket className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Nova Solicitação
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Selecione o tipo de solicitação habilitado para o seu cliente/time e preencha os campos configurados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Seletor de Cliente sob demanda para operadores internos / administradores sem cliente fixo */}
          {!usuario?.clienteId && (
            <div data-tour="nova-solicitacao-cliente" className="w-64">
              <SearchableSelect
                value={selectedClienteId}
                onOpenChange={handleFetchClientesOnOpen}
                loading={loadingClientes}
                onValueChange={handleTrocarClienteContexto}
                options={opcoesClientesContexto}
                placeholder="Selecione um cliente..."
                searchPlaceholder="Buscar cliente..."
                icon={Building}
                className="h-9 text-xs"
              />
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setLoading(true);
              carregarContexto(selectedClienteId);
            }}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-zinc-500 dark:text-zinc-400 gap-3">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-xs">Carregando contexto do cliente...</span>
        </div>
      ) : !cliente ? (
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <AlertCircle className="h-9 w-9 text-zinc-400 mb-2.5" />
            <p className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
              {!usuario?.clienteId
                ? "Selecione um cliente no topo da página"
                : "Nenhum cliente vinculado ao seu usuário"}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
              {!usuario?.clienteId
                ? "Como você é um usuário interno, clique em 'Selecione um cliente...' acima para escolher para qual cliente deseja abrir a solicitação."
                : "Para abrir solicitações, seu usuário precisa estar vinculado a um cliente em Gerência > Usuários."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* BANNER DE CONFIRMAÇÃO QUANDO UM TICKET ACABOU DE SER CRIADO */}
          <AnimatePresence>
            {ultimoTicketCriado && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-950 dark:text-emerald-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold">
                      Solicitação aberta com sucesso! Protocolo:{" "}
                      <span className="font-mono underline">
                        {ultimoTicketCriado.protocolo}
                      </span>
                    </p>
                    <p className="text-xs opacity-85">
                      {ultimoTicketCriado.titulo ? (
                        <>
                          Título: <strong>{ultimoTicketCriado.titulo}</strong>{" "}
                          &bull;{" "}
                        </>
                      ) : null}
                      Tipo: <strong>{ultimoTicketCriado.solicitacaoNome}</strong>
                      {ultimoTicketCriado.timeCliente
                        ? ` • Time: ${ultimoTicketCriado.timeCliente}`
                        : ""}
                      {` • SLA: ${ultimoTicketCriado.slaHoras}h`}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setUltimoTicketCriado(null)}
                  className="shrink-0"
                >
                  Fechar aviso
                </Button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* LAYOUT EM 2 COLUNAS: ESQUERDA (SELEÇÃO DE TIME E SOLICITAÇÃO SOB DEMANDA) | DIREITA (PREENCHIMENTO DAS PERGUNTAS) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* COLUNA ESQUERDA: SELEÇÃO DE TIME E SOLICITAÇÃO */}
            <motion.div
              data-tour="nova-solicitacao-parametros"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.04 }}
              className="lg:col-span-5 space-y-4"
            >
              <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-2xs">
                <CardHeader className="pb-4 border-b border-zinc-100 dark:border-zinc-900">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                    <ClipboardList className="h-4 w-4 text-zinc-500" />
                    <span>Parâmetros da Solicitação</span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Escolha o time (quando aplicável) e clique no seletor de solicitação para carregar os modelos permitidos.
                  </p>
                </CardHeader>

                <CardContent className="pt-5 space-y-5">
                  {/* 1. Time Solicitante (quando o cliente possui times) */}
                  {clienteTimes.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="flex items-center gap-2 text-xs font-semibold">
                          <Users className="h-4 w-4 text-zinc-500" />
                          Time Solicitante
                        </Label>
                        {usuarioTimeFixo && (
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Time do seu Usuário
                          </span>
                        )}
                      </div>

                      {timesPermitidosParaAbertura.length === 1 ? (
                        <div className="flex h-10 w-full items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 text-sm font-medium text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
                          <Users className="h-4 w-4 text-zinc-400" />
                          <span>{timesPermitidosParaAbertura[0]}</span>
                        </div>
                      ) : (
                        <SearchableSelect
                          value={selectedTime}
                          onValueChange={handleSelectTime}
                          options={opcoesTimesSelect}
                          placeholder="Selecione um time..."
                          searchPlaceholder="Buscar time..."
                          emptyMessage="Nenhum time encontrado."
                          icon={Users}
                        />
                      )}
                    </div>
                  )}

                  {/* 2. Tipo de Solicitação Permitida (Buscada no Firestore APENAS ao clicar no select) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="flex items-center gap-2 text-xs font-semibold">
                        <ClipboardList className="h-4 w-4 text-zinc-500" />
                        Tipo de Solicitação
                        {loadingSolicitacoes && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
                        )}
                      </Label>
                    </div>

                    <SearchableSelect
                      value={selectedSolicitacaoId}
                      onOpenChange={handleFetchSolicitacoesOnOpen}
                      loading={loadingSolicitacoes}
                      onValueChange={handleSelectSolicitacao}
                      options={opcoesSolicitacoesSelect}
                      placeholder={
                        clienteTimes.length > 1 && !selectedTime
                          ? "Selecione primeiro um time acima..."
                          : "Selecione uma solicitação..."
                      }
                      searchPlaceholder="Buscar solicitação permitida..."
                      emptyMessage="Nenhuma solicitação permitida para este time/cliente."
                      disabled={clienteTimes.length > 1 && !selectedTime}
                      icon={ClipboardList}
                    />
                  </div>

                  {/* Resumo do modelo selecionado */}
                  {modeloSelecionado && (
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          {modeloSelecionado.nome}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                          <Clock className="h-3 w-3 text-zinc-500" />
                          SLA {modeloSelecionado.sla}h
                        </span>
                      </div>

                      {modeloSelecionado.descricao && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {modeloSelecionado.descricao}
                        </p>
                      )}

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
            </motion.div>

            {/* COLUNA DIREITA: FORMULÁRIO DE PREENCHIMENTO DA SOLICITAÇÃO SELECIONADA */}
            <motion.div
              data-tour="nova-solicitacao-formulario"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="lg:col-span-7"
            >
              {!modeloSelecionado ? (
                <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
                  <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                    <ClipboardList className="h-9 w-9 text-zinc-400 mb-2.5" />
                    <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      Nenhuma solicitação selecionada
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
                      Clique em &ldquo;Selecione uma solicitação...&rdquo; no painel ao lado para buscar e carregar o formulário de perguntas.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
                  <CardHeader className="border-b border-zinc-100 pb-5 dark:border-zinc-900">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                        <Layers className="h-3.5 w-3.5" />
                        Formulário de Abertura
                        {selectedTime ? ` • ${selectedTime}` : ""}
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                        <Clock className="h-3.5 w-3.5 text-zinc-500" />
                        SLA: {modeloSelecionado.sla}h
                      </span>
                    </div>

                    <h2 className="text-xl font-bold text-zinc-950 dark:text-zinc-50 pt-1">
                      {modeloSelecionado.nome}
                    </h2>
                    {modeloSelecionado.descricao && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {modeloSelecionado.descricao}
                      </p>
                    )}
                  </CardHeader>

                  <CardContent className="pt-6">
                    <form
                      id="form-nova-solicitacao-cliente"
                      onSubmit={handleSubmitTicket}
                      className="space-y-6"
                    >
                      {/* TÍTULO DA SOLICITAÇÃO (IDENTIFICAÇÃO RÁPIDA PARA OS ANALISTAS) */}
                      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-2">
                        <div className="space-y-0.5">
                          <Label
                            htmlFor="campo-titulo-solicitacao"
                            className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100"
                          >
                            <Type className="h-4 w-4 text-zinc-500" />
                            <span>Título da Solicitação</span>
                            <span className="text-red-500 font-bold">*</span>
                          </Label>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Informe os dados básicos (ex.: placa, nome do envolvido, número da ocorrência ou resumo rápido) para identificação dos analistas que irão tratar o chamado.
                          </p>
                        </div>

                        <Input
                          id="campo-titulo-solicitacao"
                          type="text"
                          required
                          placeholder="Ex.: Placa ABC-1D23 - Rompimento de Lacre / Ocorrência #4821..."
                          value={titulo}
                          onChange={(e) => setTitulo(e.target.value)}
                          className="bg-white dark:bg-zinc-950"
                        />
                      </div>

                      {/* RECURSO INTEGRADO: ESTADO E CIDADE (QUANDO ATIVO NO MODELO) */}
                      {modeloSelecionado.resources?.estadoCidade && (
                        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              <MapPin className="h-4 w-4 text-zinc-500" />
                              Localização da Solicitação (Estado e Cidade)
                              <span className="text-red-500 font-bold">*</span>
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Selecione a Unidade Federativa (UF) e o município referente a esta solicitação.
                            </p>
                          </div>

                          <UfCidadeSelect
                            uf={uf}
                            cidade={cidade}
                            onUfChange={setUf}
                            onCidadeChange={setCidade}
                            required
                          />
                        </div>
                      )}

                      {/* PERGUNTAS PREENCHÍVEIS DA SOLICITAÇÃO */}
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
                          <div className="flex items-center gap-2">
                            <FileQuestion className="h-4 w-4 text-zinc-500" />
                            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              Perguntas da Solicitação
                            </h3>
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              {modeloSelecionado.perguntas?.length || 0}
                            </span>
                          </div>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Campos com{" "}
                            <strong className="text-red-500">*</strong> são obrigatórios
                          </span>
                        </div>

                        {!modeloSelecionado.perguntas ||
                        modeloSelecionado.perguntas.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                            Este modelo de solicitação não possui perguntas adicionais. Clique em &ldquo;Abrir Solicitação&rdquo; abaixo para confirmar.
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {modeloSelecionado.perguntas.map((perg, idx) => {
                              const meta =
                                TIPO_RESPOSTA_META[perg.tipoResposta] ||
                                TIPO_RESPOSTA_META.texto_curto;
                              const Icon = meta.icon;
                              const valorAtual = respostas[idx] || "";

                              return (
                                <div
                                  key={idx}
                                  className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-2"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <Label
                                      htmlFor={`campo-pergunta-${idx}`}
                                      className="text-xs font-semibold leading-snug text-zinc-900 dark:text-zinc-100"
                                    >
                                      <span className="text-zinc-400 mr-1.5">
                                        {idx + 1}.
                                      </span>
                                      {perg.titulo}
                                      {perg.obrigatorio && (
                                        <span className="ml-1 text-red-500 font-bold">
                                          *
                                        </span>
                                      )}
                                    </Label>

                                    <span className="inline-flex items-center gap-1 rounded bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 shrink-0">
                                      <Icon className="h-3 w-3" />
                                      {meta.label}
                                    </span>
                                  </div>

                                  {perg.tipoResposta === "texto_longo" ? (
                                    <textarea
                                      id={`campo-pergunta-${idx}`}
                                      rows={4}
                                      required={Boolean(perg.obrigatorio)}
                                      placeholder={meta.placeholder}
                                      value={valorAtual}
                                      onChange={(e) =>
                                        handleUpdateResposta(
                                          idx,
                                          e.target.value
                                        )
                                      }
                                      className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-2xs transition-colors placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus-visible:ring-zinc-300 resize-y"
                                    />
                                  ) : perg.tipoResposta === "data" ? (
                                    <Input
                                      id={`campo-pergunta-${idx}`}
                                      type="date"
                                      required={Boolean(perg.obrigatorio)}
                                      value={valorAtual}
                                      onChange={(e) =>
                                        handleUpdateResposta(
                                          idx,
                                          e.target.value
                                        )
                                      }
                                      className="bg-white dark:bg-zinc-950"
                                    />
                                  ) : perg.tipoResposta === "link" ? (
                                    <div className="relative">
                                      <LinkIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                                      <Input
                                        id={`campo-pergunta-${idx}`}
                                        type="url"
                                        required={Boolean(perg.obrigatorio)}
                                        placeholder={meta.placeholder}
                                        value={valorAtual}
                                        onChange={(e) =>
                                          handleUpdateResposta(
                                            idx,
                                            e.target.value
                                          )
                                        }
                                        className="pl-9 bg-white dark:bg-zinc-950"
                                      />
                                    </div>
                                  ) : (
                                    <Input
                                      id={`campo-pergunta-${idx}`}
                                      type="text"
                                      required={Boolean(perg.obrigatorio)}
                                      placeholder={meta.placeholder}
                                      value={valorAtual}
                                      onChange={(e) =>
                                        handleUpdateResposta(
                                          idx,
                                          e.target.value
                                        )
                                      }
                                      className="bg-white dark:bg-zinc-950"
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* ANEXOS DA SOLICITAÇÃO (OPCIONAL - FIREBASE STORAGE) */}
                      <div className="space-y-3 pt-2">
                        <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
                          <div className="flex items-center gap-2">
                            <Paperclip className="h-4 w-4 text-zinc-500" />
                            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              Anexos da Solicitação
                            </h3>
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              {anexos.length}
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
                            onChange={(e) => {
                              handleAddArquivosAnexos(e.target.files);
                              e.target.value = "";
                            }}
                            className="hidden"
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

                        {anexos.length > 0 && (
                          <div className="space-y-2 pt-1">
                            {anexos.map((file, idx) => (
                              <div
                                key={`${file.name}-${idx}`}
                                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs shadow-2xs dark:border-zinc-800 dark:bg-zinc-950"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                    <FileText className="h-4 w-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                      {file.name}
                                    </p>
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                      {formatFileSize(file.size)}
                                    </p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleRemoveAnexo(idx)}
                                  title="Remover anexo"
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* RODAPÉ DO FORMULÁRIO */}
                      <div
                        data-tour="nova-solicitacao-enviar"
                        className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800"
                      >
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleLimparFormulario}
                          disabled={submitting}
                        >
                          <RotateCcw className="h-4 w-4" />
                          Limpar Campos
                        </Button>

                        <Button type="submit" disabled={submitting}>
                          {submitting ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Registrando Solicitação...
                            </>
                          ) : (
                            <>
                              <Send className="h-4 w-4" />
                              Abrir Solicitação
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              )}
            </motion.div>
          </div>
        </div>
      )}
    </div>
  );
}
