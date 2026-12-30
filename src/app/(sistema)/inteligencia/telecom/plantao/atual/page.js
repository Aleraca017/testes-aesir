"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Clock,
  Play,
  Square,
  ShieldAlert,
  Lock,
  Save,
  Plus,
  Trash2,
  CheckCheck,
  History,
  AlertTriangle,
  Megaphone,
  StickyNote,
  RefreshCw,
  Loader2,
  UserCheck,
  UserX,
  Eye,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/inteligencia/telecom/plantao/atual";

function formatDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "—";
  }
}

function formatDuracaoMin(min) {
  const m = Math.max(0, Number(min) || 0);
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return h > 0 ? `${h}h ${rest}min` : `${rest}min`;
}

function ToggleSwitch({ checked, onCheckedChange, label, description }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer",
        checked
          ? "border-amber-500/40 bg-amber-500/10"
          : "border-zinc-200 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/40"
      )}
    >
      <div>
        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {label}
        </p>
        {description && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {description}
          </p>
        )}
      </div>
      <span
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-amber-500" : "bg-zinc-300 dark:bg-zinc-700"
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform",
            checked ? "translate-x-4.5" : "translate-x-0.5"
          )}
        />
      </span>
    </button>
  );
}

export default function PlantaoAtualPage() {
  const { apiFetch } = useApiAuth();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Estado vindo do backend
  const [bloqueado, setBloqueado] = useState(false);
  const [podeGerenciar, setPodeGerenciar] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [meuUsuario, setMeuUsuario] = useState(null);
  const [plantaoResumo, setPlantaoResumo] = useState(null);
  const [plantaoAtual, setPlantaoAtual] = useState(null);
  const [quadros, setQuadros] = useState({
    informacoesGerais: [],
    anotacoesGerais: [],
    historicoLogs: [],
    hasMoreLogs: false,
  });
  const [ultimosPlantoes, setUltimosPlantoes] = useState([]);
  const [hasMorePlantoes, setHasMorePlantoes] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [logsLimit, setLogsLimit] = useState(10);

  // Campos editáveis do plantão em andamento
  const [possuiSiteComProblema, setPossuiSiteComProblema] = useState(false);
  const [sitesComProblemas, setSitesComProblemas] = useState([]);
  const [sitesComProblemasTexto, setSitesComProblemasTexto] = useState("");
  const [informacaoProximoPlantonista, setInformacaoProximoPlantonista] =
    useState("");

  // Sites sob demanda quando possuiSiteComProblema = true
  const [sitesOptions, setSitesOptions] = useState([]);
  const [loadingSites, setLoadingSites] = useState(false);
  const [siteSelecionadoId, setSiteSelecionadoId] = useState("");
  const [siteProblemaObs, setSiteProblemaObs] = useState("");

  // Quadros: Informações Gerais & Anotações Gerais
  const [novoAvisoTitulo, setNovoAvisoTitulo] = useState("");
  const [novoAvisoMsg, setNovoAvisoMsg] = useState("");
  const [novaAnotacaoTexto, setNovaAnotacaoTexto] = useState("");

  // Modal/Sheet lateral de Histórico
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState("logs"); // "logs" | "plantoes"

  // Derrubada administrativa
  const [motivoDerrubada, setMotivoDerrubada] = useState("");
  const [showDerrubarBox, setShowDerrubarBox] = useState(false);

  const syncFormFromPlantao = useCallback((p) => {
    setPossuiSiteComProblema(Boolean(p?.possuiSiteComProblema));
    setSitesComProblemas(
      Array.isArray(p?.sitesComProblemas) ? p.sitesComProblemas : []
    );
    setSitesComProblemasTexto(p?.sitesComProblemasTexto || "");
    setInformacaoProximoPlantonista(p?.informacaoProximoPlantonista || "");
  }, []);

  const carregarSitesSobDemanda = useCallback(async () => {
    if (sitesOptions.length > 0 || loadingSites) return;
    setLoadingSites(true);
    try {
      const res = await apiFetch(`${API_ENDPOINT}?scope=sites`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.sites)) {
        setSitesOptions(data.sites);
      }
    } catch {
      // ignora erro pontual
    } finally {
      setLoadingSites(false);
    }
  }, [apiFetch, sitesOptions.length, loadingSites]);

  const carregarPlantao = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao carregar plantão", {
          description: data.error || "Tente novamente.",
        });
        return;
      }

      setBloqueado(Boolean(data.bloqueado));
      setPodeGerenciar(Boolean(data.podeGerenciar));
      setIsOwner(Boolean(data.isOwner));
      setMeuUsuario(data.meuUsuario || null);
      setPlantaoResumo(data.plantaoResumo || null);
      setPlantaoAtual(data.plantaoAtual || null);
      setQuadros(
        data.quadros || {
          informacoesGerais: [],
          anotacoesGerais: [],
          historicoLogs: [],
          hasMoreLogs: false,
        }
      );
      setUltimosPlantoes(data.ultimosPlantoes || []);
      setHasMorePlantoes(Boolean(data.hasMorePlantoes));
      syncFormFromPlantao(data.plantaoAtual);
      if (data.plantaoAtual?.possuiSiteComProblema) {
        carregarSitesSobDemanda();
      }
    } catch {
      toast.error("Falha de conexão ao carregar plantão.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, syncFormFromPlantao, carregarSitesSobDemanda]);

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const res = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json();
        if (!isMounted) return;
        if (res.ok) {
          setBloqueado(Boolean(data.bloqueado));
          setPodeGerenciar(Boolean(data.podeGerenciar));
          setIsOwner(Boolean(data.isOwner));
          setMeuUsuario(data.meuUsuario || null);
          setPlantaoResumo(data.plantaoResumo || null);
          setPlantaoAtual(data.plantaoAtual || null);
          setQuadros(
            data.quadros || {
              informacoesGerais: [],
              anotacoesGerais: [],
              historicoLogs: [],
              hasMoreLogs: false,
            }
          );
          setUltimosPlantoes(data.ultimosPlantoes || []);
          setHasMorePlantoes(Boolean(data.hasMorePlantoes));
          syncFormFromPlantao(data.plantaoAtual);
        } else {
          toast.error("Erro ao carregar plantão", { description: data.error });
        }
      } catch {
        if (isMounted) toast.error("Falha de conexão.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch, syncFormFromPlantao]);

  const handleCarregarMaisPlantoes = async () => {
    if (!podeGerenciar || loadingMore || ultimosPlantoes.length === 0) return;
    const ultimo = ultimosPlantoes[ultimosPlantoes.length - 1];
    if (!ultimo?.fim) return;

    setLoadingMore(true);
    try {
      const res = await apiFetch(
        `${API_ENDPOINT}?scope=more_plantoes&plantoesBefore=${encodeURIComponent(
          ultimo.fim
        )}`,
        { method: "GET", cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao carregar mais plantões", {
          description: data.error,
        });
        return;
      }
      setUltimosPlantoes((prev) => [
        ...prev,
        ...(Array.isArray(data.ultimosPlantoes) ? data.ultimosPlantoes : []),
      ]);
      setHasMorePlantoes(Boolean(data.hasMorePlantoes));
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleCarregarMaisLogs = async () => {
    if (!podeGerenciar || loadingMore) return;
    const nextLimit = logsLimit + 10;
    setLoadingMore(true);
    try {
      const res = await apiFetch(`${API_ENDPOINT}?logsLimit=${nextLimit}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.quadros) {
        setQuadros(data.quadros);
        setLogsLimit(nextLimit);
      }
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleAssumirPlantao = async () => {
    setSubmitting(true);
    try {
      const res = await apiFetch(API_ENDPOINT, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Não foi possível assumir o plantão", {
          description: data.error || "Tente novamente.",
        });
        await carregarPlantao();
        return;
      }
      toast.success("Plantão assumido com sucesso!");
      await carregarPlantao();
    } catch {
      toast.error("Falha de conexão ao assumir plantão.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatch = async (payload, successMsg) => {
    setSubmitting(true);
    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Ação não concluída", {
          description: data.error || "Tente novamente.",
        });
        return null;
      }
      if (data.plantaoAtual !== undefined) {
        setPlantaoAtual(data.plantaoAtual);
      }
      if (data.quadros) {
        setQuadros(data.quadros);
      }
      if (successMsg) toast.success(successMsg);
      return data;
    } catch {
      toast.error("Falha de conexão.");
      return null;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSalvarDadosPlantao = () =>
    handlePatch(
      {
        action: "salvar_dados",
        possuiSiteComProblema,
        sitesComProblemas,
        sitesComProblemasTexto,
        informacaoProximoPlantonista,
      },
      "Dados do plantão salvos!"
    );

  const handleEncerrarPlantao = async () => {
    const res = await handlePatch(
      {
        action: "encerrar",
        possuiSiteComProblema,
        sitesComProblemas,
        sitesComProblemasTexto,
        informacaoProximoPlantonista,
      },
      "Plantão encerrado e salvo no histórico!"
    );
    if (res?.encerrado) {
      await carregarPlantao();
    }
  };

  const handleDerrubarPlantao = async () => {
    const res = await handlePatch(
      {
        action: "derrubar",
        motivo: motivoDerrubada || "Encerramento administrativo",
      },
      "Plantonista derrubado e plantão salvo no histórico."
    );
    if (res?.encerrado) {
      setShowDerrubarBox(false);
      setMotivoDerrubada("");
      await carregarPlantao();
    }
  };

  const handleAdicionarSiteProblema = () => {
    if (!siteSelecionadoId) return;
    const found = sitesOptions.find((s) => s.id === siteSelecionadoId);
    if (!found) return;
    if (sitesComProblemas.some((s) => s.siteId === found.id)) {
      toast.info("Este site já foi incluído na lista.");
      return;
    }
    setSitesComProblemas((prev) => [
      ...prev,
      {
        siteId: found.id,
        siteNome: found.nome,
        msan: found.msan,
        observacao: siteProblemaObs.trim(),
      },
    ]);
    setSiteSelecionadoId("");
    setSiteProblemaObs("");
  };

  const handleAdicionarInfoGeral = async (e) => {
    e.preventDefault();
    if (!novoAvisoTitulo.trim() || !novoAvisoMsg.trim()) {
      toast.error("Preencha título e mensagem do aviso.");
      return;
    }
    const res = await handlePatch(
      {
        action: "adicionar_info",
        titulo: novoAvisoTitulo.trim(),
        mensagem: novoAvisoMsg.trim(),
      },
      "Informação geral adicionada!"
    );
    if (res?.success) {
      setNovoAvisoTitulo("");
      setNovoAvisoMsg("");
    }
  };

  const handleAdicionarAnotacao = async (e) => {
    e.preventDefault();
    if (!novaAnotacaoTexto.trim()) {
      toast.error("Digite o texto da anotação.");
      return;
    }
    const res = await handlePatch(
      {
        action: "adicionar_anotacao",
        texto: novaAnotacaoTexto.trim(),
      },
      "Anotação adicionada!"
    );
    if (res?.success) {
      setNovaAnotacaoTexto("");
    }
  };

  const podeEditarQuadros =
    Boolean(plantaoAtual) && (isOwner || podeGerenciar);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-plantao-atual-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            <span>Inteligência</span>
            <span>&bull;</span>
            <span>Telecom</span>
            <span>&bull;</span>
            <span>Plantão DIPS</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <Clock className="h-5 w-5" />
            </span>
            Plantão Operacional DIPS
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Controle de assumição, passagem de turno, ocorrências em sites,
            avisos gerais e anotações da equipe.
          </p>
        </div>

        <div
          data-tour="telecom-plantao-atual-actions"
          className="flex flex-wrap items-center gap-2.5 shrink-0"
        >
          <Button
            type="button"
            variant="outline"
            onClick={carregarPlantao}
            disabled={loading || submitting}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>

          {!bloqueado && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setHistoryOpen(true)}
            >
              <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Histórico &amp; Logs
            </Button>
          )}
        </div>
      </motion.div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-500">
          <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
          <span className="text-xs">Consultando status do plantão...</span>
        </div>
      ) : bloqueado ? (
        /* ESTADO BLOQUEADO PARA OUTRO OPERADOR */
        <Card
          data-tour="telecom-plantao-atual-bloqueado"
          className="border-amber-500/30 bg-white dark:bg-zinc-950"
        >
          <CardContent className="p-8 text-center space-y-4 max-w-lg mx-auto">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
              <Lock className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-zinc-950 dark:text-zinc-50">
                Plantão em Andamento
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                O plantão atual está sendo conduzido por{" "}
                <strong className="text-zinc-950 dark:text-zinc-50">
                  {plantaoResumo?.usuarioNome}
                </strong>{" "}
                desde{" "}
                <strong className="font-mono">
                  {formatDataHora(plantaoResumo?.inicio)}
                </strong>
                .
              </p>
              <p className="text-xs text-zinc-500 pt-1">
                As informações operacionais e quadros de avisos ficam bloqueados
                até que o plantonista atual finalize o turno.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : !plantaoAtual ? (
        /* NENHUM PLANTÃO ABERTO — BOTÃO DE ASSUMIÇÃO */
        <div className="space-y-6">
          <Card
            data-tour="telecom-plantao-atual-assumir"
            className="border-blue-500/30 bg-white dark:bg-zinc-950"
          >
            <CardContent className="p-8 flex flex-col items-center text-center space-y-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
                <UserCheck className="h-7 w-7" />
              </div>
              <div className="space-y-1 max-w-md">
                <h2 className="text-xl font-bold">Nenhum Plantão Ativo</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Ao assumir o plantão, será registrado o horário exato de
                  início e seus dados ({meuUsuario?.nome} — {meuUsuario?.email}).
                </p>
              </div>
              <Button
                type="button"
                size="lg"
                disabled={submitting}
                onClick={handleAssumirPlantao}
                className="bg-blue-600 text-white hover:bg-blue-700 px-8"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Assumir Plantão
              </Button>
            </CardContent>
          </Card>

          {ultimosPlantoes.length > 0 && (
            <Card
              data-tour="telecom-plantao-atual-ultima-passagem"
              className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
            >
              <CardHeader className="pb-3">
                <h3 className="text-sm font-bold">
                  Última Passagem de Turno ({ultimosPlantoes[0].usuarioNome})
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Encerrado em {formatDataHora(ultimosPlantoes[0].fim)} • Duração{" "}
                  {formatDuracaoMin(ultimosPlantoes[0].duracaoMinutos)}
                </p>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {ultimosPlantoes[0].possuiSiteComProblema && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Sites com problemas reportados
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">
                      {ultimosPlantoes[0].sitesComProblemasTexto ||
                        "Consulte o histórico completo."}
                    </p>
                  </div>
                )}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3">
                  <p className="font-semibold text-zinc-700 dark:text-zinc-300">
                    Recado para o próximo plantonista:
                  </p>
                  <p className="mt-1 text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap">
                    {ultimosPlantoes[0].informacaoProximoPlantonista ||
                      "Nenhuma observação registrada."}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        /* PLANTÃO ATIVO (DONO OU GESTOR COM gerenciar_plantao_dips) */
        <div className="space-y-6">
          {/* Card Status do Plantão Ativo */}
          <Card
            data-tour="telecom-plantao-atual-status"
            className="border-blue-500/30 bg-white dark:bg-zinc-950"
          >
            <CardContent className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    Plantão Ativo
                  </span>
                  {!isOwner && podeGerenciar && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <Eye className="h-3 w-3" />
                      Modo Gestor
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Plantonista: {plantaoAtual.usuarioNome}{" "}
                  <span className="font-normal text-xs text-zinc-500">
                    ({plantaoAtual.usuarioEmail})
                  </span>
                </p>
                <p className="text-xs text-zinc-500 font-mono">
                  Início: {formatDataHora(plantaoAtual.inicio)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={handleSalvarDadosPlantao}
                >
                  <Save className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Salvar Alterações
                </Button>

                {isOwner && (
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={handleEncerrarPlantao}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Square className="h-4 w-4" />
                    Encerrar Plantão
                  </Button>
                )}

                {podeGerenciar && !isOwner && (
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => setShowDerrubarBox((v) => !v)}
                    className="bg-red-600 text-white hover:bg-red-700"
                  >
                    <UserX className="h-4 w-4" />
                    Derrubar Plantonista
                  </Button>
                )}
              </div>
            </CardContent>

            {showDerrubarBox && podeGerenciar && !isOwner && (
              <div className="border-t border-red-500/20 bg-red-500/5 px-5 py-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="flex-1 space-y-1.5">
                  <Label className="text-xs text-red-700 dark:text-red-300">
                    Motivo da derrubada administrativa
                  </Label>
                  <Input
                    value={motivoDerrubada}
                    onChange={(e) => setMotivoDerrubada(e.target.value)}
                    placeholder="Ex: Operador esqueceu de encerrar o turno anterior"
                    className="text-xs"
                  />
                </div>
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={handleDerrubarPlantao}
                  className="bg-red-600 text-white hover:bg-red-700 text-xs"
                >
                  Confirmar Derrubada
                </Button>
              </div>
            )}
          </Card>

          {/* Ocorrências em Sites e Passagem de Turno */}
          <Card
            data-tour="telecom-plantao-atual-ocorrencias"
            className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
          >
            <CardHeader className="pb-3">
              <h2 className="text-base font-bold">
                Ocorrências &amp; Passagem de Turno
              </h2>
              <p className="text-xs text-zinc-500">
                Registre sites com problemas durante o plantão e orientações para
                o próximo plantonista.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <ToggleSwitch
                checked={possuiSiteComProblema}
                onCheckedChange={(checked) => {
                  setPossuiSiteComProblema(checked);
                  if (checked) carregarSitesSobDemanda();
                }}
                label="Há site(s) com problemas neste plantão?"
                description="Ative para vincular sites afetados e detalhar as ocorrências."
              />

              {possuiSiteComProblema && (
                <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
                    <div className="sm:col-span-5 space-y-1.5">
                      <Label className="text-xs">Selecionar Site</Label>
                      <SearchableSelect
                        value={siteSelecionadoId}
                        onValueChange={setSiteSelecionadoId}
                        options={sitesOptions.map((s) => ({
                          value: s.id,
                          label: s.msan ? `${s.nome} (${s.msan})` : s.nome,
                        }))}
                        placeholder={
                          loadingSites ? "Carregando sites..." : "Buscar site..."
                        }
                        searchPlaceholder="Digite nome ou MSAN..."
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-5 space-y-1.5">
                      <Label className="text-xs">Problema identificado</Label>
                      <Input
                        value={siteProblemaObs}
                        onChange={(e) => setSiteProblemaObs(e.target.value)}
                        placeholder="Ex: Sem comunicação 4G / Alarme porta"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Button
                        type="button"
                        onClick={handleAdicionarSiteProblema}
                        className="w-full h-9 bg-amber-600 text-white hover:bg-amber-700 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Incluir
                      </Button>
                    </div>
                  </div>

                  {sitesComProblemas.length > 0 && (
                    <div className="space-y-1.5">
                      {sitesComProblemas.map((item) => (
                        <div
                          key={item.siteId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold">
                              {item.siteNome}
                            </span>
                            {item.msan && (
                              <span className="ml-2 font-mono text-[11px] text-blue-600 dark:text-blue-400">
                                {item.msan}
                              </span>
                            )}
                            {item.observacao && (
                              <p className="text-[11px] text-zinc-500 truncate">
                                {item.observacao}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSitesComProblemas((prev) =>
                                prev.filter((x) => x.siteId !== item.siteId)
                              )
                            }
                            className="text-zinc-400 hover:text-red-500 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      Resumo dos problemas nos sites
                    </Label>
                    <textarea
                      rows={2}
                      value={sitesComProblemasTexto}
                      onChange={(e) => setSitesComProblemasTexto(e.target.value)}
                      placeholder="Descreva os detalhes gerais dos sites afetados..."
                      className="w-full rounded-xl border border-zinc-200 bg-white dark:bg-zinc-950 px-3 py-2 text-xs dark:border-zinc-800"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">
                  Informações relevantes para o próximo plantonista
                </Label>
                <textarea
                  rows={3}
                  value={informacaoProximoPlantonista}
                  onChange={(e) =>
                    setInformacaoProximoPlantonista(e.target.value)
                  }
                  placeholder="Pendências, chamados em aberto, acompanhamentos de técnicos em campo..."
                  className="w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-xs dark:border-zinc-800"
                />
              </div>
            </CardContent>
          </Card>

          {/* DOIS QUADROS DE INFORMAÇÕES */}
          <div
            data-tour="telecom-plantao-atual-quadros"
            className="grid grid-cols-1 gap-6 lg:grid-cols-2"
          >
            {/* Quadro 1: Informações Gerais (Adicionadas e Lidas) */}
            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Megaphone className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold">
                      Quadro de Informações Gerais
                    </h2>
                    <p className="text-[11px] text-zinc-500">
                      Avisos persistentes com confirmação de leitura pela equipe.
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 flex-1">
                {podeEditarQuadros && (
                  <form
                    onSubmit={handleAdicionarInfoGeral}
                    className="space-y-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 p-3"
                  >
                    <Input
                      value={novoAvisoTitulo}
                      onChange={(e) => setNovoAvisoTitulo(e.target.value)}
                      placeholder="Título do aviso..."
                      className="h-8 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={novoAvisoMsg}
                      onChange={(e) => setNovoAvisoMsg(e.target.value)}
                      placeholder="Escreva a informação geral..."
                      className="w-full rounded-lg border border-zinc-200 bg-white dark:bg-zinc-950 px-3 py-2 text-xs dark:border-zinc-800"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={submitting}
                      className="bg-blue-600 text-white hover:bg-blue-700 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Publicar Aviso
                    </Button>
                  </form>
                )}

                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {quadros.informacoesGerais.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-6">
                      Nenhuma informação geral publicada.
                    </p>
                  ) : (
                    quadros.informacoesGerais.map((info) => {
                      const jaLeu = (info.leituras || []).some(
                        (l) => l.uid === meuUsuario?.uid
                      );
                      return (
                        <div
                          key={info.id}
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-zinc-950 dark:text-zinc-50">
                              {info.titulo}
                            </p>
                            {!jaLeu ? (
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={submitting}
                                onClick={() =>
                                  handlePatch(
                                    { action: "ler_info", infoId: info.id },
                                    "Leitura registrada!"
                                  )
                                }
                                className="text-[11px] border-blue-500/30 text-blue-600 hover:bg-blue-500/10 dark:text-blue-400 shrink-0"
                              >
                                <CheckCheck className="h-3 w-3" />
                                Marcar como Lido
                              </Button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                <CheckCheck className="h-3 w-3" />
                                Lido por você
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 whitespace-pre-wrap">
                            {info.mensagem}
                          </p>
                          <div className="text-[10px] text-zinc-500 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-200/60 dark:border-zinc-800/60">
                            <span>
                              Por <strong>{info.adicionadoPor?.nome}</strong> em{" "}
                              {formatDataHora(info.adicionadoEm)}
                            </span>
                            <span>
                              {(info.leituras || []).length}{" "}
                              {(info.leituras || []).length === 1
                                ? "leitura"
                                : "leituras"}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Quadro 2: Anotações Gerais (Adicionadas e Removidas) */}
            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <StickyNote className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold">
                      Quadro de Anotações Gerais
                    </h2>
                    <p className="text-[11px] text-zinc-500">
                      Lembretes rápidos que podem ser adicionados e removidos
                      com registro em log.
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 flex-1">
                {podeEditarQuadros && (
                  <form
                    onSubmit={handleAdicionarAnotacao}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <Input
                      value={novaAnotacaoTexto}
                      onChange={(e) => setNovaAnotacaoTexto(e.target.value)}
                      placeholder="Adicionar anotação rápida..."
                      className="h-9 text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={submitting}
                      className="h-9 bg-blue-600 text-white hover:bg-blue-700 text-xs shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar
                    </Button>
                  </form>
                )}

                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {quadros.anotacoesGerais.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-6">
                      Nenhuma anotação ativa no quadro.
                    </p>
                  ) : (
                    quadros.anotacoesGerais.map((nota) => (
                      <div
                        key={nota.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                            {nota.texto}
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            Por <strong>{nota.adicionadoPor?.nome}</strong> em{" "}
                            {formatDataHora(nota.adicionadoEm)}
                          </p>
                        </div>
                        {podeEditarQuadros && (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={submitting}
                            onClick={() =>
                              handlePatch(
                                {
                                  action: "remover_anotacao",
                                  anotacaoId: nota.id,
                                },
                                "Anotação removida!"
                              )
                            }
                            className="text-red-500 hover:text-red-600 shrink-0"
                            title="Remover anotação"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB LATERAL DE HISTÓRICO & LOGS */}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent className="w-full sm:max-w-lg flex flex-col h-full overflow-hidden">
          <SheetHeader className="shrink-0">
            <SheetTitle>Histórico &amp; Auditoria do Plantão</SheetTitle>
            <SheetDescription>
              Registro completo de avisos adicionados, leituras, remoções de
              anotações e turnos encerrados.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 flex flex-1 min-h-0 flex-col gap-4">
            <div className="grid grid-cols-2 shrink-0 rounded-lg border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setHistoryTab("logs")}
                className={cn(
                  "rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  historyTab === "logs"
                    ? "bg-blue-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400"
                )}
              >
                Logs de Quadros ({quadros.historicoLogs.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab("plantoes")}
                className={cn(
                  "rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  historyTab === "plantoes"
                    ? "bg-blue-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400"
                )}
              >
                Plantões Anteriores ({ultimosPlantoes.length})
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1">
              {historyTab === "logs" ? (
                <div className="space-y-2 pb-4">
                  {quadros.historicoLogs.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-8">
                      Nenhum log registrado nos últimos 10 plantões.
                    </p>
                  ) : (
                    <>
                      {quadros.historicoLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-xs space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium text-zinc-900 dark:text-zinc-100">
                              {log.descricao}
                            </p>
                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                log.periodo === "Noturno"
                                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                                  : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              )}
                            >
                              {log.periodo || "Diurno"}
                            </span>
                          </div>
                          <p className="text-[10px] font-mono text-zinc-500">
                            {formatDataHora(log.dataHora)} • {log.usuario?.email}
                          </p>
                        </div>
                      ))}

                      {podeGerenciar && quadros.hasMoreLogs && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={loadingMore}
                          onClick={handleCarregarMaisLogs}
                          className="w-full text-xs"
                        >
                          {loadingMore ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          Carregar +10 logs
                        </Button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-3 pb-4">
                  {ultimosPlantoes.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-8">
                      Nenhum plantão encerrado ainda.
                    </p>
                  ) : (
                    <>
                      {ultimosPlantoes.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold">{p.usuarioNome}</span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                  p.periodo === "Noturno"
                                    ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                                    : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                )}
                              >
                                {p.periodo || "Diurno"}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                  p.derrubado
                                    ? "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                )}
                              >
                                {p.derrubado ? "Derrubado" : "Encerrado"} •{" "}
                                {formatDuracaoMin(p.duracaoMinutos)}
                              </span>
                            </div>
                          </div>
                          <p className="text-[11px] font-mono text-zinc-500">
                            {formatDataHora(p.inicio)} → {formatDataHora(p.fim)}
                          </p>
                          {p.informacaoProximoPlantonista && (
                            <p className="text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-900 rounded-lg p-2">
                              {p.informacaoProximoPlantonista}
                            </p>
                          )}
                        </div>
                      ))}

                      {podeGerenciar && hasMorePlantoes && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={loadingMore}
                          onClick={handleCarregarMaisPlantoes}
                          className="w-full text-xs"
                        >
                          {loadingMore ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          Carregar +10 plantões
                        </Button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
