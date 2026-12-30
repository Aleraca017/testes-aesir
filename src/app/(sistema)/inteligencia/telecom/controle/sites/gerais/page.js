"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Database,
  Search,
  RefreshCw,
  Loader2,
  MapPin,
  ExternalLink,
  Copy,
  Eye,
  X,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Radio,
  Building2,
  SlidersHorizontal,
  Layers,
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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const API_ENDPOINT = "/api/inteligencia/telecom/controle/sites/gerais";
const PAGE_SIZE = 20;

const FONTES_TABS = [
  { id: "isystems", label: "Sites I-Systems (TIM)" },
  { id: "ihs", label: "Sites IHS Towers (Vertis)" },
  { id: "sba", label: "Sites SBA Towers" },
];

function hasCoords(site) {
  return (
    typeof site?.latitude === "number" &&
    Number.isFinite(site.latitude) &&
    typeof site?.longitude === "number" &&
    Number.isFinite(site.longitude)
  );
}

function getMapsUrl(site) {
  if (!hasCoords(site)) return null;
  return `https://www.google.com/maps?q=${site.latitude},${site.longitude}`;
}

function getMapsEmbedUrl(site) {
  if (!hasCoords(site)) return null;
  return `https://maps.google.com/maps?q=${site.latitude},${site.longitude}&hl=pt-BR&z=16&output=embed`;
}

