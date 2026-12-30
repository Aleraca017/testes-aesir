"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Smile,
  Package,
  Globe,
  Building2,
  Layers,
  RefreshCw,
  Loader2,
  ShieldAlert,
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  Minus,
  FileText,
  ShoppingBag,
  DollarSign,
  TrendingDown,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

import {
  DashboardsFilters,
  computeDateRangeForDays,
} from "@/components/webmonitoramento/dashboards/dashboards-filters";
import { SentimentoKeywordsCard } from "@/components/webmonitoramento/dashboards/sentimento-keywords-card";
import { PrincipaisFontesCard } from "@/components/webmonitoramento/dashboards/principais-fontes-card";
import { CidadesInteresseCard } from "@/components/webmonitoramento/dashboards/cidades-interesse-card";
import { EvolucaoMarcaCard } from "@/components/webmonitoramento/dashboards/evolucao-marca-card";
import { EvolucaoSentimentoCard } from "@/components/webmonitoramento/dashboards/evolucao-sentimento-card";
import { EvolucaoAssuntoCard } from "@/components/webmonitoramento/dashboards/evolucao-assunto-card";
import { EvolucaoHoraCard } from "@/components/webmonitoramento/dashboards/evolucao-hora-card";
import { DrilldownSheet } from "@/components/webmonitoramento/dashboards/drilldown-sheet";

const API_ENDPOINT = "/api/webmonitoramento/dashboards";

const MODULOS_METADATA = {
  monitoramentoWebSentimento: {
    id: "monitoramentoWebSentimento",
    nome: "Sentimento",
    nomeCompleto: "Monitoramento Web — Sentimento",
    icon: Smile,
    iconClass: "text-emerald-600 dark:text-emerald-400",
  },
  monitoramentoWebCargas: {
    id: "monitoramentoWebCargas",
    nome: "Cargas",
    nomeCompleto: "Monitoramento Web — Cargas",
    icon: Package,
    iconClass: "text-amber-600 dark:text-amber-400",
  },
  monitoramentoWebRedesSociais: {
    id: "monitoramentoWebRedesSociais",
    nome: "Redes Sociais",
    nomeCompleto: "Monitoramento Web — Redes Sociais",
    icon: Globe,
    iconClass: "text-sky-600 dark:text-sky-400",
  },
  monitoramentoWebMarketplace: {
    id: "monitoramentoWebMarketplace",
    nome: "Marketplaces",
    nomeCompleto: "Monitoramento Web — Marketplaces",
    icon: ShoppingBag,
    iconClass: "text-violet-600 dark:text-violet-400",
  },
};

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const EMPTY_FILTERS = {
  sentimento: "",
  fonte: "",
  uf: "",
  marca: "",
  classificacao: "",
};

const UF_NAME_MAP = new Map(BRASIL_UFS.map((u) => [u.sigla, u.nome]));

