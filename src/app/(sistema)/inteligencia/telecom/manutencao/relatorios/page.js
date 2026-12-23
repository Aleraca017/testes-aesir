"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  FileText,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Clock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Activity,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/inteligencia/telecom/manutencao/relatorios";
const PAGE_SIZE = 10;

const STATUS_TABS = [
  { id: "todos", label: "Todos" },
  { id: "Pendente", label: "Pendente (Campo)" },
  { id: "campoPreenchido", label: "Campo Preenchido" },
  { id: "Concluido", label: "Concluídos" },
];

function formatDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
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

function getStatusBadge(status) {
  if (status === "Concluido") {
    return {
      label: "Concluído",
      cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      icon: CheckCircle2,
    };
  }
  if (status === "campoPreenchido") {
    return {
      label: "Campo Preenchido",
      cls: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
      icon: ClipboardCheck,
    };
  }
  return {
    label: "Pendente",
    cls: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    icon: Clock,
  };
}

export default function RelatoriosManutencaoListPage() {
  const router = useRouter();
  const { apiFetch } = useApiAuth();

  const [relatorios, setRelatorios] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState("todos");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const carregarRelatorios = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao carregar relatórios", {
          description: data.error || "Não foi possível consultar os registros.",
        });
        return;
      }
      setRelatorios(data.relatorios || []);
      setDashboard(data.dashboard || null);
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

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
          setRelatorios(data.relatorios || []);
          setDashboard(data.dashboard || null);
        } else {
          toast.error("Erro ao carregar relatórios");
        }
      } catch {
        if (isMounted) toast.error("Falha de conexão");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  const filtrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    return relatorios.filter((r) => {
      if (statusTab !== "todos" && r.status !== statusTab) return false;
      if (!termo) return true;
      const db = r.dadosBasicos || {};
      return (
        r.clienteNome?.toLowerCase().includes(termo) ||
        db.siteNome?.toLowerCase().includes(termo) ||
        db.codigoMsan?.toLowerCase().includes(termo) ||
        db.prestadorNome?.toLowerCase().includes(termo) ||
        db.tipoServico?.toLowerCase().includes(termo) ||
        db.caUtilizado?.toLowerCase().includes(termo)
      );
    });
  }, [relatorios, statusTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginados = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtrados.slice(start, start + PAGE_SIZE);
  }, [filtrados, safePage]);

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
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            <span>Inteligência</span>
            <span>&bull;</span>
            <span>Telecom</span>
            <span>&bull;</span>
            <span>Manutenção</span>
            <span>&bull;</span>
            <span>Relatórios</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <FileText className="h-5 w-5" />
            </span>
            Relatórios de Manutenção
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Abertura de relatórios para técnicos de campo, conferência de fotos
            e finalização interna.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={carregarRelatorios}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>

          <Link href="/inteligencia/telecom/manutencao/configuracao">
            <Button type="button" variant="outline">
              <SlidersHorizontal className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Configurar Formulário
            </Button>
          </Link>

          <Link href="/inteligencia/telecom/manutencao/relatorios/novo">
            <Button
              type="button"
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Novo Relatório
            </Button>
          </Link>
        </div>
      </motion.div>

      {/* Dashboard Sites x Relatórios (Janela de 60 dias) */}
      {dashboard && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.04 }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-zinc-500">
                      Média de Saúde (60 dias)
                    </p>
                    <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                      {dashboard.mediaSaude}%
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Activity className="h-5 w-5" />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${dashboard.mediaSaude}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    {dashboard.sitesEmDia} de {dashboard.totalSites} sites com
                    relatório em até 60d ({dashboard.coberturaPercentual}%)
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-500">
                    Sites Saudáveis (&gt; 15d)
                  </p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {dashboard.saudaveis}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Dentro da janela ideal
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-amber-500/30 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Alerta Amarelo (7 a 15d)
                  </p>
                  <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                    {dashboard.alertaAmarelo}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Próximos do vencimento
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-red-500/30 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    Alerta Vermelho (&lt; 7d / Venc.)
                  </p>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                    {dashboard.alertaVermelho + dashboard.vencidosOuSem}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {dashboard.alertaVermelho} vencendo &bull;{" "}
                    {dashboard.vencidosOuSem} vencidos/sem rel.
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          {Array.isArray(dashboard.sitesAtencao) &&
            dashboard.sitesAtencao.length > 0 && (
              <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold">
                      Sites Próximos do Vencimento ou Críticos
                    </h2>
                    <p className="text-[11px] text-zinc-500">
                      Amarelo: 7 a 15 dias restantes &bull; Vermelho: menos de 7
                      dias ou sem relatório nos últimos 60 dias.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-zinc-500">
                    {dashboard.sitesAtencao.length}{" "}
                    {dashboard.sitesAtencao.length === 1 ? "site" : "sites"}
                  </span>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-60 overflow-y-auto pr-1">
                    {dashboard.sitesAtencao.map((s) => {
                      const isAmarelo = s.nivel === "amarelo";
                      return (
                        <div
                          key={s.siteId}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs",
                            isAmarelo
                              ? "border-amber-500/30 bg-amber-500/5"
                              : "border-red-500/30 bg-red-500/5"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate text-zinc-950 dark:text-zinc-50">
                              {s.siteNome}
                            </p>
                            <p className="text-[11px] text-zinc-500 font-mono truncate">
                              {s.msan || "Sem MSAN"}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold",
                              isAmarelo
                                ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300"
                            )}
                          >
                            {s.diasRestantes < 0
                              ? "Vencido"
                              : `${s.diasRestantes}d`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
        </motion.div>
      )}

      <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="inline-flex flex-wrap rounded-lg border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
              {STATUS_TABS.map((tab) => {
                const active = statusTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusTab(tab.id);
                      setCurrentPage(1);
                    }}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer",
                      active
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <Input
                type="search"
                placeholder="Buscar por cliente, site, MSAN, prestador, serviço..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-zinc-500 gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
              <span className="text-xs">Carregando relatórios...</span>
            </div>
          ) : filtrados.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
              <FileText className="h-8 w-8 text-blue-500/70 mb-2" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Nenhum relatório encontrado
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Clique em &ldquo;Novo Relatório&rdquo; para criar uma solicitação
                de preenchimento em campo.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
              <Table>
                <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                  <TableRow>
                    <TableHead>Criado em</TableHead>
                    <TableHead>Site / MSAN</TableHead>
                    <TableHead>Prestador</TableHead>
                    <TableHead>Serviço / Gabinete</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-right">Abrir</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginados.map((r) => {
                    const db = r.dadosBasicos || {};
                    const badge = getStatusBadge(r.status);
                    const BadgeIcon = badge.icon;
                    return (
                      <TableRow
                        key={r.id}
                        onClick={() =>
                          router.push(
                            `/inteligencia/telecom/manutencao/relatorios/${r.id}`
                          )
                        }
                        className="cursor-pointer hover:bg-blue-50/50 dark:hover:bg-blue-950/20"
                      >
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDataHora(r.criadoEm)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-semibold text-zinc-950 dark:text-zinc-50">
                            {db.siteNome || "—"}
                          </p>
                          <p className="font-mono text-blue-600 dark:text-blue-400">
                            {db.codigoMsan || "—"}
                          </p>
                          {r.clienteNome && (
                            <p className="text-[11px] text-zinc-500">
                              {r.clienteNome}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {db.prestadorNome || "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-medium text-zinc-800 dark:text-zinc-200">
                            {db.tipoServico || "—"}
                          </p>
                          <p className="text-zinc-500">
                            {db.tipoGabinete || "—"}
                          </p>
                        </TableCell>
                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                              badge.cls
                            )}
                          >
                            <BadgeIcon className="h-3 w-3" />
                            {badge.label}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-blue-600 dark:text-blue-400"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {!loading && filtrados.length > PAGE_SIZE && (
            <div className="mt-4 flex items-center justify-between border-t border-zinc-200/70 pt-4 text-xs text-zinc-500 dark:border-zinc-800/70">
              <span>
                Página <strong>{safePage}</strong> de <strong>{totalPages}</strong>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-8 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="h-8 text-xs"
                >
                  Próxima
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
