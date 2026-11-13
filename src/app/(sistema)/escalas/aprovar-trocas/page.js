"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  Loader2,
  ShieldAlert,
  Users,
  Building,
  CalendarDays,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  STATUS_TROCA_LABELS,
  formatDateBr,
  getTrocaStatusBadgeClass,
} from "@/lib/escalas-utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const TABS = [
  { id: "aguardando supervisor", label: "Aguardando Supervisor" },
  { id: "aprovado", label: "Aprovadas" },
  { id: "cancelado", label: "Canceladas" },
  { id: "todas", label: "Todas" },
];

async function fetchTrocasSupervisor(apiFetch) {
  const res = await apiFetch("/api/escalas/aprovar-trocas", {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "Não foi possível carregar as trocas.");
  }
  return data;
}

export default function AprovarTrocasPage() {
  const { apiFetch } = useApiAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [trocas, setTrocas] = useState([]);
  const [podeAprovarTrocas, setPodeAprovarTrocas] = useState(false);
  const [activeTab, setActiveTab] = useState("aguardando supervisor");
  const [searchQuery, setSearchQuery] = useState("");
  const [processingId, setProcessingId] = useState(null);

  const aplicarDados = useCallback((data) => {
    setTrocas(Array.isArray(data.trocas) ? data.trocas : []);
    setPodeAprovarTrocas(Boolean(data.podeAprovarTrocas));
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchTrocasSupervisor(apiFetch);
      aplicarDados(data);
    } catch (err) {
      toast.error(err?.message || "Erro ao atualizar solicitações de troca.");
    } finally {
      setRefreshing(false);
    }
  }, [aplicarDados, apiFetch]);

  useEffect(() => {
    let cancelado = false;
    fetchTrocasSupervisor(apiFetch)
      .then((data) => {
        if (!cancelado) aplicarDados(data);
      })
      .catch((err) => {
        if (!cancelado) {
          toast.error(
            err?.message || "Erro ao consultar solicitações de troca."
          );
        }
      })
      .finally(() => {
        if (!cancelado) setLoading(false);
      });

    return () => {
      cancelado = true;
    };
  }, [aplicarDados, apiFetch]);

  const contadores = useMemo(() => {
    let aguardandoSupervisor = 0;
    let aprovado = 0;
    let emNegociacao = 0;
    let cancelado = 0;

    for (const t of trocas) {
      switch (t.status) {
        case "aguardando supervisor":
          aguardandoSupervisor++;
          break;
        case "aprovado":
          aprovado++;
          break;
        case "aguardando solicitado":
        case "aguardando solicitante":
          emNegociacao++;
          break;
        case "cancelado":
          cancelado++;
          break;
        default:
          break;
      }
    }

    return {
      aguardandoSupervisor,
      aprovado,
      emNegociacao,
      cancelado,
      todas: trocas.length,
    };
  }, [trocas]);

  const trocasFiltradas = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();

    return trocas.filter((t) => {
      if (activeTab !== "todas" && t.status !== activeTab) {
        return false;
      }

      if (!termo) return true;

      return (
        t.solicitanteNome?.toLowerCase().includes(termo) ||
        t.solicitadoNome?.toLowerCase().includes(termo) ||
        t.escalaNome?.toLowerCase().includes(termo) ||
        t.diretoriaNome?.toLowerCase().includes(termo) ||
        t.mesReferencia?.toLowerCase().includes(termo) ||
        t.tipo?.toLowerCase().includes(termo)
      );
    });
  }, [trocas, activeTab, searchQuery]);

  const handleAvaliarTroca = async (troca, action) => {
    if (!podeAprovarTrocas) {
      toast.error("Ação bloqueada", {
        description:
          "Você precisa da permissão 'aprovar_trocas_wfm' para aprovar ou recusar trocas.",
      });
      return;
    }

    setProcessingId(troca.id);
    try {
      const res = await apiFetch("/api/escalas/aprovar-trocas", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: troca.id, action }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data?.error || "Não foi possível processar a solicitação.");
        return;
      }

      if (data.troca) {
        setTrocas((prev) =>
          prev.map((item) => (item.id === troca.id ? data.troca : item))
        );
      }

      toast.success(
        action === "aprovar" ? "Troca aprovada" : "Solicitação recusada",
        {
          description:
            action === "aprovar"
              ? `Solicitação de ${troca.solicitanteNome} aprovada com sucesso.`
              : `Solicitação de ${troca.solicitanteNome} foi marcada como cancelada.`,
        }
      );
    } catch {
      toast.error("Erro de comunicação ao avaliar solicitação.");
    } finally {
      setProcessingId(null);
    }
  };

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
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Escalas</span>
            <span>&bull;</span>
            <span>Aprovar Trocas</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <ArrowLeftRight className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Aprovação de Trocas (WFM)
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Avalie e aprove solicitações de troca de folga (12x36) e de Home
            Office (5x2) encaminhadas pelas equipes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={loading || refreshing}
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Aviso de permissão */}
      {!loading && !podeAprovarTrocas && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <p>
            Modo somente visualização: você não possui a permissão{" "}
            <code className="font-mono font-semibold">aprovar_trocas_wfm</code>{" "}
            para aprovar ou recusar trocas.
          </p>
        </div>
      )}

      {/* Indicadores */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <Card className="border-amber-500/30 bg-white shadow-sm dark:border-amber-500/25 dark:bg-zinc-950">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Aguardando Supervisor
              </p>
              <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                {contadores.aguardandoSupervisor}
              </p>
            </div>
            <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </CardContent>
        </Card>

        <Card className="border-emerald-500/25 bg-white shadow-sm dark:border-emerald-500/20 dark:bg-zinc-950">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Aprovadas
              </p>
              <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                {contadores.aprovado}
              </p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Entre Colaboradores
              </p>
              <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                {contadores.emNegociacao}
              </p>
            </div>
            <Users className="h-5 w-5 text-sky-600 dark:text-sky-400" />
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Canceladas
              </p>
              <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                {contadores.cancelado}
              </p>
            </div>
            <XCircle className="h-5 w-5 text-zinc-500 dark:text-zinc-400" />
          </CardContent>
        </Card>
      </motion.div>

      {/* Tabela Principal */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800/80 dark:bg-zinc-950">
          <CardHeader className="space-y-4 pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-lg">
                  Solicitações de Troca
                </CardTitle>
                <CardDescription>
                  Apenas solicitações com status &ldquo;Aguardando
                  Supervisor&rdquo; ficam disponíveis para aprovação.
                </CardDescription>
              </div>

              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar colaborador, escala, diretoria..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 text-xs"
                />
              </div>
            </div>

            {/* Abas de Filtro */}
            <div className="flex flex-wrap gap-2">
              {TABS.map((tab) => {
                const count =
                  tab.id === "aguardando supervisor"
                    ? contadores.aguardandoSupervisor
                    : tab.id === "aprovado"
                    ? contadores.aprovado
                    : tab.id === "cancelado"
                    ? contadores.cancelado
                    : contadores.todas;
                const active = activeTab === tab.id;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active
                          ? "bg-white/20 text-white dark:bg-black/20 dark:text-black"
                          : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">
                  Carregando solicitações de troca...
                </span>
              </div>
            ) : trocasFiltradas.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <ArrowLeftRight className="mb-2 h-8 w-8 text-zinc-400" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhuma solicitação encontrada
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Não há solicitações correspondentes ao filtro selecionado.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Colaboradores</TableHead>
                      <TableHead>Escala & Diretoria</TableHead>
                      <TableHead>Datas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Aprovação</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {trocasFiltradas.map((t) => {
                      const aguardandoSupervisor =
                        t.status === "aguardando supervisor";
                      const isBusy = processingId === t.id;

                      return (
                        <TableRow key={t.id}>
                          <TableCell className="align-top text-xs">
                            <div className="space-y-1">
                              <p className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                                {t.solicitanteNome}
                              </p>
                              {t.solicitanteCargo && (
                                <p className="text-zinc-500 dark:text-zinc-400">
                                  {t.solicitanteCargo}
                                </p>
                              )}
                              {t.tipo === "12x36" ? (
                                <p className="text-zinc-600 dark:text-zinc-300">
                                  Troca com:{" "}
                                  <strong>{t.solicitadoNome || "—"}</strong>
                                </p>
                              ) : (
                                <p className="text-sky-700 dark:text-sky-300 font-medium">
                                  Alteração de Home Office
                                </p>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="align-top text-xs">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                                  {t.tipo}
                                </span>
                                {t.mesReferencia && (
                                  <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                                    <CalendarDays className="h-3 w-3" />
                                    {t.mesReferencia}
                                  </span>
                                )}
                              </div>
                              {t.escalaNome && (
                                <p className="font-medium text-zinc-800 dark:text-zinc-200">
                                  {t.escalaNome}
                                </p>
                              )}
                              {t.diretoriaNome && (
                                <p className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                                  <Building className="h-3 w-3" />
                                  {t.diretoriaNome}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="align-top text-xs">
                            {t.tipo === "5x2" ? (
                              <div className="space-y-0.5">
                                <p className="text-zinc-600 dark:text-zinc-400">
                                  HO original:{" "}
                                  <strong className="text-zinc-900 dark:text-zinc-100">
                                    {formatDateBr(t.dataFolgaSolicitante)}
                                  </strong>
                                </p>
                                <p className="text-sky-700 dark:text-sky-300">
                                  Novo HO:{" "}
                                  <strong>
                                    {formatDateBr(t.dataFolgaColega)}
                                  </strong>
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <p className="text-zinc-600 dark:text-zinc-400">
                                  Folga solicitante:{" "}
                                  <strong className="text-zinc-900 dark:text-zinc-100">
                                    {formatDateBr(t.dataFolgaSolicitante)}
                                  </strong>
                                </p>
                                <p className="text-zinc-600 dark:text-zinc-400">
                                  Folga colega:{" "}
                                  <strong className="text-zinc-900 dark:text-zinc-100">
                                    {t.dataFolgaColega
                                      ? formatDateBr(t.dataFolgaColega)
                                      : "A definir"}
                                  </strong>
                                </p>
                              </div>
                            )}
                          </TableCell>

                          <TableCell className="align-top">
                            <span
                              className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${getTrocaStatusBadgeClass(
                                t.status
                              )}`}
                            >
                              {STATUS_TROCA_LABELS[t.status] || t.status}
                            </span>
                          </TableCell>

                          <TableCell className="align-top text-xs text-zinc-600 dark:text-zinc-400">
                            {t.aprovadoPorNome ? (
                              <div>
                                <p className="font-medium text-zinc-800 dark:text-zinc-200">
                                  {t.aprovadoPorNome}
                                </p>
                                <p>{formatDateBr(t.aprovadoEm)}</p>
                              </div>
                            ) : (
                              "—"
                            )}
                          </TableCell>

                          <TableCell className="align-top text-right">
                            {aguardandoSupervisor ? (
                              <div className="inline-flex items-center justify-end gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={!podeAprovarTrocas || isBusy}
                                  onClick={() =>
                                    handleAvaliarTroca(t, "aprovar")
                                  }
                                  title={
                                    !podeAprovarTrocas
                                      ? "Permissão 'aprovar_trocas_wfm' necessária"
                                      : "Aprovar troca"
                                  }
                                  className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  Aprovar
                                </Button>

                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={!podeAprovarTrocas || isBusy}
                                  onClick={() =>
                                    handleAvaliarTroca(t, "recusar")
                                  }
                                  className="border-red-500/30 text-red-600 hover:bg-red-500/10 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/15"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Recusar
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-zinc-400 dark:text-zinc-600">
                                —
                              </span>
                            )}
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
    </div>
  );
}