export default function SitesGeraisPage() {
  const { apiFetch } = useApiAuth();

  const [fonte, setFonte] = useState("isystems");
  const [sites, setSites] = useState([]);
  const [totalFonte, setTotalFonte] = useState(0);
  const [totalFiltrado, setTotalFiltrado] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Filtros
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [ufFilter, setUfFilter] = useState("");
  const [tipoFilter, setTipoFilter] = useState("");
  const [detentoraFilter, setDetentoraFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showFilters, setShowFilters] = useState(true);

  const [filtrosDisponiveis, setFiltrosDisponiveis] = useState({
    ufs: [],
    tipos: [],
    detentoras: [],
    statuses: [],
  });

  // Modal de Verificação
  const [modalSite, setModalSite] = useState(null);

  useEscapeToClose(Boolean(modalSite), () => setModalSite(null));

  // Debounce da busca textual
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const buildQueryString = useCallback(
    (pageOverride) => {
      const params = new URLSearchParams();
      params.set("fonte", fonte);
      params.set("page", String(pageOverride ?? currentPage));
      params.set("pageSize", String(PAGE_SIZE));
      if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
      if (ufFilter) params.set("uf", ufFilter);
      if (tipoFilter) params.set("tipo", tipoFilter);
      if (detentoraFilter) params.set("detentora", detentoraFilter);
      if (statusFilter) params.set("status", statusFilter);
      return params.toString();
    },
    [
      fonte,
      currentPage,
      debouncedQuery,
      ufFilter,
      tipoFilter,
      detentoraFilter,
      statusFilter,
    ]
  );

  useEffect(() => {
    let isMounted = true;

    async function fetchSites() {
      try {
        const qs = buildQueryString();
        const response = await apiFetch(`${API_ENDPOINT}?${qs}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar sites gerais", {
            description:
              data.error || "Não foi possível consultar a fonte de dados.",
          });
          setLoading(false);
          return;
        }

        setSites(data.sites || []);
        setTotalFonte(data.totalFonte || 0);
        setTotalFiltrado(data.total || 0);
        setTotalPages(data.totalPages || 1);
        setFiltrosDisponiveis(
          data.filtrosDisponiveis || {
            ufs: [],
            tipos: [],
            detentoras: [],
            statuses: [],
          }
        );
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar a base de sites.",
          });
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchSites();
    return () => {
      isMounted = false;
    };
  }, [apiFetch, buildQueryString]);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const qs = buildQueryString();
      const response = await apiFetch(`${API_ENDPOINT}?${qs}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();
      if (response.ok) {
        setSites(data.sites || []);
        setTotalFonte(data.totalFonte || 0);
        setTotalFiltrado(data.total || 0);
        setTotalPages(data.totalPages || 1);
      }
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchFonte = (nextFonte) => {
    if (nextFonte === fonte) return;
    setLoading(true);
    setFonte(nextFonte);
    setCurrentPage(1);
    setSearchInput("");
    setDebouncedQuery("");
    setUfFilter("");
    setTipoFilter("");
    setDetentoraFilter("");
    setStatusFilter("");
    setModalSite(null);
  };

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setUfFilter("");
    setTipoFilter("");
    setDetentoraFilter("");
    setStatusFilter("");
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    searchInput || ufFilter || tipoFilter || detentoraFilter || statusFilter
  );

  const ufOptions = useMemo(
    () => filtrosDisponiveis.ufs.map((v) => ({ value: v, label: v })),
    [filtrosDisponiveis.ufs]
  );
  const tipoOptions = useMemo(
    () => filtrosDisponiveis.tipos.map((v) => ({ value: v, label: v })),
    [filtrosDisponiveis.tipos]
  );
  const detentoraOptions = useMemo(
    () => filtrosDisponiveis.detentoras.map((v) => ({ value: v, label: v })),
    [filtrosDisponiveis.detentoras]
  );
  const statusOptions = useMemo(
    () => filtrosDisponiveis.statuses.map((v) => ({ value: v, label: v })),
    [filtrosDisponiveis.statuses]
  );

  const handleCopyCoords = (site) => {
    if (!hasCoords(site)) return;
    const text = `${site.latitude}, ${site.longitude}`;
    navigator.clipboard?.writeText(text);
    toast.success("Coordenadas copiadas", { description: text });
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="telecom-sites-gerais-header"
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
            <span>Sites Gerais</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <Database className="h-5 w-5" />
            </span>
            Sites Gerais
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Consulta e verificação de bases externas de sites (I-Systems TIM,
            IHS Towers Vertis e SBA Towers) com mapa georreferenciado.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
            <Layers className="h-3.5 w-3.5" />
            Somente Leitura
          </span>

          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Tabs de Fontes de Dados */}
      <motion.div
        data-tour="telecom-sites-gerais-tabs"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.03 }}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="inline-flex flex-wrap rounded-xl border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {FONTES_TABS.map((tab) => {
            const active = fonte === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchFonte(tab.id)}
                className={cn(
                  "px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer",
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

        <div className="text-xs text-zinc-500 dark:text-zinc-400">
          Base atual:{" "}
          <strong className="text-zinc-900 dark:text-zinc-100">
            {totalFonte.toLocaleString("pt-BR")}
          </strong>{" "}
          registro(s)
        </div>
      </motion.div>

      {/* Card Principal: Filtros, Tabela e Paginação */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.06 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader
            data-tour="telecom-sites-gerais-filters"
            className="pb-4 space-y-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowFilters((v) => !v)}
                  className={cn(
                    "h-9 text-xs",
                    showFilters &&
                      "border-blue-500/40 bg-blue-500/5 text-blue-600 dark:text-blue-400"
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filtros
                </Button>

                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="h-9 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Limpar
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="relative w-full sm:w-96">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar por código, armário, MSAN, endereço, cidade..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  <strong>{totalFiltrado.toLocaleString("pt-BR")}</strong>{" "}
                  encontrado(s)
                </span>
              </div>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    UF
                  </Label>
                  <SearchableSelect
                    value={ufFilter}
                    onValueChange={(val) => {
                      setLoading(true);
                      setUfFilter(val);
                      setCurrentPage(1);
                    }}
                    options={ufOptions}
                    placeholder="Todas as UFs"
                    searchPlaceholder="Buscar UF..."
                    emptyMessage="Nenhuma UF encontrada."
                    allowClear
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Tipo / Rede
                  </Label>
                  <SearchableSelect
                    value={tipoFilter}
                    onValueChange={(val) => {
                      setLoading(true);
                      setTipoFilter(val);
                      setCurrentPage(1);
                    }}
                    options={tipoOptions}
                    placeholder="Todos os tipos"
                    searchPlaceholder="Buscar tipo..."
                    emptyMessage="Nenhum tipo encontrado."
                    allowClear
                  />
                </div>

                {detentoraOptions.length > 0 && (
                  <div className="space-y-1">
                    <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                      Detentora / Proprietário
                    </Label>
                    <SearchableSelect
                      value={detentoraFilter}
                      onValueChange={(val) => {
                        setLoading(true);
                        setDetentoraFilter(val);
                        setCurrentPage(1);
                      }}
                      options={detentoraOptions}
                      placeholder="Todas as detentoras"
                      searchPlaceholder="Buscar detentora..."
                      emptyMessage="Nenhuma detentora encontrada."
                      allowClear
                    />
                  </div>
                )}

                {statusOptions.length > 0 && (
                  <div className="space-y-1">
                    <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                      Status
                    </Label>
                    <SearchableSelect
                      value={statusFilter}
                      onValueChange={(val) => {
                        setLoading(true);
                        setStatusFilter(val);
                        setCurrentPage(1);
                      }}
                      options={statusOptions}
                      placeholder="Todos os status"
                      searchPlaceholder="Buscar status..."
                      emptyMessage="Nenhum status encontrado."
                      allowClear
                    />
                  </div>
                )}
              </div>
            )}
          </CardHeader>

          <CardContent data-tour="telecom-sites-gerais-table" className="pt-0">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                <span className="text-xs">Consultando base de sites...</span>
              </div>
            ) : sites.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <Database className="h-8 w-8 text-blue-500/70 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum site encontrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Ajuste ou limpe os filtros para visualizar outros registros.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Código / Site</TableHead>
                      {fonte === "isystems" && (
                        <TableHead>MSAN / Armário</TableHead>
                      )}
                      <TableHead>Detentora / Âncora</TableHead>
                      <TableHead>Tipo / Rede</TableHead>
                      <TableHead>UF / Cidade</TableHead>
                      <TableHead>Endereço</TableHead>
                      <TableHead className="text-right">Verificar</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sites.map((site) => (
                      <TableRow
                        key={site.id}
                        onClick={() => setModalSite(site)}
                        className="cursor-pointer transition-colors hover:bg-blue-50/50 dark:hover:bg-blue-950/20"
                      >
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                            <div>
                              <p className="font-semibold text-sm text-zinc-950 dark:text-zinc-50">
                                {site.codigo}
                              </p>
                              {site.status && (
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                                  {site.status}
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        {fonte === "isystems" && (
                          <TableCell>
                            <div className="text-xs space-y-0.5">
                              <p className="font-mono font-medium text-blue-600 dark:text-blue-400">
                                {site.msan || "—"}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400">
                                Arm: {site.armario || "—"}
                              </p>
                            </div>
                          </TableCell>
                        )}

                        <TableCell>
                          <div className="text-xs space-y-0.5">
                            <p className="font-medium text-zinc-800 dark:text-zinc-200">
                              {site.detentora || "—"}
                            </p>
                            {site.ancora && (
                              <p className="text-zinc-500 dark:text-zinc-400">
                                Âncora: {site.ancora}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <span className="inline-flex items-center rounded-md border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                            {site.tipo || "—"}
                          </span>
                        </TableCell>

                        <TableCell>
                          <div className="text-xs space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                              <MapPin className="h-3 w-3 text-blue-500" />
                              {site.uf || "—"}
                            </span>
                            {site.cidade && (
                              <p className="text-zinc-500 dark:text-zinc-400">
                                {site.cidade}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-[260px] truncate">
                            {site.endereco || "—"}
                          </p>
                        </TableCell>

                        <TableCell
                          className="text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            title="Verificar site no mapa"
                            onClick={() => setModalSite(site)}
                            className="text-blue-600 hover:text-blue-700 hover:bg-blue-500/10 dark:text-blue-400"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {!loading && totalFiltrado > 0 && (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-zinc-200/70 pt-4 dark:border-zinc-800/70">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Mostrando{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {((currentPage - 1) * PAGE_SIZE + 1).toLocaleString("pt-BR")}
                  </strong>
                  –
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {Math.min(currentPage * PAGE_SIZE, totalFiltrado).toLocaleString(
                      "pt-BR"
                    )}
                  </strong>{" "}
                  de{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {totalFiltrado.toLocaleString("pt-BR")}
                  </strong>{" "}
                  site(s)
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => {
                      setLoading(true);
                      setCurrentPage((prev) => Math.max(1, prev - 1));
                    }}
                    className="h-8 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                  </Button>

                  <span className="px-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Página{" "}
                    <strong className="text-blue-600 dark:text-blue-400">
                      {currentPage}
                    </strong>{" "}
                    de <strong>{totalPages.toLocaleString("pt-BR")}</strong>
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => {
                      setLoading(true);
                      setCurrentPage((prev) => Math.min(totalPages, prev + 1));
                    }}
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
      </motion.div>

      {/* Modal de Verificação do Site (Mapa Google Maps + Dados da Fonte) */}
      <AnimatePresence>
        {modalSite && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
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
              className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            >
              {/* Header do Modal */}
              <div className="sticky top-0 z-20 flex items-start justify-between gap-4 border-b border-zinc-200 bg-white/95 px-6 py-5 backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-950/95">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <Radio className="h-3.5 w-3.5" />
                      {modalSite.fonteLabel}
                    </span>
                    {modalSite.status && (
                      <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {modalSite.status}
                      </span>
                    )}
                    {modalSite.tipo && (
                      <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {modalSite.tipo}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold tracking-tight">
                    {modalSite.nome}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Código: <strong>{modalSite.codigo}</strong>
                    {modalSite.detentora && (
                      <>
                        {" "}
                        &bull; Detentora:{" "}
                        <strong>{modalSite.detentora}</strong>
                      </>
                    )}
                    {modalSite.ancora && (
                      <>
                        {" "}
                        &bull; Âncora: <strong>{modalSite.ancora}</strong>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setModalSite(null)}
                  aria-label="Fechar modal"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Corpo do Modal */}
              <div className="p-6 space-y-6">
                {/* Mapa Integrado Google Maps */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                  {getMapsEmbedUrl(modalSite) ? (
                    <iframe
                      title={`Mapa de ${modalSite.nome}`}
                      src={getMapsEmbedUrl(modalSite)}
                      className="w-full h-72 border-0"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center h-56 text-zinc-500 dark:text-zinc-400 gap-2">
                      <AlertTriangle className="h-7 w-7 text-amber-500" />
                      <p className="text-sm font-medium">
                        Coordenadas indisponíveis para este registro
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Localização */}
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 bg-zinc-50/50 dark:bg-zinc-900/40">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" />
                        Localização &amp; Endereço
                      </h3>
                      {modalSite.uf && (
                        <span className="rounded bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 text-xs font-bold text-blue-600 dark:text-blue-400">
                          {modalSite.uf}
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-zinc-800 dark:text-zinc-200">
                      {modalSite.endereco || "Endereço não informado"}
                    </p>

                    {(modalSite.cidade || modalSite.cep) && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {modalSite.cidade && `Cidade: ${modalSite.cidade}`}
                        {modalSite.cidade && modalSite.cep && " • "}
                        {modalSite.cep && `CEP: ${modalSite.cep}`}
                      </p>
                    )}

                    <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          Coordenadas:{" "}
                        </span>
                        <span className="font-mono font-medium">
                          {hasCoords(modalSite)
                            ? `${modalSite.latitude}, ${modalSite.longitude}`
                            : "Não informadas"}
                        </span>
                      </div>

                      {hasCoords(modalSite) && (
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => handleCopyCoords(modalSite)}
                          >
                            <Copy className="h-3 w-3" />
                            Copiar
                          </Button>
                          <a
                            href={getMapsUrl(modalSite)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
                          >
                            Abrir no Maps
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Dados Técnicos da Fonte */}
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 bg-zinc-50/50 dark:bg-zinc-900/40">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5" />
                      Detalhes do Registro
                    </h3>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      {modalSite.msan && (
                        <div>
                          <p className="text-zinc-500 dark:text-zinc-400">
                            MSAN / DSLAN
                          </p>
                          <p className="font-mono font-semibold text-blue-600 dark:text-blue-400 mt-0.5">
                            {modalSite.msan}
                          </p>
                        </div>
                      )}
                      {modalSite.armario && (
                        <div>
                          <p className="text-zinc-500 dark:text-zinc-400">
                            Armário
                          </p>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                            {modalSite.armario}
                          </p>
                        </div>
                      )}
                      <div>
                        <p className="text-zinc-500 dark:text-zinc-400">
                          Detentora
                        </p>
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {modalSite.detentora || "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500 dark:text-zinc-400">
                          Tipo / Rede
                        </p>
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {modalSite.tipo || "—"}
                        </p>
                      </div>
                      {modalSite.extras?.estrutura && (
                        <div>
                          <p className="text-zinc-500 dark:text-zinc-400">
                            Estrutura
                          </p>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                            {modalSite.extras.estrutura}
                            {modalSite.extras.altura
                              ? ` (${modalSite.extras.altura}m)`
                              : ""}
                          </p>
                        </div>
                      )}
                      {modalSite.extras?.regiao && (
                        <div>
                          <p className="text-zinc-500 dark:text-zinc-400">
                            Região
                          </p>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                            {modalSite.extras.regiao}
                          </p>
                        </div>
                      )}
                      {modalSite.extras?.chaves && (
                        <div className="col-span-2">
                          <p className="text-zinc-500 dark:text-zinc-400">
                            Localização das Chaves
                          </p>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                            {modalSite.extras.chaves}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