export default function WebmonitoramentoDashboardsPage() {
  const { apiFetch } = useApiAuth();

  const initialDates = useMemo(() => computeDateRangeForDays(7), []);

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState("");

  const [usuario, setUsuario] = useState(null);
  const [clientesDisponiveis, setClientesDisponiveis] = useState([]);
  const [selectedClienteId, setSelectedClienteId] = useState("");
  const [clienteAtual, setClienteAtual] = useState(null);
  const [moduloAtivo, setModuloAtivo] = useState("");
  const [moduloConfig, setModuloConfig] = useState(null);

  const [presetId, setPresetId] = useState("7d");
  const [draftDe, setDraftDe] = useState(initialDates.de);
  const [draftAte, setDraftAte] = useState(initialDates.ate);
  const [appliedDe, setAppliedDe] = useState(initialDates.de);
  const [appliedAte, setAppliedAte] = useState(initialDates.ate);
  const [periodoMs, setPeriodoMs] = useState({ startMs: 0, endMs: 0 });
  const [serverNowMs, setServerNowMs] = useState(0);

  const [rawItems, setRawItems] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [drilldown, setDrilldown] = useState(null);

  const applyApiResponse = useCallback((data) => {
    if (data?.usuario) setUsuario(data.usuario);
    if (Array.isArray(data?.clientesDisponiveis)) {
      setClientesDisponiveis(data.clientesDisponiveis);
    }

    setClienteAtual(data?.cliente || null);
    setModuloAtivo(data?.moduloAtivo || "");
    setModuloConfig(data?.moduloConfig || null);
    setRawItems(Array.isArray(data?.items) ? data.items : []);
    if (data?.serverNowMs) setServerNowMs(data.serverNowMs);

    if (data?.periodo) {
      setAppliedDe(data.periodo.de || "");
      setAppliedAte(data.periodo.ate || "");
      setDraftDe(data.periodo.de || "");
      setDraftAte(data.periodo.ate || "");
      setPeriodoMs({
        startMs: data.periodo.startMs || 0,
        endMs: data.periodo.endMs || 0,
      });
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const params = new URLSearchParams({
          de: initialDates.de,
          ate: initialDates.ate,
        });
        const response = await apiFetch(`${API_ENDPOINT}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!isMounted) return;

        if (response.status === 403) {
          setAccessDeniedMessage(
            data?.error ||
              "Você não possui permissão para visualizar as dashboards."
          );
          return;
        }

        if (!response.ok) {
          toast.error("Erro ao carregar dashboards", {
            description:
              data?.error || "Não foi possível carregar os dados iniciais.",
          });
          return;
        }

        if (data?.cliente?.id) {
          setSelectedClienteId(data.cliente.id);
        }
        applyApiResponse(data);
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível conectar ao servidor.",
          });
        }
      } finally {
        if (isMounted) setLoadingInitial(false);
      }
    }

    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch, applyApiResponse, initialDates]);

  const fetchDashboardData = useCallback(
    async ({ clienteId, modulo, de, ate, onlyData = true }) => {
      if (usuario?.isInterno && !clienteId) {
        setClienteAtual(null);
        setModuloAtivo("");
        setModuloConfig(null);
        setRawItems([]);
        return;
      }

      setLoadingData(true);
      try {
        const params = new URLSearchParams();
        if (clienteId) params.set("clienteId", clienteId);
        if (modulo) params.set("modulo", modulo);
        if (de) params.set("de", de);
        if (ate) params.set("ate", ate);
        if (onlyData) params.set("onlyData", "1");

        const response = await apiFetch(`${API_ENDPOINT}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao atualizar dashboards", {
            description:
              data?.error || "Não foi possível consultar os registros.",
          });
          return;
        }

        applyApiResponse(data);
      } catch {
        toast.error("Falha de conexão", {
          description: "Erro ao buscar os dados das dashboards.",
        });
      } finally {
        setLoadingData(false);
      }
    },
    [apiFetch, applyApiResponse, usuario?.isInterno]
  );

  const handleSelectCliente = (nextClienteId) => {
    if (nextClienteId === selectedClienteId) return;
    setSelectedClienteId(nextClienteId);
    setFilters(EMPTY_FILTERS);
    fetchDashboardData({
      clienteId: nextClienteId,
      modulo: "",
      de: appliedDe,
      ate: appliedAte,
      onlyData: true,
    });
  };

  const handleSelectModulo = (nextModulo) => {
    if (!nextModulo || nextModulo === moduloAtivo) return;
    setModuloAtivo(nextModulo);
    setFilters(EMPTY_FILTERS);
    fetchDashboardData({
      clienteId: clienteAtual?.id || selectedClienteId,
      modulo: nextModulo,
      de: appliedDe,
      ate: appliedAte,
      onlyData: true,
    });
  };

  const handleSelectPreset = (preset) => {
    setPresetId(preset.id);
    if (!preset.days) return;

    const range = computeDateRangeForDays(preset.days);
    setDraftDe(range.de);
    setDraftAte(range.ate);

    if (clienteAtual?.id || !usuario?.isInterno) {
      fetchDashboardData({
        clienteId: clienteAtual?.id || selectedClienteId,
        modulo: moduloAtivo,
        de: range.de,
        ate: range.ate,
        onlyData: true,
      });
    } else {
      setAppliedDe(range.de);
      setAppliedAte(range.ate);
    }
  };

  const handleDraftDeChange = (val) => {
    setPresetId("custom");
    setDraftDe(val);
  };

  const handleDraftAteChange = (val) => {
    setPresetId("custom");
    setDraftAte(val);
  };

  const handleApplyCustomDates = () => {
    if (!draftDe || !draftAte) return;
    if (draftDe > draftAte) {
      toast.warning("Intervalo inválido", {
        description: "A data inicial não pode ser maior que a data final.",
      });
      return;
    }

    if (clienteAtual?.id || !usuario?.isInterno) {
      fetchDashboardData({
        clienteId: clienteAtual?.id || selectedClienteId,
        modulo: moduloAtivo,
        de: draftDe,
        ate: draftAte,
        onlyData: true,
      });
    } else {
      setAppliedDe(draftDe);
      setAppliedAte(draftAte);
    }
  };

  const handleReload = () => {
    fetchDashboardData({
      clienteId: clienteAtual?.id || selectedClienteId,
      modulo: moduloAtivo,
      de: appliedDe,
      ate: appliedAte,
      onlyData: false,
    });
  };

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value || "" }));
  };

  const handleClearFilters = () => {
    setFilters(EMPTY_FILTERS);
  };

  const modulosAtivos = useMemo(
    () =>
      Array.isArray(clienteAtual?.modulosAtivos)
        ? clienteAtual.modulosAtivos
        : [],
    [clienteAtual]
  );

  const clienteOptions = useMemo(() => {
    return clientesDisponiveis.map((cli) => {
      const nomes = (cli.modulosAtivos || [])
        .map((m) => MODULOS_METADATA[m]?.nome || m)
        .join(", ");
      return {
        value: cli.id,
        label: cli.nome,
        color: cli.corSistema || "#3b82f6",
        description: `${cli.modulosAtivos.length} módulo(s): ${nomes}`,
      };
    });
  }, [clientesDisponiveis]);

  const moduloOptions = useMemo(() => {
    return modulosAtivos.map((modId) => {
      const meta = MODULOS_METADATA[modId];
      return {
        value: modId,
        label: meta?.nomeCompleto || modId,
        icon: meta?.icon,
      };
    });
  }, [modulosAtivos]);

  // Opções dinâmicas dos filtros a partir dos documentos retornados + config do módulo
  const filterOptions = useMemo(() => {
    const fontesSet = new Map();
    const ufsSet = new Set();
    const marcasSet = new Map();
    const classifSet = new Map();
    const isMkt = moduloConfig?.tipo === "marketplace";

    for (const q of moduloConfig?.query || []) {
      const c = typeof q?.classificacao === "string" ? q.classificacao.trim() : "";
      if (c) classifSet.set(c.toLocaleLowerCase("pt-BR"), c);
    }

    if (isMkt) {
      for (const plat of moduloConfig?.plataformas || []) {
        if (plat) fontesSet.set(plat.toLocaleLowerCase("pt-BR"), plat);
      }
      for (const cid of moduloConfig?.cidadesInteresse || []) {
        if (cid) marcasSet.set(cid.toLocaleLowerCase("pt-BR"), cid);
      }
    } else {
      for (const p of moduloConfig?.perfis || []) {
        const clean = String(p || "").replace(/^@+/, "").trim();
        if (clean) marcasSet.set(clean.toLocaleLowerCase("pt-BR"), `@${clean}`);
      }
    }

    for (const item of rawItems) {
      if (item.fonte) {
        fontesSet.set(item.fonte.toLocaleLowerCase("pt-BR"), item.fonte);
      }
      if (item.uf) {
        ufsSet.add(item.uf);
      }
      if (isMkt) {
        if (item.cidadeUf) {
          marcasSet.set(
            item.cidadeUf.toLocaleLowerCase("pt-BR"),
            item.cidadeUf
          );
        }
      } else {
        for (const m of item.marcas || []) {
          if (m) marcasSet.set(m.toLocaleLowerCase("pt-BR"), m);
        }
        for (const p of item.perfis || []) {
          const clean = p.replace(/^@+/, "").trim();
          if (clean) marcasSet.set(clean.toLocaleLowerCase("pt-BR"), `@${clean}`);
        }
      }
      if (item.classificacao) {
        classifSet.set(
          item.classificacao.toLocaleLowerCase("pt-BR"),
          item.classificacao
        );
      }
    }

    return {
      fontes: Array.from(fontesSet.values())
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((f) => ({ value: f, label: f })),
      ufs: Array.from(ufsSet)
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((sigla) => ({
          value: sigla,
          label: sigla,
          description: UF_NAME_MAP.get(sigla),
        })),
      marcas: Array.from(marcasSet.values())
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((m) => ({ value: m, label: m })),
      classificacoes: Array.from(classifSet.values())
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((c) => ({ value: c, label: c })),
    };
  }, [rawItems, moduloConfig]);

  // Filtra pelos seletores globais (exceto recorte de período, para servir também ao card de 24h)
  const allFilteredItems = useMemo(() => {
    const isMkt = moduloConfig?.tipo === "marketplace";

    return rawItems.filter((item) => {
      if (filters.sentimento && item.sentimento !== filters.sentimento) {
        return false;
      }
      if (
        filters.fonte &&
        (item.fonte || "").toLocaleLowerCase("pt-BR") !==
          filters.fonte.toLocaleLowerCase("pt-BR")
      ) {
        return false;
      }
      if (filters.uf && item.uf !== filters.uf) {
        return false;
      }
      if (filters.marca) {
        if (isMkt) {
          if (
            (item.cidadeUf || "").toLocaleLowerCase("pt-BR") !==
            filters.marca.toLocaleLowerCase("pt-BR")
          ) {
            return false;
          }
        } else {
          const cleanTarget = filters.marca
            .replace(/^@+/, "")
            .toLocaleLowerCase("pt-BR");
          const hasMarca =
            (item.marcas || []).some(
              (m) => m.toLocaleLowerCase("pt-BR") === cleanTarget
            ) ||
            (item.perfis || []).some(
              (p) =>
                p.replace(/^@+/, "").toLocaleLowerCase("pt-BR") === cleanTarget
            );
          if (!hasMarca) return false;
        }
      }
      if (
        filters.classificacao &&
        (item.classificacao || "").toLocaleLowerCase("pt-BR") !==
          filters.classificacao.toLocaleLowerCase("pt-BR")
      ) {
        return false;
      }
      return true;
    });
  }, [rawItems, filters, moduloConfig]);

  // Itens estritamente dentro do intervalo De-Até selecionado
  const periodItems = useMemo(() => {
    if (!periodoMs.startMs || !periodoMs.endMs) return allFilteredItems;
    return allFilteredItems.filter(
      (it) => it.ts >= periodoMs.startMs && it.ts <= periodoMs.endMs
    );
  }, [allFilteredItems, periodoMs]);

  const kpis = useMemo(() => {
    const total = periodItems.length;
    let positivo = 0;
    let neutro = 0;
    let negativo = 0;

    for (const it of periodItems) {
      if (it.sentimento === "POSITIVO") positivo += 1;
      else if (it.sentimento === "NEGATIVO") negativo += 1;
      else neutro += 1;
    }

    const pct = (v) => (total > 0 ? Math.round((v / total) * 100) : 0);

    return {
      total,
      positivo,
      positivoPct: pct(positivo),
      neutro,
      neutroPct: pct(neutro),
      negativo,
      negativoPct: pct(negativo),
    };
  }, [periodItems]);

  const marketplaceKpis = useMemo(() => {
    const pricedItems = periodItems.filter(
      (it) => typeof it.price === "number" && Number.isFinite(it.price)
    );
    const priceDropItems = periodItems.filter((it) => it.priceDropped);

    let sum = 0;
    let minPrice = null;
    let maxPrice = null;

    for (const it of pricedItems) {
      sum += it.price;
      if (minPrice === null || it.price < minPrice) minPrice = it.price;
      if (maxPrice === null || it.price > maxPrice) maxPrice = it.price;
    }

    const avgPrice = pricedItems.length > 0 ? sum / pricedItems.length : null;

    return {
      pricedItems,
      priceDropItems,
      avgPrice,
      minPrice,
      maxPrice,
    };
  }, [periodItems]);

  const isMarketplace = moduloAtivo === "monitoramentoWebMarketplace";

  // Âncora das últimas 24h: tempo atual se o intervalo inclui hoje, ou final do período selecionado
  const anchor24hMs = useMemo(() => {
    const todayRange = computeDateRangeForDays(1);
    if (appliedAte === todayRange.ate && serverNowMs > 0) {
      return serverNowMs;
    }
    return periodoMs.endMs || serverNowMs;
  }, [appliedAte, periodoMs.endMs, serverNowMs]);

  if (loadingInitial) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-zinc-500 dark:text-zinc-400">
        <Loader2 className="h-7 w-7 animate-spin text-zinc-700 dark:text-zinc-300" />
        <p className="text-sm">Carregando dashboards do webmonitoramento...</p>
      </div>
    );
  }

  if (accessDeniedMessage) {
    return (
      <div className="p-4 md:p-6 max-w-2xl mx-auto mt-10">
        <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <CardContent className="p-8 flex flex-col items-center text-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
              <ShieldAlert className="h-6 w-6 text-red-600 dark:text-red-400" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Acesso restrito
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {accessDeniedMessage}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1520px] mx-auto">
      {/* Cabeçalho */}
      <motion.div
        data-tour="webmon-dashboards-header"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="flex flex-col gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-zinc-900/5 dark:bg-zinc-100/10 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
            <LayoutDashboard className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Dashboards de Webmonitoramento
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Indicadores consolidados de menções, polaridade, fontes e evolução temporal.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleReload}
            disabled={loadingData || (!clienteAtual && usuario?.isInterno)}
            className="border-zinc-200 dark:border-zinc-800"
          >
            <RefreshCw
              className={cn("h-4 w-4 mr-2", loadingData && "animate-spin")}
            />
            Atualizar dados
          </Button>
        </div>
      </motion.div>

      {/* Seletor de Cliente (apenas interno) e Módulo Contratado */}
      {(usuario?.isInterno || modulosAtivos.length > 1) && (
        <Card
          data-tour="webmon-dashboards-contexto"
          className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
        >
          <CardContent className="p-4 md:p-5">
            <div
              className={cn(
                "grid grid-cols-1 gap-4 items-end",
                usuario?.isInterno && "md:grid-cols-2"
              )}
            >
              {usuario?.isInterno && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="select-cliente-dash"
                    className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
                  >
                    <Building2 className="h-3.5 w-3.5 text-zinc-500" />
                    Cliente
                  </Label>
                  <SearchableSelect
                    id="select-cliente-dash"
                    value={selectedClienteId}
                    onValueChange={handleSelectCliente}
                    options={clienteOptions}
                    placeholder="Selecione um cliente..."
                    searchPlaceholder="Buscar cliente pelo nome..."
                    emptyMessage="Nenhum cliente com webmonitoramento contratado."
                    icon={Building2}
                    disabled={loadingData}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label
                  htmlFor="select-modulo-dash"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
                >
                  <Layers className="h-3.5 w-3.5 text-zinc-500" />
                  Serviço contratado
                </Label>
                <SearchableSelect
                  id="select-modulo-dash"
                  value={moduloAtivo}
                  onValueChange={handleSelectModulo}
                  options={moduloOptions}
                  placeholder={
                    !clienteAtual
                      ? "Selecione um cliente primeiro..."
                      : "Selecione o serviço..."
                  }
                  searchPlaceholder="Buscar serviço..."
                  emptyMessage="Nenhum serviço disponível."
                  icon={Layers}
                  disabled={!clienteAtual || loadingData || modulosAtivos.length === 0}
                />
              </div>
            </div>

            {clienteAtual && modulosAtivos.length > 1 && (
              <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap gap-2">
                {modulosAtivos.map((modId) => {
                  const meta = MODULOS_METADATA[modId];
                  if (!meta) return null;
                  const Icon = meta.icon;
                  const isActive = modId === moduloAtivo;

                  return (
                    <button
                      key={modId}
                      type="button"
                      disabled={loadingData}
                      onClick={() => handleSelectModulo(modId)}
                      className={cn(
                        "inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-50",
                        isActive
                          ? "bg-zinc-900 text-zinc-50 border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 shadow-xs"
                          : "bg-zinc-50/70 dark:bg-zinc-900/50 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isActive ? "opacity-90" : meta.iconClass
                        )}
                      />
                      <span>{meta.nome}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Conteúdo Principal */}
      <AnimatePresence mode="wait">
        {!clienteAtual ? (
          <motion.div
            key="empty-cliente"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <Card className="border-dashed border-zinc-300 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40">
              <CardContent className="py-16 flex flex-col items-center text-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-zinc-200/70 dark:bg-zinc-900 flex items-center justify-center">
                  <Building2 className="h-6 w-6 text-zinc-500 dark:text-zinc-400" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Selecione um cliente para visualizar as dashboards
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Escolha um cliente acima para carregar os indicadores dos
                    módulos de webmonitoramento contratados.
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : modulosAtivos.length === 0 ? (
          <motion.div
            key="no-modulos"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80">
              <CardContent className="py-16 flex flex-col items-center text-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                  <AlertCircle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Nenhum serviço contratado
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Este cliente não possui módulos de webmonitoramento ativos no momento.
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            key={`${clienteAtual.id}-${moduloAtivo}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="space-y-6"
          >
            {/* Filtros Globais */}
            <div data-tour="webmon-dashboards-filtros">
              <DashboardsFilters
                moduloTipo={moduloConfig?.tipo || "sentimento"}
                presetId={presetId}
                onSelectPreset={handleSelectPreset}
                draftDe={draftDe}
                draftAte={draftAte}
                appliedDe={appliedDe}
                appliedAte={appliedAte}
                onDraftDeChange={handleDraftDeChange}
                onDraftAteChange={handleDraftAteChange}
                onApplyCustomDates={handleApplyCustomDates}
                loading={loadingData}
                filters={filters}
                onFilterChange={handleFilterChange}
                onClearFilters={handleClearFilters}
                options={filterOptions}
              />
            </div>

            {loadingData ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-6 w-6 animate-spin" />
                <p className="text-sm">Processando indicadores do período...</p>
              </div>
            ) : (
              <>
                {/* KPIs Resumo Interativos */}
                {isMarketplace ? (
                  <div
                    data-tour="webmon-dashboards-kpis"
                    className="grid grid-cols-2 lg:grid-cols-4 gap-4"
                  >
                    <Card
                      onClick={() =>
                        periodItems.length > 0 &&
                        setDrilldown({
                          title: "Todos os anúncios no período",
                          subtitle: `${appliedDe} até ${appliedAte}`,
                          items: periodItems,
                        })
                      }
                      className={cn(
                        "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs transition-all",
                        periodItems.length > 0 &&
                          "cursor-pointer hover:border-zinc-400 dark:hover:border-zinc-600"
                      )}
                    >
                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Anúncios no período
                          </p>
                          <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-0.5">
                            {kpis.total}
                          </p>
                        </div>
                        <div className="h-10 w-10 rounded-xl bg-violet-500/10 flex items-center justify-center">
                          <ShoppingBag className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card
                      onClick={() =>
                        marketplaceKpis.pricedItems.length > 0 &&
                        setDrilldown({
                          title: "Anúncios com preço informado",
                          subtitle: `Média: ${brlFormatter.format(marketplaceKpis.avgPrice)}`,
                          items: marketplaceKpis.pricedItems,
                        })
                      }
                      className={cn(
                        "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs transition-all",
                        marketplaceKpis.pricedItems.length > 0 &&
                          "cursor-pointer hover:border-blue-500/50"
                      )}
                    >
                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Preço médio
                          </p>
                          <p className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-0.5 truncate">
                            {marketplaceKpis.avgPrice !== null
                              ? brlFormatter.format(marketplaceKpis.avgPrice)
                              : "—"}
                          </p>
                        </div>
                        <div className="h-10 w-10 rounded-xl bg-blue-500/10 flex items-center justify-center shrink-0">
                          <DollarSign className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card
                      onClick={() =>
                        marketplaceKpis.pricedItems.length > 0 &&
                        setDrilldown({
                          title: "Anúncios a partir do menor preço",
                          subtitle:
                            marketplaceKpis.maxPrice !== null
                              ? `Faixa encontrada: ${brlFormatter.format(marketplaceKpis.minPrice)} até ${brlFormatter.format(marketplaceKpis.maxPrice)}`
                              : undefined,
                          items: [...marketplaceKpis.pricedItems].sort(
                            (a, b) => (a.price || 0) - (b.price || 0)
                          ),
                        })
                      }
                      className={cn(
                        "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs transition-all",
                        marketplaceKpis.pricedItems.length > 0 &&
                          "cursor-pointer hover:border-amber-500/50"
                      )}
                    >
                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Menor preço encontrado
                          </p>
                          <p className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5 truncate">
                            {marketplaceKpis.minPrice !== null
                              ? brlFormatter.format(marketplaceKpis.minPrice)
                              : "—"}
                          </p>
                        </div>
                        <div className="h-10 w-10 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0">
                          <Tag className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card
                      onClick={() =>
                        marketplaceKpis.priceDropItems.length > 0 &&
                        setDrilldown({
                          title: "Anúncios com queda de preço",
                          subtitle: `${marketplaceKpis.priceDropItems.length} anúncio(s) reduziram de valor`,
                          items: marketplaceKpis.priceDropItems,
                        })
                      }
                      className={cn(
                        "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs transition-all",
                        marketplaceKpis.priceDropItems.length > 0 &&
                          "cursor-pointer hover:border-emerald-500/50"
                      )}
                    >
                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Quedas de preço
                          </p>
                          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {marketplaceKpis.priceDropItems.length}
                          </p>
                        </div>
                        <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
                          <TrendingDown className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                <div
                  data-tour="webmon-dashboards-kpis"
                  className="grid grid-cols-2 lg:grid-cols-4 gap-4"
                >
                  <Card
                    onClick={() =>
                      periodItems.length > 0 &&
                      setDrilldown({
                        title: "Todas as publicações no período",
                        subtitle: `${appliedDe} até ${appliedAte}`,
                        items: periodItems,
                      })
                    }
                    className={cn(
                      "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs transition-all",
                      periodItems.length > 0 &&
                        "cursor-pointer hover:border-zinc-400 dark:hover:border-zinc-600"
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Publicações no período
                        </p>
                        <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-0.5">
                          {kpis.total}
                        </p>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                        <FileText className="h-5 w-5 text-zinc-600 dark:text-zinc-300" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card
                    onClick={() =>
                      handleFilterChange(
                        "sentimento",
                        filters.sentimento === "POSITIVO" ? "" : "POSITIVO"
                      )
                    }
                    className={cn(
                      "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs transition-all cursor-pointer hover:border-emerald-500/50",
                      filters.sentimento === "POSITIVO" &&
                        "ring-2 ring-emerald-500 border-emerald-500"
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Positivas
                        </p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                            {kpis.positivo}
                          </span>
                          <span className="text-xs text-zinc-400">
                            ({kpis.positivoPct}%)
                          </span>
                        </div>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                        <ThumbsUp className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card
                    onClick={() =>
                      handleFilterChange(
                        "sentimento",
                        filters.sentimento === "NEUTRO" ? "" : "NEUTRO"
                      )
                    }
                    className={cn(
                      "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs transition-all cursor-pointer hover:border-zinc-400",
                      filters.sentimento === "NEUTRO" &&
                        "ring-2 ring-zinc-500 border-zinc-500"
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Neutras
                        </p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-2xl font-bold text-zinc-700 dark:text-zinc-200">
                            {kpis.neutro}
                          </span>
                          <span className="text-xs text-zinc-400">
                            ({kpis.neutroPct}%)
                          </span>
                        </div>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                        <Minus className="h-5 w-5 text-zinc-500 dark:text-zinc-400" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card
                    onClick={() =>
                      handleFilterChange(
                        "sentimento",
                        filters.sentimento === "NEGATIVO" ? "" : "NEGATIVO"
                      )
                    }
                    className={cn(
                      "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs transition-all cursor-pointer hover:border-red-500/50",
                      filters.sentimento === "NEGATIVO" &&
                        "ring-2 ring-red-500 border-red-500"
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Negativas
                        </p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-2xl font-bold text-red-600 dark:text-red-400">
                            {kpis.negativo}
                          </span>
                          <span className="text-xs text-zinc-400">
                            ({kpis.negativoPct}%)
                          </span>
                        </div>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-red-500/10 flex items-center justify-center">
                        <ThumbsDown className="h-5 w-5 text-red-600 dark:text-red-400" />
                      </div>
                    </CardContent>
                  </Card>
                </div>
                )}

                {/* Linha 1: Análise de Sentimento + Principais Fontes (Top 5) */}
                <div
                  data-tour="webmon-dashboards-graficos"
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
                >
                  <div className="lg:col-span-7">
                    <SentimentoKeywordsCard
                      items={periodItems}
                      moduloConfig={moduloConfig}
                      onDrilldown={setDrilldown}
                    />
                  </div>
                  <div className="lg:col-span-5">
                    <PrincipaisFontesCard
                      items={periodItems}
                      moduloConfig={moduloConfig}
                      onDrilldown={setDrilldown}
                    />
                  </div>
                </div>

                {/* Linha 2: Cidades de Interesse (ou Perfis) + Evolução Diária por Marca */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-6">
                    <CidadesInteresseCard
                      items={periodItems}
                      moduloConfig={moduloConfig}
                      onDrilldown={setDrilldown}
                    />
                  </div>
                  <div className="lg:col-span-6">
                    <EvolucaoMarcaCard
                      items={periodItems}
                      moduloConfig={moduloConfig}
                      startMs={periodoMs.startMs}
                      endMs={periodoMs.endMs}
                      onDrilldown={setDrilldown}
                    />
                  </div>
                </div>

                {/* Linha 3: Evolução de Sentimento Diário (com select de classificação) */}
                <div>
                  <EvolucaoSentimentoCard
                    items={periodItems}
                    moduloConfig={moduloConfig}
                    startMs={periodoMs.startMs}
                    endMs={periodoMs.endMs}
                    onDrilldown={setDrilldown}
                  />
                </div>

                {/* Linha 4: Evolução Diária de Assunto + Evolução por Hora (Últimas 24h) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-6">
                    <EvolucaoAssuntoCard
                      items={periodItems}
                      moduloConfig={moduloConfig}
                      startMs={periodoMs.startMs}
                      endMs={periodoMs.endMs}
                      onDrilldown={setDrilldown}
                    />
                  </div>
                  <div className="lg:col-span-6">
                    <EvolucaoHoraCard
                      allFilteredItems={allFilteredItems}
                      moduloConfig={moduloConfig}
                      anchorEndMs={anchor24hMs}
                      onDrilldown={setDrilldown}
                    />
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <DrilldownSheet
        drilldown={drilldown}
        onClose={() => setDrilldown(null)}
        onApplyQuickFilter={(qf) => {
          if (qf?.field) {
            handleFilterChange(qf.field, qf.value);
          }
        }}
      />
    </div>
  );
}
