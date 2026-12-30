"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ClipboardCheck,
  RefreshCw,
  Loader2,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Search,
  MapPin,
  Cpu,
  User,
  Clock,
  Save,
  X,
  History,
  Check,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Eye,
  ArrowLeft,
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
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const API_ENDPOINT = "/api/inteligencia/telecom/controle/checklists";
const HISTORICO_PAGE_SIZE = 5;

const FILTER_TABS = [
  { id: "todos", label: "Todos" },
  { id: "pendentes", label: "Pendentes" },
  { id: "verificados", label: "Verificados" },
  { id: "anormalidade", label: "Com Anormalidade" },
  { id: "anterior", label: "Anormalidade Anterior" },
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

function formatCountdown(ms) {
  if (!ms || ms <= 0) return "00:00:00";
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export default function ChecklistsPage() {
  const { apiFetch } = useApiAuth();

  const [loading, setLoading] = useState(true);
  const [bloqueado, setBloqueado] = useState(false);
  const [proximoPreenchimentoEm, setProximoPreenchimentoEm] = useState(null);
  const [countdownMs, setCountdownMs] = useState(0);
  const [ultimoChecklist, setUltimoChecklist] = useState(null);
  const [historico, setHistorico] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [sites, setSites] = useState([]);

  const podeVerHistorico = Boolean(minhasPermissoes?.historico_checklist);

  // Sheet de verificação do histórico (permissão historico_checklist)
  const [historicoSheetOpen, setHistoricoSheetOpen] = useState(false);
  const [historicoPage, setHistoricoPage] = useState(1);
  const [selectedChecklist, setSelectedChecklist] = useState(null);
  const [detailFilter, setDetailFilter] = useState("todos");

  // Estado do preenchimento atual por siteId
  const [checklistState, setChecklistState] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState("todos");
  const [submitting, setSubmitting] = useState(false);

  // Modal do site selecionado
  const [modalSite, setModalSite] = useState(null);
  const [modalSemAnormalidades, setModalSemAnormalidades] = useState(true);
  const [modalAnormalidade, setModalAnormalidade] = useState("");

  useEscapeToClose(Boolean(modalSite), () => setModalSite(null));

  const applyApiData = useCallback((data) => {
    setBloqueado(Boolean(data.bloqueado));
    setProximoPreenchimentoEm(data.proximoPreenchimentoEm || null);
    setCountdownMs(Number(data.tempoRestanteMs || 0));
    setUltimoChecklist(data.ultimoChecklist || null);
    setHistorico(data.historico || []);
    setMinhasPermissoes(data.minhasPermissoes || {});

    const sitesList = data.sites || [];
    setSites(sitesList);

    // Inicializa mapa usando o último checklist como base
    const baseSites = data.ultimoChecklist?.sites || {};
    const initialMap = {};
    for (const s of sitesList) {
      const anterior = baseSites[s.id];
      const semAnorm =
        anterior && anterior.semAnormalidades === false ? false : true;
      initialMap[s.id] = {
        semAnormalidades: semAnorm,
        anormalidade:
          !semAnorm && typeof anterior?.anormalidade === "string"
            ? anterior.anormalidade
            : "",
        verificado: false,
      };
    }
    setChecklistState(initialMap);
  }, []);

  const carregarChecklist = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) {
          toast.error("Erro ao carregar checklist", {
            description: data.error || "Não foi possível consultar os dados.",
          });
          return;
        }
        applyApiData(data);
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível consultar o checklist.",
        });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [apiFetch, applyApiData]
  );

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!isMounted) return;
        if (!response.ok) {
          toast.error("Erro ao carregar checklist", {
            description: data.error || "Não foi possível consultar os dados.",
          });
          setLoading(false);
          return;
        }
        applyApiData(data);
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar o checklist.",
          });
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch, applyApiData]);

  // Contador regressivo enquanto bloqueado
  useEffect(() => {
    if (!bloqueado || !proximoPreenchimentoEm) return;

    const targetMs = new Date(proximoPreenchimentoEm).getTime();
    if (!Number.isFinite(targetMs)) return;

    const interval = setInterval(() => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        setCountdownMs(0);
        clearInterval(interval);
        carregarChecklist({ silent: true });
      } else {
        setCountdownMs(diff);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [bloqueado, proximoPreenchimentoEm, carregarChecklist]);

  const handleOpenSiteModal = (site) => {
    const current = checklistState[site.id];
    setModalSite(site);
    // Por padrão ao clicar no site, vem como 'sem anormalidades' = true
    // Se já foi verificado nesta sessão, mantém a seleção feita pelo usuário
    if (current?.verificado) {
      setModalSemAnormalidades(current.semAnormalidades !== false);
      setModalAnormalidade(current.anormalidade || "");
    } else {
      setModalSemAnormalidades(true);
      setModalAnormalidade("");
    }
  };

  const handleConfirmSiteModal = (e) => {
    e.preventDefault();
    if (!modalSite) return;

    if (!modalSemAnormalidades && !modalAnormalidade.trim()) {
      toast.error("Descreva a anormalidade", {
        description:
          "Informe a anormalidade encontrada ou marque como sem anormalidades.",
      });
      return;
    }

    setChecklistState((prev) => ({
      ...prev,
      [modalSite.id]: {
        semAnormalidades: modalSemAnormalidades,
        anormalidade: modalSemAnormalidades ? "" : modalAnormalidade.trim(),
        verificado: true,
      },
    }));

    setModalSite(null);
  };

  const handleSalvarChecklist = async () => {
    if (sites.length === 0) return;

    const pendentes = sites.filter((s) => !checklistState[s.id]?.verificado);
    if (pendentes.length > 0) {
      toast.error("Verificação obrigatória", {
        description: `Abra e confirme todos os sites antes de finalizar. Restam ${pendentes.length} site(s) pendente(s).`,
      });
      return;
    }

    // Valida se algum site marcado com anormalidade ficou sem descrição
    for (const s of sites) {
      const st = checklistState[s.id];
      if (st && st.semAnormalidades === false && !st.anormalidade?.trim()) {
        toast.error("Anormalidade sem descrição", {
          description: `Descreva a anormalidade do site "${s.nome}" antes de salvar.`,
        });
        return;
      }
    }

    setSubmitting(true);
    try {
      const sitesPayload = {};
      for (const s of sites) {
        const st = checklistState[s.id];
        sitesPayload[s.id] = {
          verificado: Boolean(st?.verificado),
          semAnormalidades: st ? st.semAnormalidades !== false : true,
          anormalidade: st?.semAnormalidades === false ? st.anormalidade : "",
        };
      }

      const response = await apiFetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sites: sitesPayload }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error("Erro ao salvar checklist", {
          description: data.error || "Não foi possível salvar o checklist.",
        });
        if (response.status === 429) {
          await carregarChecklist({ silent: true });
        }
        return;
      }

      toast.success("Checklist salvo com sucesso", {
        description:
          "Checklist registrado. O próximo preenchimento será liberado em 6 horas.",
      });

      await carregarChecklist({ silent: true });
    } catch {
      toast.error("Erro de conexão", {
        description: "Falha ao se comunicar com o servidor.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const resumoAtual = useMemo(() => {
    let semAnorm = 0;
    let comAnorm = 0;
    let equipAnorm = 0;
    let verificados = 0;

    for (const s of sites) {
      const st = checklistState[s.id];
      if (st?.verificado) verificados += 1;
      if (st?.semAnormalidades === false) {
        comAnorm += 1;
        equipAnorm += s.qtdEquipamentos || 1;
      } else {
        semAnorm += 1;
      }
    }

    return {
      total: sites.length,
      semAnorm,
      comAnorm,
      equipAnorm,
      verificados,
    };
  }, [sites, checklistState]);

  const sitesFiltrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    const baseSites = ultimoChecklist?.sites || {};

    return sites.filter((s) => {
      const st = checklistState[s.id];
      const anterior = baseSites[s.id];
      const tinhaAnormAnterior = Boolean(
        anterior && anterior.semAnormalidades === false
      );

      if (filterTab === "pendentes" && st?.verificado) {
        return false;
      }
      if (filterTab === "anormalidade" && st?.semAnormalidades !== false) {
        return false;
      }
      if (filterTab === "anterior" && !tinhaAnormAnterior) {
        return false;
      }
      if (filterTab === "verificados" && !st?.verificado) {
        return false;
      }

      if (!termo) return true;
      return (
        s.nome?.toLowerCase().includes(termo) ||
        s.msan?.toLowerCase().includes(termo) ||
        s.armario?.toLowerCase().includes(termo) ||
        s.clienteNome?.toLowerCase().includes(termo) ||
        s.uf?.toLowerCase().includes(termo) ||
        s.endereco?.toLowerCase().includes(termo)
      );
    });
  }, [sites, checklistState, ultimoChecklist, searchQuery, filterTab]);

  const historicoDash = useMemo(() => {
    const total = historico.length;
    if (total === 0) {
      return {
        total: 0,
        mediaSitesAnorm: 0,
        mediaEquipAnorm: 0,
        maxSitesAnorm: 1,
      };
    }
    let sumSites = 0;
    let sumEquip = 0;
    let maxSites = 1;
    for (const h of historico) {
      const sa = Number(h.sitesComAnormalidade || 0);
      const ea = Number(h.equipamentosComAnormalidade || 0);
      sumSites += sa;
      sumEquip += ea;
      if (sa > maxSites) maxSites = sa;
    }
    return {
      total,
      mediaSitesAnorm: Math.round((sumSites / total) * 10) / 10,
      mediaEquipAnorm: Math.round((sumEquip / total) * 10) / 10,
      maxSitesAnorm: maxSites,
    };
  }, [historico]);

  const historicoTotalPages = Math.max(
    1,
    Math.ceil(historico.length / HISTORICO_PAGE_SIZE)
  );
  const safeHistoricoPage = Math.min(historicoPage, historicoTotalPages);
  const historicoPaginado = useMemo(() => {
    const start = (safeHistoricoPage - 1) * HISTORICO_PAGE_SIZE;
    return historico.slice(start, start + HISTORICO_PAGE_SIZE);
  }, [historico, safeHistoricoPage]);

  const selectedChecklistSites = useMemo(() => {
    if (!selectedChecklist?.sites) return [];
    const list = Object.values(selectedChecklist.sites);
    list.sort((a, b) =>
      String(a.siteNome || "").localeCompare(String(b.siteNome || ""), "pt-BR")
    );
    if (detailFilter === "anormalidade") {
      return list.filter((s) => s.semAnormalidades === false);
    }
    if (detailFilter === "resolvidos") {
      return list.filter((s) => s.resolvidoEmRelacaoAoAnterior === true);
    }
    return list;
  }, [selectedChecklist, detailFilter]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-checklists-header"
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
            <span>Controle</span>
            <span>&bull;</span>
            <span>Checklists</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            Checklist de Sites (6h)
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Verificação periódica de anormalidades por site com base no último
            checklist preenchido e janela de 6 horas.
          </p>
        </div>

        <div
          data-tour="telecom-checklists-actions"
          className="flex items-center gap-2.5"
        >
          <Button
            type="button"
            variant="outline"
            disabled={!podeVerHistorico}
            onClick={() => {
              if (!podeVerHistorico) return;
              setSelectedChecklist(null);
              setHistoricoPage(1);
              setHistoricoSheetOpen(true);
            }}
            title={
              !podeVerHistorico
                ? "Requer permissão historico_checklist"
                : "Abrir histórico e dashboard dos últimos 20 checklists"
            }
            className={cn(
              !podeVerHistorico &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            Histórico &amp; Dash
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => carregarChecklist()}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>

          {!loading && !bloqueado && (
            <Button
              type="button"
              disabled={
                submitting ||
                sites.length === 0 ||
                resumoAtual.verificados < resumoAtual.total
              }
              onClick={handleSalvarChecklist}
              title={
                resumoAtual.verificados < resumoAtual.total
                  ? `Verifique todos os sites (${resumoAtual.verificados}/${resumoAtual.total})`
                  : "Finalizar e salvar checklist"
              }
              className={cn(
                "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500",
                resumoAtual.verificados < resumoAtual.total &&
                  "opacity-60 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
              )}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Finalizar ({resumoAtual.verificados}/{resumoAtual.total})
            </Button>
          )}
        </div>
      </motion.div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-zinc-500 dark:text-zinc-400 gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
          <span className="text-xs">Verificando disponibilidade do checklist...</span>
        </div>
      ) : bloqueado ? (
        /* Trava de 6 horas ativa */
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          <Card
            data-tour="telecom-checklists-lock"
            className="border-blue-500/30 bg-blue-500/5 dark:bg-blue-950/20"
          >
            <CardContent className="p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
                  <Lock className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <span className="inline-flex items-center rounded-full bg-blue-500/10 border border-blue-500/20 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                    Trava de 6 horas ativa
                  </span>
                  <h2 className="text-xl font-bold text-zinc-950 dark:text-zinc-50">
                    Checklist já preenchido neste ciclo
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Preenchido por{" "}
                    <strong>{ultimoChecklist?.preenchidoPor || "—"}</strong> em{" "}
                    <strong>
                      {formatDataHora(ultimoChecklist?.preenchidoEm)}
                    </strong>
                    .
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Próxima liberação em:{" "}
                    <strong>{formatDataHora(proximoPreenchimentoEm)}</strong>
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-start md:items-end gap-1 rounded-xl border border-blue-500/20 bg-white dark:bg-zinc-950 px-5 py-4 shrink-0">
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-blue-500" />
                  Tempo restante
                </span>
                <span className="font-mono text-2xl font-bold text-blue-600 dark:text-blue-400">
                  {formatCountdown(countdownMs)}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Resumo do último checklist + Histórico (apenas com historico_checklist) */}
          {podeVerHistorico && (
            <Card
              data-tour="telecom-checklists-history"
              className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
            >
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Histórico Recente de Checklists (Últimos 20)
                  </h3>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedChecklist(null);
                    setHistoricoSheetOpen(true);
                  }}
                  className="h-8 text-xs"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-blue-500" />
                  Abrir Dashboard
                </Button>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                      <TableRow>
                        <TableHead>Data / Hora</TableHead>
                        <TableHead>Preenchido por</TableHead>
                        <TableHead className="text-center">Total Sites</TableHead>
                        <TableHead className="text-center">
                          Sites c/ Anormalidade
                        </TableHead>
                        <TableHead className="text-center">
                          Equipamentos c/ Anormalidade
                        </TableHead>
                        <TableHead className="text-right">Verificar</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {historicoPaginado.map((item) => (
                        <TableRow
                          key={item.id}
                          onClick={() => {
                            setSelectedChecklist(item);
                            setDetailFilter("todos");
                            setHistoricoSheetOpen(true);
                          }}
                          className="cursor-pointer hover:bg-blue-50/50 dark:hover:bg-blue-950/20"
                        >
                          <TableCell className="text-xs font-medium">
                            {formatDataHora(item.preenchidoEm)}
                          </TableCell>
                          <TableCell className="text-xs text-zinc-600 dark:text-zinc-400">
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5" />
                              {item.preenchidoPor || "—"}
                            </span>
                          </TableCell>
                          <TableCell className="text-center text-xs font-semibold">
                            {item.totalSites}
                          </TableCell>
                          <TableCell className="text-center">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                item.sitesComAnormalidade > 0
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              )}
                            >
                              {item.sitesComAnormalidade}
                            </span>
                          </TableCell>
                          <TableCell className="text-center">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                item.equipamentosComAnormalidade > 0
                                  ? "bg-red-500/10 text-red-600 dark:text-red-400"
                                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              )}
                            >
                              {item.equipamentosComAnormalidade}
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
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {historico.length > HISTORICO_PAGE_SIZE && (
                  <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
                    <span>
                      Página <strong>{safeHistoricoPage}</strong> de{" "}
                      <strong>{historicoTotalPages}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={safeHistoricoPage <= 1}
                        onClick={() =>
                          setHistoricoPage((p) => Math.max(1, p - 1))
                        }
                        className="h-8 text-xs"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Anterior
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={safeHistoricoPage >= historicoTotalPages}
                        onClick={() =>
                          setHistoricoPage((p) =>
                            Math.min(historicoTotalPages, p + 1)
                          )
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
          )}
        </motion.div>
      ) : (
        /* Modo de Preenchimento Liberado */
        <>
          {/* KPIs do Preenchimento */}
          <motion.div
            data-tour="telecom-checklists-kpis"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.03 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Sites no Checklist
                  </p>
                  <p className="text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-1">
                    {resumoAtual.total}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {resumoAtual.verificados} verificado(s) agora
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Sem Anormalidades
                  </p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {resumoAtual.semAnorm}
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Sites c/ Anormalidade
                  </p>
                  <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                    {resumoAtual.comAnorm}
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Equipamentos c/ Anormalidade
                  </p>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                    {resumoAtual.equipAnorm}
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
                  <Cpu className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* Info do último checklist como base */}
          {ultimoChecklist && (
            <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                Base carregada do último checklist preenchido por{" "}
                <strong>{ultimoChecklist.preenchidoPor || "—"}</strong> em{" "}
                <strong>{formatDataHora(ultimoChecklist.preenchidoEm)}</strong>.
              </span>
              <span className="text-blue-600 dark:text-blue-400 font-medium">
                Clique em cada site para confirmar ou registrar anormalidades.
              </span>
            </div>
          )}

          {/* Lista de Sites para Checklist */}
          <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
            <CardHeader data-tour="telecom-checklists-filters" className="pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="inline-flex flex-wrap rounded-lg border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
                  {FILTER_TABS.map((tab) => {
                    const active = filterTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterTab(tab.id)}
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
                    placeholder="Buscar site, MSAN, armário, cliente, UF..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent data-tour="telecom-checklists-sites" className="pt-0">
              {sitesFiltrados.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                  <ClipboardCheck className="h-8 w-8 text-blue-500/70 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhum site encontrado
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sitesFiltrados.map((site) => {
                    const st = checklistState[site.id] || {
                      semAnormalidades: true,
                      anormalidade: "",
                      verificado: false,
                    };
                    const anterior = ultimoChecklist?.sites?.[site.id];
                    const tinhaAnormAnterior = Boolean(
                      anterior && anterior.semAnormalidades === false
                    );

                    return (
                      <button
                        key={site.id}
                        type="button"
                        onClick={() => handleOpenSiteModal(site)}
                        className={cn(
                          "text-left rounded-xl border p-4 transition-all cursor-pointer space-y-2.5",
                          !st.semAnormalidades
                            ? "border-amber-500/40 bg-amber-500/5 hover:border-amber-500"
                            : st.verificado
                            ? "border-emerald-500/40 bg-emerald-500/5 hover:border-emerald-500"
                            : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/40 hover:border-blue-500/50"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 truncate">
                              {site.nome}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {site.clienteNome || "Sem cliente"} &bull;{" "}
                              <span className="font-mono text-blue-600 dark:text-blue-400">
                                {site.msan || "—"}
                              </span>
                            </p>
                          </div>

                          {site.uf && (
                            <span className="inline-flex items-center gap-1 rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 dark:text-zinc-300 shrink-0">
                              <MapPin className="h-2.5 w-2.5 text-blue-500" />
                              {site.uf}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!st.verificado ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              <Clock className="h-3 w-3" />
                              Pendente de verificação
                            </span>
                          ) : (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                                st.semAnormalidades
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              )}
                            >
                              {st.semAnormalidades ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" />
                                  Sem anormalidades
                                </>
                              ) : (
                                <>
                                  <AlertTriangle className="h-3 w-3" />
                                  Com anormalidade
                                </>
                              )}
                            </span>
                          )}

                          {tinhaAnormAnterior && !st.verificado && (
                            <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              Anormalidade anterior
                            </span>
                          )}

                          {tinhaAnormAnterior && st.verificado && st.semAnormalidades && (
                            <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              Resolvido
                            </span>
                          )}
                        </div>

                        {!st.semAnormalidades && st.anormalidade && (
                          <p className="text-xs text-amber-700 dark:text-amber-300 line-clamp-2 bg-amber-500/10 rounded-md px-2.5 py-1.5">
                            {st.anormalidade}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Modal de Verificação do Site no Checklist */}
      <AnimatePresence>
        {modalSite && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalSite(null)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-lg rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 overflow-hidden"
            >
              <form onSubmit={handleConfirmSiteModal}>
                <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Verificação do Site
                    </span>
                    <h2 className="text-lg font-bold">{modalSite.nome}</h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      MSAN: <strong>{modalSite.msan || "—"}</strong> &bull;
                      Equipamentos: <strong>{modalSite.qtdEquipamentos}</strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setModalSite(null)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-6 space-y-4">
                  {/* Referência do último checklist se havia anormalidade */}
                  {ultimoChecklist?.sites?.[modalSite.id]?.semAnormalidades ===
                    false && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-1">
                      <p className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Anormalidade registrada no último checklist:
                      </p>
                      <p className="text-amber-800 dark:text-amber-200">
                        {ultimoChecklist.sites[modalSite.id].anormalidade}
                      </p>
                    </div>
                  )}

                  {/* Checkbox / Toggle Sem Anormalidades (marcado por padrão) */}
                  <button
                    type="button"
                    onClick={() => setModalSemAnormalidades((v) => !v)}
                    className={cn(
                      "w-full flex items-center justify-between rounded-xl border px-4 py-3.5 text-sm font-semibold transition-colors cursor-pointer",
                      modalSemAnormalidades
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      {modalSemAnormalidades ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 text-amber-500" />
                      )}
                      Sem anormalidades
                    </span>

                    <span
                      className={cn(
                        "h-5 w-5 rounded border flex items-center justify-center",
                        modalSemAnormalidades
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : "border-zinc-400 dark:border-zinc-600"
                      )}
                    >
                      {modalSemAnormalidades && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>

                  {!modalSemAnormalidades && (
                    <div className="space-y-1.5">
                      <Label htmlFor="checklist-anormalidade">
                        Descreva a anormalidade encontrada *
                      </Label>
                      <textarea
                        id="checklist-anormalidade"
                        rows={4}
                        value={modalAnormalidade}
                        onChange={(e) => setModalAnormalidade(e.target.value)}
                        placeholder="Descreva detalhadamente o problema ou anormalidade identificada neste site..."
                        className="w-full rounded-md border border-zinc-200 bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500 dark:border-zinc-800"
                        required
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setModalSite(null)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    className="bg-blue-600 text-white hover:bg-blue-700"
                  >
                    Confirmar Site
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Sheet de Verificação do Histórico & Dashboard (permissão historico_checklist) */}
      <Sheet open={historicoSheetOpen} onOpenChange={setHistoricoSheetOpen}>
        <SheetContent onClose={() => setHistoricoSheetOpen(false)}>
          <div className="flex flex-col h-full">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <History className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                {selectedChecklist
                  ? `Checklist de ${formatDataHora(
                      selectedChecklist.preenchidoEm
                    )}`
                  : "Histórico & Dashboard de Checklists"}
              </SheetTitle>
              <SheetDescription>
                {selectedChecklist
                  ? `Preenchido por ${
                      selectedChecklist.preenchidoPor || "—"
                    } • ${selectedChecklist.totalSites} site(s)`
                  : "Acompanhamento dos últimos 20 checklists preenchidos e detalhamento por site."}
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
              {selectedChecklist ? (
                /* Detalhamento do Checklist Selecionado */
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedChecklist(null)}
                      className="h-8 text-xs"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Voltar à lista
                    </Button>

                    <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
                      {[
                        { id: "todos", label: "Todos" },
                        { id: "anormalidade", label: "Com Anormalidade" },
                        { id: "resolvidos", label: "Resolvidos" },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDetailFilter(tab.id)}
                          className={cn(
                            "px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer",
                            detailFilter === tab.id
                              ? "bg-blue-600 text-white"
                              : "text-zinc-600 dark:text-zinc-400"
                          )}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
                      <p className="text-[11px] text-zinc-500">Total Sites</p>
                      <p className="text-lg font-bold">
                        {selectedChecklist.totalSites}
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Sites c/ Anorm.
                      </p>
                      <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
                        {selectedChecklist.sitesComAnormalidade}
                      </p>
                    </div>
                    <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-3">
                      <p className="text-[11px] text-red-600 dark:text-red-400">
                        Equip. c/ Anorm.
                      </p>
                      <p className="text-lg font-bold text-red-600 dark:text-red-400">
                        {selectedChecklist.equipamentosComAnormalidade}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {selectedChecklistSites.length === 0 ? (
                      <p className="text-xs text-center text-zinc-500 py-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                        Nenhum site neste filtro.
                      </p>
                    ) : (
                      selectedChecklistSites.map((s) => (
                        <div
                          key={s.siteId}
                          className={cn(
                            "rounded-xl border p-3 text-xs space-y-1.5",
                            s.semAnormalidades === false
                              ? "border-amber-500/30 bg-amber-500/5"
                              : "border-zinc-200 dark:border-zinc-800"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold text-sm text-zinc-950 dark:text-zinc-50">
                                {s.siteNome}
                              </span>
                              <span className="ml-2 font-mono text-blue-600 dark:text-blue-400">
                                {s.msan || "—"}
                              </span>
                              {s.uf && (
                                <span className="ml-2 rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold">
                                  {s.uf}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {s.resolvidoEmRelacaoAoAnterior && (
                                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                  Resolvido
                                </span>
                              )}
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                  s.semAnormalidades !== false
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                    : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                )}
                              >
                                {s.semAnormalidades !== false
                                  ? "Normal"
                                  : "Anormalidade"}
                              </span>
                            </div>
                          </div>

                          {s.semAnormalidades === false && s.anormalidade && (
                            <p className="text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded px-2.5 py-1.5">
                              {s.anormalidade}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                /* Dashboard Simples + Lista Paginada dos Últimos 20 */
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
                      <p className="text-[11px] text-zinc-500">
                        Checklists (Últimos 20)
                      </p>
                      <p className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                        {historicoDash.total}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
                      <p className="text-[11px] text-zinc-500">
                        Média Sites c/ Anorm.
                      </p>
                      <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                        {historicoDash.mediaSitesAnorm}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
                      <p className="text-[11px] text-zinc-500">
                        Média Equip. c/ Anorm.
                      </p>
                      <p className="text-xl font-bold text-red-600 dark:text-red-400 mt-0.5">
                        {historicoDash.mediaEquipAnorm}
                      </p>
                    </div>
                  </div>

                  {/* Mini Gráfico dos Últimos 20 Checklists */}
                  {historico.length > 0 && (
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                      <p className="text-xs font-semibold flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200">
                        <BarChart3 className="h-3.5 w-3.5 text-blue-500" />
                        Sites com anormalidade por checklist
                      </p>
                      <div className="flex items-end gap-1.5 h-24 pt-2 border-b border-zinc-200/70 dark:border-zinc-800/70">
                        {historico
                          .slice()
                          .reverse()
                          .map((h) => {
                            const pct = Math.round(
                              ((h.sitesComAnormalidade || 0) /
                                historicoDash.maxSitesAnorm) *
                                100
                            );
                            return (
                              <button
                                key={h.id}
                                type="button"
                                onClick={() => {
                                  setSelectedChecklist(h);
                                  setDetailFilter("todos");
                                }}
                                title={`${formatDataHora(
                                  h.preenchidoEm
                                )}: ${h.sitesComAnormalidade} site(s) c/ anormalidade`}
                                className="flex-1 h-full flex items-end cursor-pointer group"
                              >
                                <div
                                  style={{
                                    height:
                                      h.sitesComAnormalidade > 0
                                        ? `${Math.max(12, pct)}%`
                                        : "4px",
                                  }}
                                  className={cn(
                                    "w-full rounded-t-xs transition-opacity group-hover:opacity-80",
                                    h.sitesComAnormalidade > 0
                                      ? "bg-amber-500"
                                      : "bg-emerald-500/60"
                                  )}
                                />
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* Lista Paginada */}
                  <div className="space-y-2">
                    {historicoPaginado.length === 0 ? (
                      <p className="text-xs text-center text-zinc-500 py-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                        Nenhum checklist preenchido ainda.
                      </p>
                    ) : (
                      historicoPaginado.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedChecklist(item);
                            setDetailFilter("todos");
                          }}
                          className="w-full text-left rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 hover:border-blue-500/50 transition-colors cursor-pointer flex items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                              {formatDataHora(item.preenchidoEm)}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              Por: <strong>{item.preenchidoPor || "—"}</strong>{" "}
                              &bull; {item.totalSites} site(s)
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                item.sitesComAnormalidade > 0
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              )}
                            >
                              {item.sitesComAnormalidade} anorm.
                            </span>
                            <Eye className="h-4 w-4 text-blue-500" />
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  {historico.length > HISTORICO_PAGE_SIZE && (
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 text-xs text-zinc-500">
                      <span>
                        Página <strong>{safeHistoricoPage}</strong> de{" "}
                        <strong>{historicoTotalPages}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={safeHistoricoPage <= 1}
                          onClick={() =>
                            setHistoricoPage((p) => Math.max(1, p - 1))
                          }
                          className="h-8 text-xs"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          Anterior
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={safeHistoricoPage >= historicoTotalPages}
                          onClick={() =>
                            setHistoricoPage((p) =>
                              Math.min(historicoTotalPages, p + 1)
                            )
                          }
                          className="h-8 text-xs"
                        >
                          Próxima
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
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
