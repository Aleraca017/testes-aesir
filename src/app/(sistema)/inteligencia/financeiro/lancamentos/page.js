"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowDownUp,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Download,
  ExternalLink,
  FileSearch,
  FileText,
  Filter,
  Loader2,
  Navigation,
  RadioTower,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Ticket,
  TrendingUp,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PeriodCalendar } from "@/components/ui/period-calendar";
import { Tooltip } from "@/components/ui/tooltip";
import {
  HeaderFilterPopover,
  CheckboxHeaderFilterContent,
  DualCheckboxHeaderFilterContent,
  SingleSelectHeaderFilterContent,
  TableFilterChip,
} from "@/components/ui/table-header-filter";
import { PagamentoDetalheSheet } from "@/components/financeiro/pagamento-detalhe-sheet";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
import { cn } from "@/lib/utils";
import {
  PAGAMENTO_ORIGENS,
  PAGAMENTO_STATUS_LABELS,
  PAGAMENTO_TIPO_LABELS,
  formatReaisBrl,
  getPagamentoStatusBadgeClass,
} from "@/lib/pagamentos";
import {
  formatDateBr,
  getTodayDateKeySaoPaulo,
  toDateKey,
} from "@/lib/escalas-utils";

const API_ENDPOINT = "/api/inteligencia/financeiro/lancamentos";
const PAGE_SIZE = 20;
const INITIAL_DB_LIMIT = 40;
const MORE_DB_LIMIT = 20;
const MAX_PERIODO_DIAS = 366;

const ADICIONAIS_OPTIONS = [
  { value: "hora", label: "Com hora adicional" },
  { value: "km", label: "Com km adicional" },
  { value: "extra", label: "Com valor extra" },
  { value: "sem_adicionais", label: "Sem adicionais" },
];

const NF_OPTIONS = [
  { value: "com_nf", label: "Com NF anexada" },
  { value: "sem_nf", label: "Sem NF" },
];

const SORT_OPTIONS = [
  { value: "criado_desc", label: "Mais recentes" },
  { value: "criado_asc", label: "Mais antigos" },
  { value: "valor_desc", label: "Maior valor" },
  { value: "valor_asc", label: "Menor valor" },
];

const VALOR_SORT_OPTIONS = [
  { value: "valor_desc", label: "Maior valor" },
  { value: "valor_asc", label: "Menor valor" },
];

const DATA_SORT_OPTIONS = [
  { value: "criado_desc", label: "Mais recentes" },
  { value: "criado_asc", label: "Mais antigos" },
];

const PERIOD_PRESETS = [
  { id: "hoje", label: "Hoje" },
  { id: "7d", label: "7 dias" },
  { id: "30d", label: "30 dias" },
  { id: "mes", label: "Este mês" },
];

const UEN_TABS = [
  {
    id: "NS",
    label: "Sindicância",
    sigla: "NS",
    icon: FileSearch,
    activeClass:
      "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 shadow-xs",
    badgeActiveClass:
      "bg-red-600 text-white dark:bg-red-500 dark:text-zinc-950",
    accentIcon: "text-red-600 dark:text-red-400",
  },
  {
    id: "NST",
    label: "Telecom",
    sigla: "NST",
    icon: RadioTower,
    activeClass:
      "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300 shadow-xs",
    badgeActiveClass:
      "bg-blue-600 text-white dark:bg-blue-500 dark:text-zinc-950",
    accentIcon: "text-blue-600 dark:text-blue-400",
  },
  {
    id: "NID",
    label: "Investigações Diversas",
    sigla: "NID",
    icon: ShieldCheck,
    activeClass:
      "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 shadow-xs",
    badgeActiveClass:
      "bg-amber-600 text-white dark:bg-amber-500 dark:text-zinc-950",
    accentIcon: "text-amber-600 dark:text-amber-400",
  },
];

function formatDateTimeShort(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeSearchText(str) {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toDateKey(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

export default function InteligenciaFinanceiroLancamentosPage() {
  const { apiFetch } = useApiAuth();

  // Ações liberadas pelo backend para o usuário atual
  const [acoesDisponiveis, setAcoesDisponiveis] = useState({
    verDetalhesAvancados: false,
    lancarSoft: false,
    lancarSci2: false,
  });
  const podeVerDadosSensiveis = Boolean(acoesDisponiveis.verDetalhesAvancados);
  const podeLancarSoft = Boolean(acoesDisponiveis.lancarSoft);
  const podeLancarSci2 = Boolean(acoesDisponiveis.lancarSci2);
  const podeLancarAlgum = podeLancarSoft || podeLancarSci2;

  // Estado de lançamento (Soft / SCi2)
  const [softConfirmPagamento, setSoftConfirmPagamento] = useState(null);
  const [lancandoId, setLancandoId] = useState(null);

  useEscapeToClose(
    Boolean(podeLancarSoft && softConfirmPagamento),
    () => setSoftConfirmPagamento(null),
    { enabled: !lancandoId }
  );

  // Tab ativa de UEN (NS | NST | NID)
  const [activeUen, setActiveUen] = useState("NS");
  const [contagensUen, setContagensUen] = useState({ NS: 0, NST: 0, NID: 0 });

  // Dados da tabela na aba/filtros ativos
  const [pagamentos, setPagamentos] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursorId, setNextCursorId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  // Opções de filtros (agentes, técnicos e clientes)
  const [agentes, setAgentes] = useState([]);
  const [tecnicos, setTecnicos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [loadingFiltros, setLoadingFiltros] = useState(false);

  // Filtros aplicados (servidor + cabeçalhos da tabela)
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedApoioId, setSelectedApoioId] = useState("");
  const [selectedClienteId, setSelectedClienteId] = useState("");
  const [periodoAtivo, setPeriodoAtivo] = useState(null); // { inicio: "YYYY-MM-DD", fim: "YYYY-MM-DD" } | null
  const [refFilter, setRefFilter] = useState("");
  const [tipoFilter, setTipoFilter] = useState([]);
  const [adicionaisFilter, setAdicionaisFilter] = useState([]);
  const [nfFilter, setNfFilter] = useState([]);
  const [statusFilter, setStatusFilter] = useState([]);
  const [sortBy, setSortBy] = useState("criado_desc");

  // Rascunho do PeriodCalendar dentro do popover da coluna Solicitação
  const [draftInicio, setDraftInicio] = useState("");
  const [draftFim, setDraftFim] = useState("");

  // Sheet de visualização dos detalhes do pagamento
  const [selectedPagamento, setSelectedPagamento] = useState(null);

  // Trigger manual de recarregamento
  const [refreshTick, setRefreshTick] = useState(0);
  const lastHandledRefreshTickRef = useRef(0);

  const toggleArrayFilter = useCallback((setter, val) => {
    setter((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
    setCurrentPage(1);
  }, []);

  // 1. Carrega listas de filtros (agentes, clientes) e contagens iniciais por UEN
  useEffect(() => {
    let cancelled = false;

    async function loadFiltros() {
      setLoadingFiltros(true);
      try {
        const res = await apiFetch(`${API_ENDPOINT}?scope=filtros`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return;

        if (Array.isArray(data?.agentes)) setAgentes(data.agentes);
        if (Array.isArray(data?.tecnicos)) setTecnicos(data.tecnicos);
        if (Array.isArray(data?.clientes)) setClientes(data.clientes);
        if (data?.contagensUen && typeof data.contagensUen === "object") {
          setContagensUen((prev) => ({ ...prev, ...data.contagensUen }));
        }
        if (
          data?.acoesDisponiveis &&
          typeof data.acoesDisponiveis === "object"
        ) {
          setAcoesDisponiveis((prev) => ({
            ...prev,
            ...data.acoesDisponiveis,
          }));
        }
      } catch {
        // Silencioso; tabela ainda funciona normalmente
      } finally {
        if (!cancelled) setLoadingFiltros(false);
      }
    }

    loadFiltros();
    return () => {
      cancelled = true;
    };
  }, [apiFetch]);

  // 2. Carrega 40 itens padrão sempre que mudar a UEN, filtros de servidor ou refresh manual
  useEffect(() => {
    let cancelled = false;
    const isManualRefresh = refreshTick !== lastHandledRefreshTickRef.current;
    lastHandledRefreshTickRef.current = refreshTick;

    async function fetchPagamentos() {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams({
          uen: activeUen,
          limit: String(INITIAL_DB_LIMIT),
        });
        if (selectedApoioId) params.set("apoioId", selectedApoioId);
        if (selectedClienteId) params.set("clienteId", selectedClienteId);
        if (periodoAtivo?.inicio) params.set("inicio", periodoAtivo.inicio);
        if (periodoAtivo?.fim) params.set("fim", periodoAtivo.fim);

        const res = await apiFetch(`${API_ENDPOINT}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok) {
          toast.error("Erro ao carregar pagamentos", {
            description:
              data?.error || "Não foi possível consultar o financeiro.",
          });
          setPagamentos([]);
          setHasMore(false);
          setNextCursorId(null);
          return;
        }

        const list = Array.isArray(data?.pagamentos) ? data.pagamentos : [];
        setPagamentos(list);
        setHasMore(Boolean(data?.hasMore));
        setNextCursorId(data?.nextCursorId || null);
        setCurrentPage(1);

        if (data?.contagensUen && typeof data.contagensUen === "object") {
          setContagensUen((prev) => ({ ...prev, ...data.contagensUen }));
        }
        if (
          data?.acoesDisponiveis &&
          typeof data.acoesDisponiveis === "object"
        ) {
          setAcoesDisponiveis((prev) => ({
            ...prev,
            ...data.acoesDisponiveis,
          }));
        }
      } catch {
        if (!cancelled) {
          toast.error("Falha de conexão", {
            description: "Não foi possível comunicar com o servidor.",
          });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    fetchPagamentos();
    return () => {
      cancelled = true;
    };
  }, [
    apiFetch,
    activeUen,
    selectedApoioId,
    selectedClienteId,
    periodoAtivo,
    refreshTick,
  ]);

  // 3. Carregar mais (+20) do banco via cursorId
  const handleLoadMore = useCallback(async () => {
    if (!hasMore || !nextCursorId || loadingMore || refreshing) return;

    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        uen: activeUen,
        cursorId: nextCursorId,
        limit: String(MORE_DB_LIMIT),
      });
      if (selectedApoioId) params.set("apoioId", selectedApoioId);
      if (selectedClienteId) params.set("clienteId", selectedClienteId);
      if (periodoAtivo?.inicio) params.set("inicio", periodoAtivo.inicio);
      if (periodoAtivo?.fim) params.set("fim", periodoAtivo.fim);

      const res = await apiFetch(`${API_ENDPOINT}?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        toast.error("Erro ao carregar mais pagamentos", {
          description: data?.error || "Falha ao buscar registros adicionais.",
        });
        return;
      }

      const incoming = Array.isArray(data?.pagamentos) ? data.pagamentos : [];
      setPagamentos((prev) => {
        const merged = [...prev];
        const existingIds = new Set(prev.map((item) => item.id));
        for (const item of incoming) {
          if (!existingIds.has(item.id)) {
            existingIds.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
      setHasMore(Boolean(data?.hasMore));
      setNextCursorId(data?.nextCursorId || null);

      if (incoming.length > 0) {
        toast.success(`+${incoming.length} pagamento(s) carregado(s)`);
      } else {
        toast.info("Todos os pagamentos disponíveis já foram carregados.");
      }
    } catch {
      toast.error("Falha de conexão ao carregar mais registros.");
    } finally {
      setLoadingMore(false);
    }
  }, [
    apiFetch,
    activeUen,
    hasMore,
    nextCursorId,
    loadingMore,
    refreshing,
    selectedApoioId,
    selectedClienteId,
    periodoAtivo,
  ]);

  const isNstTab = activeUen === "NST";

  // Opções mescladas de Agentes (NS/NID) ou Técnicos (NST) e Clientes
  const agenteOptions = useMemo(() => {
    const map = new Map();
    if (isNstTab) {
      for (const tec of tecnicos) {
        map.set(tec.id, {
          value: tec.id,
          label: tec.nome,
          description: [
            tec.documento ? `Doc: ${tec.documento}` : "",
            tec.chavePix ? `PIX: ${tec.chavePix}` : "",
            tec.ativo === false ? "Inativo" : "",
          ]
            .filter(Boolean)
            .join(" • "),
        });
      }
      for (const p of pagamentos) {
        if (p.apoioId && !map.has(p.apoioId)) {
          map.set(p.apoioId, {
            value: p.apoioId,
            label:
              p.apoioNome || (podeVerDadosSensiveis ? p.apoioId : "Técnico"),
            description: [
              p.apoioDocumento ? `Doc: ${p.apoioDocumento}` : "",
              p.apoioChavePix ? `PIX: ${p.apoioChavePix}` : "",
            ]
              .filter(Boolean)
              .join(" • "),
          });
        }
      }
    } else {
      for (const ag of agentes) {
        map.set(ag.id, {
          value: ag.id,
          label: ag.nome,
          description: [
            ag.nomeGrupo ? `Grupo: ${ag.nomeGrupo}` : "",
            podeVerDadosSensiveis && ag.sci2Id ? `SCi2 #${ag.sci2Id}` : "",
            ag.ativo === false ? "Inativo" : "",
          ]
            .filter(Boolean)
            .join(" • "),
        });
      }
      for (const p of pagamentos) {
        if (p.apoioId && !map.has(p.apoioId)) {
          map.set(p.apoioId, {
            value: p.apoioId,
            label:
              p.apoioNome || (podeVerDadosSensiveis ? p.apoioId : "Agente"),
            description: p.apoioGrupo ? `Grupo: ${p.apoioGrupo}` : "",
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [isNstTab, tecnicos, agentes, pagamentos, podeVerDadosSensiveis]);

  const clienteOptions = useMemo(() => {
    const map = new Map();
    for (const cli of clientes) {
      map.set(cli.id, {
        value: cli.id,
        label: cli.nome,
        color: cli.corSistema || "#3b82f6",
      });
    }
    for (const p of pagamentos) {
      if (p.clienteId && !map.has(p.clienteId)) {
        map.set(p.clienteId, {
          value: p.clienteId,
          label:
            p.clienteNome || (podeVerDadosSensiveis ? p.clienteId : "Cliente"),
          color: "#71717a",
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [clientes, pagamentos, podeVerDadosSensiveis]);

  const selectedApoioLabel = useMemo(() => {
    if (!selectedApoioId) return "";
    return (
      agenteOptions.find((o) => o.value === selectedApoioId)?.label ||
      selectedApoioId
    );
  }, [agenteOptions, selectedApoioId]);

  const selectedClienteLabel = useMemo(() => {
    if (!selectedClienteId) return "";
    return (
      clienteOptions.find((o) => o.value === selectedClienteId)?.label ||
      selectedClienteId
    );
  }, [clienteOptions, selectedClienteId]);

  const tipoOptions = useMemo(() => {
    const map = new Map();
    for (const p of pagamentos) {
      if (!p.tipo) continue;
      const val = String(p.tipo);
      const label = PAGAMENTO_TIPO_LABELS[val] || val;
      const prev = map.get(val);
      if (prev) prev.count += 1;
      else map.set(val, { value: val, label, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR")
    );
  }, [pagamentos]);

  const adicionaisOptions = useMemo(() => {
    const counts = { hora: 0, km: 0, extra: 0, sem_adicionais: 0 };
    for (const p of pagamentos) {
      const temHora = Boolean(p.horaAdicional);
      const temKm = Boolean(p.kmAdicional);
      const temExtra = Boolean(p.valorExtra);
      if (temHora) counts.hora += 1;
      if (temKm) counts.km += 1;
      if (temExtra) counts.extra += 1;
      if (!temHora && !temKm && !temExtra) counts.sem_adicionais += 1;
    }
    return ADICIONAIS_OPTIONS.map((opt) => ({
      ...opt,
      count: counts[opt.value] || 0,
    }));
  }, [pagamentos]);

  const nfOptions = useMemo(() => {
    const counts = { com_nf: 0, sem_nf: 0 };
    for (const p of pagamentos) {
      if (p.notaFiscalUrl) counts.com_nf += 1;
      else counts.sem_nf += 1;
    }
    return NF_OPTIONS.map((opt) => ({
      ...opt,
      count: counts[opt.value] || 0,
    }));
  }, [pagamentos]);

  const statusOptions = useMemo(() => {
    const map = new Map();
    for (const [key, label] of Object.entries(PAGAMENTO_STATUS_LABELS)) {
      map.set(key.toLowerCase(), {
        value: key.toLowerCase(),
        label,
        count: 0,
      });
    }
    for (const p of pagamentos) {
      const key = String(p.status || "pendente").toLowerCase();
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, {
          value: key,
          label: PAGAMENTO_STATUS_LABELS[p.status] || p.status || "Pendente",
          count: 1,
        });
      }
    }
    return Array.from(map.values()).filter(
      (opt) => opt.count > 0 || opt.value === "pendente" || opt.value === "lancado"
    );
  }, [pagamentos]);

  // Filtros de cabeçalho + busca textual rápida + ordenação sobre os itens carregados
  const filteredPagamentos = useMemo(() => {
    const term = normalizeSearchText(searchTerm).trim();
    const refTerm = normalizeSearchText(refFilter).trim();
    const tipoSet = new Set(tipoFilter);
    const adicionaisSet = new Set(adicionaisFilter);
    const nfSet = new Set(nfFilter);
    const statusSet = new Set(statusFilter);

    const list = pagamentos.filter((p) => {
      if (refTerm) {
        const refHaystack = normalizeSearchText(
          [
            p.ticketProtocolo,
            p.ticketId,
            p.sindicanciaNumero,
            p.sindicanciaPlaca,
            p.relatorioSiteNome,
            p.relatorioId,
            p.id,
          ].join(" ")
        );
        if (!refHaystack.includes(refTerm)) return false;
      }

      if (tipoSet.size > 0) {
        if (!p.tipo || !tipoSet.has(String(p.tipo))) return false;
      }

      if (adicionaisSet.size > 0) {
        const temHora = Boolean(p.horaAdicional);
        const temKm = Boolean(p.kmAdicional);
        const temExtra = Boolean(p.valorExtra);
        const semAdic = !temHora && !temKm && !temExtra;
        const matched =
          (adicionaisSet.has("hora") && temHora) ||
          (adicionaisSet.has("km") && temKm) ||
          (adicionaisSet.has("extra") && temExtra) ||
          (adicionaisSet.has("sem_adicionais") && semAdic);
        if (!matched) return false;
      }

      if (nfSet.size > 0) {
        const key = p.notaFiscalUrl ? "com_nf" : "sem_nf";
        if (!nfSet.has(key)) return false;
      }

      if (statusSet.size > 0) {
        const stKey = String(p.status || "pendente").toLowerCase();
        if (!statusSet.has(stKey)) return false;
      }

      if (!term) return true;
      const haystack = normalizeSearchText(
        [
          podeVerDadosSensiveis ? p.id : "",
          p.tipo,
          PAGAMENTO_TIPO_LABELS[p.tipo],
          p.apoioNome,
          p.apoioGrupo,
          p.apoioDocumento,
          p.apoioChavePix,
          podeVerDadosSensiveis ? p.apoioIdSci2 : "",
          p.clienteNome,
          p.diretoriaNome,
          p.objetivo,
          p.observacao,
          p.criadoPorNome,
          podeVerDadosSensiveis ? p.ticketId : "",
          p.ticketProtocolo,
          p.ticketTipoNome,
          p.sindicanciaNumero,
          p.sindicanciaPlaca,
          p.relatorioSiteNome,
          podeVerDadosSensiveis ? p.relatorioId : "",
        ].join(" ")
      );
      return haystack.includes(term);
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "valor_desc") {
        return (Number(b.valor) || 0) - (Number(a.valor) || 0);
      }
      if (sortBy === "valor_asc") {
        return (Number(a.valor) || 0) - (Number(b.valor) || 0);
      }
      const tA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const tB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return sortBy === "criado_asc" ? tA - tB : tB - tA;
    });
    return sorted;
  }, [
    pagamentos,
    searchTerm,
    refFilter,
    tipoFilter,
    adicionaisFilter,
    nfFilter,
    statusFilter,
    sortBy,
    podeVerDadosSensiveis,
  ]);

  // Paginação (20 itens por página)
  const totalPages = Math.max(
    1,
    Math.ceil(filteredPagamentos.length / PAGE_SIZE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedItems = useMemo(() => {
    const startIdx = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredPagamentos.slice(startIdx, startIdx + PAGE_SIZE);
  }, [filteredPagamentos, safeCurrentPage]);

  // KPIs da Mini-Dashboard (reflete a UEN ativa + filtros aplicados)
  const kpis = useMemo(() => {
    let valorTotal = 0;
    let valorExtraTotal = 0;
    let qtdPendentes = 0;
    let qtdComExtra = 0;
    let qtdComNf = 0;
    let horasAdicionaisTotal = 0;
    let kmAdicionaisTotal = 0;

    for (const p of filteredPagamentos) {
      valorTotal += typeof p.valor === "number" ? p.valor : 0;
      if (String(p.status || "pendente").toLowerCase() === "pendente") {
        qtdPendentes += 1;
      }
      if (p.valorExtra) {
        qtdComExtra += 1;
        valorExtraTotal +=
          typeof p.valorExtraQtd === "number" ? p.valorExtraQtd : 0;
      }
      if (p.horaAdicional) {
        horasAdicionaisTotal +=
          typeof p.horaAdicionalQtd === "number" ? p.horaAdicionalQtd : 0;
      }
      if (p.kmAdicional) {
        kmAdicionaisTotal +=
          typeof p.kmAdicionalQtd === "number" ? p.kmAdicionalQtd : 0;
      }
      if (p.notaFiscalUrl) {
        qtdComNf += 1;
      }
    }

    const total = filteredPagamentos.length;
    const ticketMedio = total > 0 ? valorTotal / total : 0;

    return {
      total,
      valorTotal: Math.round(valorTotal * 100) / 100,
      ticketMedio: Math.round(ticketMedio * 100) / 100,
      valorExtraTotal: Math.round(valorExtraTotal * 100) / 100,
      qtdPendentes,
      qtdComExtra,
      qtdComNf,
      horasAdicionaisTotal,
      kmAdicionaisTotal,
    };
  }, [filteredPagamentos]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      selectedApoioId ||
      selectedClienteId ||
      periodoAtivo ||
      refFilter.trim() ||
      tipoFilter.length > 0 ||
      adicionaisFilter.length > 0 ||
      nfFilter.length > 0 ||
      statusFilter.length > 0 ||
      sortBy !== "criado_desc"
  );

  const handleSelectTab = (uenId) => {
    if (uenId === activeUen) return;
    setActiveUen(uenId);
    setCurrentPage(1);
    setSelectedPagamento(null);
  };

  const handleClearFilters = () => {
    setSearchTerm("");
    setSelectedApoioId("");
    setSelectedClienteId("");
    setPeriodoAtivo(null);
    setDraftInicio("");
    setDraftFim("");
    setRefFilter("");
    setTipoFilter([]);
    setAdicionaisFilter([]);
    setNfFilter([]);
    setStatusFilter([]);
    setSortBy("criado_desc");
    setCurrentPage(1);
  };

  const aplicarPeriodoRapido = (preset, onDone) => {
    const hojeKey = getTodayDateKeySaoPaulo();
    let inicio = hojeKey;
    let fim = hojeKey;

    if (preset === "7d") {
      inicio = shiftDateKey(hojeKey, -6);
    } else if (preset === "30d") {
      inicio = shiftDateKey(hojeKey, -29);
    } else if (preset === "mes") {
      const [y, m] = hojeKey.split("-").map(Number);
      inicio = toDateKey(y, m - 1, 1);
    }

    setDraftInicio(inicio);
    setDraftFim(fim);
    setPeriodoAtivo({ inicio, fim });
    setCurrentPage(1);
    onDone?.();
  };

  const colSpanCount = podeLancarAlgum ? 8 : 7;

  const activeTabMeta =
    UEN_TABS.find((t) => t.id === activeUen) || UEN_TABS[0];
  const totalBancoUen = contagensUen?.[activeUen] ?? 0;
  // Solicita confirmação do lançamento soft
  const handleRequestLancarSoft = useCallback(
    (pag) => {
      if (!pag?.id) return;
      if (!podeLancarSoft) {
        toast.error(
          "Você não possui permissão para realizar lançamento soft."
        );
        return;
      }
      if (String(pag.status || "").toLowerCase() === "lancado") {
        toast.info("Este pagamento já está com status Lançado.");
        return;
      }
      setSoftConfirmPagamento(pag);
    },
    [podeLancarSoft]
  );

  // Executa o lançamento soft no backend
  const handleConfirmLancarSoft = useCallback(async () => {
    const pag = softConfirmPagamento;
    if (!pag?.id || lancandoId) return;

    setLancandoId(pag.id);
    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pagamentoId: pag.id,
          modo: "soft",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error || "Não foi possível realizar o lançamento soft."
        );
      }

      const atualizado = data?.pagamento;
      if (atualizado?.id) {
        setPagamentos((prev) =>
          prev.map((item) => (item.id === atualizado.id ? atualizado : item))
        );
        setSelectedPagamento((prev) =>
          prev?.id === atualizado.id ? atualizado : prev
        );
      }
      setSoftConfirmPagamento(null);
      toast.success("Pagamento marcado como Lançado (Soft)!");
    } catch (error) {
      toast.error(
        error?.message || "Não foi possível realizar o lançamento soft."
      );
    } finally {
      setLancandoId(null);
    }
  }, [apiFetch, lancandoId, softConfirmPagamento]);

  // Lançamento oficial SCi2 (integração será conectada na próxima etapa)
  const handleLancarSci2 = useCallback(
    (pag) => {
      if (!pag?.id) return;
      if (!podeLancarSci2) {
        toast.error(
          "Você não possui permissão para realizar lançamento oficial no SCi2."
        );
        return;
      }
      if (String(pag.status || "").toLowerCase() === "lancado") {
        toast.info("Este pagamento já está com status Lançado.");
        return;
      }
      toast.info(
        "O lançamento oficial no SCi2 será integrado na próxima etapa."
      );
    },
    [podeLancarSci2]
  );

  const startRange =
    filteredPagamentos.length === 0 ? 0 : (safeCurrentPage - 1) * PAGE_SIZE + 1;
  const endRange = Math.min(
    safeCurrentPage * PAGE_SIZE,
    filteredPagamentos.length
  );

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="lancamentos-header"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-5 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Financeiro — Lançamentos
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Acompanhamento de solicitações de pagamento por UEN (Sindicância,
                Telecom e Investigações Diversas).
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Tooltip content="Atualizar listagem e contadores">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || refreshing}
              onClick={() => setRefreshTick((prev) => prev + 1)}
              className="h-9 gap-1.5"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
              />
              Atualizar
            </Button>
          </Tooltip>
        </div>
      </motion.div>

      {/* 3 Tabs Padrão por UEN */}
      <div
        data-tour="lancamentos-uen-tabs"
        className="flex flex-wrap items-center gap-2"
      >
        {UEN_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeUen === tab.id;
          const count = contagensUen?.[tab.id] ?? 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer",
                isActive
                  ? tab.activeClass
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  isActive ? tab.accentIcon : "text-zinc-400"
                )}
              />
              <span>{tab.label}</span>
              <span className="font-mono text-[11px] opacity-70">
                {tab.sigla}
              </span>
              <span
                className={cn(
                  "inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums",
                  isActive
                    ? tab.badgeActiveClass
                    : "bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Mini-Dashboard (KPIs da UEN / Filtros ativos) */}
      <div
        data-tour="lancamentos-kpis"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Valor Total ({activeTabMeta.sigla})
              </span>
              <p className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatReaisBrl(kpis.valorTotal)}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Ticket médio:{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {formatReaisBrl(kpis.ticketMedio)}
                </strong>
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Coins className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Solicitações Exibidas
              </span>
              <p className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 tabular-nums">
                {kpis.total}
                {!hasActiveFilters && totalBancoUen > kpis.total && (
                  <span className="text-xs font-normal text-zinc-400 ml-1.5">
                    de {totalBancoUen}
                  </span>
                )}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Pendentes:{" "}
                <strong className="text-amber-600 dark:text-amber-400">
                  {kpis.qtdPendentes}
                </strong>
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
              <TrendingUp className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Valores Extras
              </span>
              <p className="text-2xl font-bold tracking-tight text-purple-600 dark:text-purple-400 tabular-nums">
                {formatReaisBrl(kpis.valorExtraTotal)}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Em{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {kpis.qtdComExtra}
                </strong>{" "}
                solicitação(ões)
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-purple-500/25 bg-purple-500/10 text-purple-600 dark:text-purple-400 shrink-0">
              <Receipt className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Adicionais &amp; Notas Fiscais
              </span>
              <div className="flex flex-wrap items-baseline gap-2.5 pt-0.5">
                <span className="text-lg font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  +{kpis.horasAdicionaisTotal}h
                </span>
                <span className="text-zinc-300 dark:text-zinc-700">•</span>
                <span className="text-lg font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  +{kpis.kmAdicionaisTotal} km
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Com NF anexada:{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {kpis.qtdComNf}/{kpis.total}
                </strong>
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
              <FileText className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabela de Pagamentos com Filtros nos Cabeçalhos */}
      <Card
        data-tour="lancamentos-tabela"
        className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 overflow-hidden"
      >
        {/* Barra compacta: Contador, Dica, Busca Rápida e Chips de Filtros Ativos */}
        <div
          data-tour="lancamentos-filtros"
          className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 space-y-2.5"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                Exibindo{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {filteredPagamentos.length}
                </strong>
                {hasActiveFilters && filteredPagamentos.length !== pagamentos.length ? (
                  <>
                    {" "}
                    de{" "}
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {pagamentos.length}
                    </strong>{" "}
                    carregado(s)
                  </>
                ) : (
                  <> pagamento(s)</>
                )}{" "}
                — {activeTabMeta.label} ({activeTabMeta.sigla})
              </span>
              <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                <Filter className="h-3 w-3" />
                Clique nos cabeçalhos da tabela para filtrar
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative w-full sm:w-72">
                <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Busca rápida..."
                  className="h-8 pl-8 pr-7 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-emerald-500"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      setCurrentPage(1);
                    }}
                    aria-label="Limpar busca rápida"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearFilters}
                  className="h-8 px-2.5 text-xs text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400 shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  Limpar
                </Button>
              )}
            </div>
          </div>

          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80 text-[11px]">
              <span className="text-zinc-500 dark:text-zinc-400 mr-1">
                Filtros ativos:
              </span>

              {periodoAtivo && (
                <TableFilterChip
                  accent="emerald"
                  onRemove={() => {
                    setPeriodoAtivo(null);
                    setDraftInicio("");
                    setDraftFim("");
                    setCurrentPage(1);
                  }}
                >
                  <span>
                    Período:{" "}
                    {periodoAtivo.inicio === periodoAtivo.fim
                      ? formatDateBr(periodoAtivo.inicio)
                      : `${formatDateBr(periodoAtivo.inicio)} → ${formatDateBr(
                          periodoAtivo.fim
                        )}`}
                  </span>
                </TableFilterChip>
              )}

              {refFilter.trim() && (
                <TableFilterChip
                  accent="emerald"
                  onRemove={() => {
                    setRefFilter("");
                    setCurrentPage(1);
                  }}
                >
                  <span>Ref.: {refFilter.trim()}</span>
                </TableFilterChip>
              )}

              {selectedApoioId && (
                <TableFilterChip
                  accent="emerald"
                  onRemove={() => {
                    setSelectedApoioId("");
                    setCurrentPage(1);
                  }}
                >
                  <span className="max-w-[180px] truncate">
                    {isNstTab ? "Técnico" : "Agente"}: {selectedApoioLabel}
                  </span>
                </TableFilterChip>
              )}

              {selectedClienteId && (
                <TableFilterChip
                  accent="emerald"
                  onRemove={() => {
                    setSelectedClienteId("");
                    setCurrentPage(1);
                  }}
                >
                  <span className="max-w-[180px] truncate">
                    Cliente: {selectedClienteLabel}
                  </span>
                </TableFilterChip>
              )}

              {tipoFilter.map((val) => (
                <TableFilterChip
                  key={`chip-tipo-${val}`}
                  accent="emerald"
                  onRemove={() => toggleArrayFilter(setTipoFilter, val)}
                >
                  <span>Tipo: {PAGAMENTO_TIPO_LABELS[val] || val}</span>
                </TableFilterChip>
              ))}

              {adicionaisFilter.map((val) => (
                <TableFilterChip
                  key={`chip-adic-${val}`}
                  accent="emerald"
                  onRemove={() => toggleArrayFilter(setAdicionaisFilter, val)}
                >
                  <span>
                    {ADICIONAIS_OPTIONS.find((o) => o.value === val)?.label ||
                      val}
                  </span>
                </TableFilterChip>
              ))}

              {nfFilter.map((val) => (
                <TableFilterChip
                  key={`chip-nf-${val}`}
                  accent="emerald"
                  onRemove={() => toggleArrayFilter(setNfFilter, val)}
                >
                  <span>
                    {NF_OPTIONS.find((o) => o.value === val)?.label || val}
                  </span>
                </TableFilterChip>
              ))}

              {statusFilter.map((val) => {
                const label =
                  statusOptions.find((o) => o.value === val)?.label || val;
                return (
                  <TableFilterChip
                    key={`chip-st-${val}`}
                    accent="emerald"
                    onRemove={() => toggleArrayFilter(setStatusFilter, val)}
                  >
                    <span>Status: {label}</span>
                  </TableFilterChip>
                );
              })}

              {sortBy !== "criado_desc" && (
                <TableFilterChip
                  variant="neutral"
                  onRemove={() => {
                    setSortBy("criado_desc");
                    setCurrentPage(1);
                  }}
                >
                  <ArrowDownUp className="h-3 w-3" />
                  <span>
                    {SORT_OPTIONS.find((o) => o.value === sortBy)?.label}
                  </span>
                </TableFilterChip>
              )}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-zinc-50/80 dark:bg-zinc-900/60">
              <TableRow className="border-zinc-200 dark:border-zinc-800">
                <TableHead>
                  <HeaderFilterPopover
                    accent="emerald"
                    label="Referência"
                    active={Boolean(refFilter.trim())}
                    activeCount={refFilter.trim() ? 1 : 0}
                  >
                    {({ close }) => (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Filtrar Referência
                          </span>
                          {refFilter && (
                            <button
                              type="button"
                              onClick={() => {
                                setRefFilter("");
                                setCurrentPage(1);
                              }}
                              className="text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400 cursor-pointer"
                            >
                              Limpar
                            </button>
                          )}
                        </div>

                        <div className="relative">
                          <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={refFilter}
                            onChange={(e) => {
                              setRefFilter(e.target.value);
                              setCurrentPage(1);
                            }}
                            placeholder="Protocolo, sind., placa ou site..."
                            className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                          {refFilter && (
                            <button
                              type="button"
                              onClick={() => {
                                setRefFilter("");
                                setCurrentPage(1);
                              }}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 flex justify-end">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={close}
                            className="h-7 px-2.5 text-xs"
                          >
                            Fechar
                          </Button>
                        </div>
                      </div>
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="emerald"
                    label={isNstTab ? "Técnico" : "Apoio (Agente)"}
                    active={Boolean(selectedApoioId)}
                    activeCount={selectedApoioId ? 1 : 0}
                    widthClass="w-80"
                    popoverWidth={320}
                  >
                    {({ close }) => (
                      <SingleSelectHeaderFilterContent
                        accent="emerald"
                        title={
                          isNstTab
                            ? "Filtrar por Técnico"
                            : "Filtrar por Agente (Apoio)"
                        }
                        options={agenteOptions}
                        selectedValue={selectedApoioId}
                        loading={loadingFiltros}
                        searchable
                        searchPlaceholder={
                          isNstTab
                            ? "Buscar técnico, documento ou PIX..."
                            : podeVerDadosSensiveis
                            ? "Buscar agente, grupo ou SCi2..."
                            : "Buscar agente ou grupo..."
                        }
                        emptyText={
                          isNstTab
                            ? "Nenhum técnico encontrado."
                            : "Nenhum agente encontrado."
                        }
                        onSelect={(val) => {
                          setSelectedApoioId(val || "");
                          setCurrentPage(1);
                          close();
                        }}
                        onClear={() => {
                          setSelectedApoioId("");
                          setCurrentPage(1);
                          close();
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="emerald"
                    label="Cliente / Diretoria"
                    active={Boolean(selectedClienteId)}
                    activeCount={selectedClienteId ? 1 : 0}
                    widthClass="w-80"
                    popoverWidth={320}
                  >
                    {({ close }) => (
                      <SingleSelectHeaderFilterContent
                        accent="emerald"
                        title="Filtrar por Cliente"
                        options={clienteOptions}
                        selectedValue={selectedClienteId}
                        loading={loadingFiltros}
                        searchable
                        searchPlaceholder="Buscar cliente..."
                        emptyText="Nenhum cliente encontrado."
                        onSelect={(val) => {
                          setSelectedClienteId(val || "");
                          setCurrentPage(1);
                          close();
                        }}
                        onClear={() => {
                          setSelectedClienteId("");
                          setCurrentPage(1);
                          close();
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="emerald"
                    label="Objetivo & Adicionais"
                    active={tipoFilter.length > 0 || adicionaisFilter.length > 0}
                    activeCount={tipoFilter.length + adicionaisFilter.length}
                    widthClass="w-[500px]"
                    popoverWidth={500}
                  >
                    {({ close }) => (
                      <DualCheckboxHeaderFilterContent
                        accent="emerald"
                        left={{
                          title: "Tipo",
                          options: tipoOptions,
                          selectedValues: tipoFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setTipoFilter, val),
                          onClear: () => {
                            setTipoFilter([]);
                            setCurrentPage(1);
                          },
                          emptyText: "Nenhum tipo nos itens carregados.",
                        }}
                        right={{
                          title: "Adicionais",
                          options: adicionaisOptions,
                          selectedValues: adicionaisFilter,
                          onToggleValue: (val) =>
                            toggleArrayFilter(setAdicionaisFilter, val),
                          onClear: () => {
                            setAdicionaisFilter([]);
                            setCurrentPage(1);
                          },
                        }}
                        onClearAll={() => {
                          setTipoFilter([]);
                          setAdicionaisFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="emerald"
                    label="Valor"
                    active={
                      nfFilter.length > 0 ||
                      sortBy === "valor_desc" ||
                      sortBy === "valor_asc"
                    }
                    activeCount={nfFilter.length}
                  >
                    {({ close }) => (
                      <CheckboxHeaderFilterContent
                        accent="emerald"
                        title="Nota Fiscal & Ordenação"
                        options={nfOptions}
                        selectedValues={nfFilter}
                        onToggleValue={(val) =>
                          toggleArrayFilter(setNfFilter, val)
                        }
                        onClear={() => {
                          setNfFilter([]);
                          if (sortBy === "valor_desc" || sortBy === "valor_asc") {
                            setSortBy("criado_desc");
                          }
                          setCurrentPage(1);
                        }}
                        onClose={close}
                        extraTopContent={
                          <div className="space-y-1 pb-2 border-b border-zinc-100 dark:border-zinc-800/80">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                              Ordenação por valor
                            </span>
                            {VALOR_SORT_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setSortBy((prev) =>
                                    prev === opt.value
                                      ? "criado_desc"
                                      : opt.value
                                  );
                                  setCurrentPage(1);
                                }}
                                className={cn(
                                  "flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors cursor-pointer",
                                  sortBy === opt.value
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                                    : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                                )}
                              >
                                <span className="flex items-center gap-1.5">
                                  <ArrowDownUp className="h-3 w-3" />
                                  {opt.label}
                                </span>
                                {sortBy === opt.value && (
                                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                )}
                              </button>
                            ))}
                          </div>
                        }
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="emerald"
                    label="Solicitação"
                    active={Boolean(periodoAtivo) || sortBy === "criado_asc"}
                    activeCount={periodoAtivo ? 1 : 0}
                    widthClass="w-[336px]"
                    popoverWidth={336}
                    onOpenChange={(isOpen) => {
                      if (isOpen) {
                        setDraftInicio(periodoAtivo?.inicio || "");
                        setDraftFim(periodoAtivo?.fim || "");
                      }
                    }}
                  >
                    {({ close }) => (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {PERIOD_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => aplicarPeriodoRapido(preset.id, close)}
                              className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-emerald-300 cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>

                        <PeriodCalendar
                          mode="range"
                          accent="emerald"
                          title="Período (De – Até)"
                          inicio={draftInicio}
                          fim={draftFim}
                          maxDays={MAX_PERIODO_DIAS}
                          hasActivePeriod={Boolean(periodoAtivo)}
                          className="w-full border-0 shadow-none p-0 bg-transparent dark:bg-transparent"
                          onSelectRange={({ inicio, fim }) => {
                            setDraftInicio(inicio);
                            setDraftFim(fim);
                          }}
                          onApply={({ inicio, fim }) => {
                            setPeriodoAtivo({ inicio, fim });
                            setCurrentPage(1);
                            close();
                          }}
                          onClear={() => {
                            setPeriodoAtivo(null);
                            setDraftInicio("");
                            setDraftFim("");
                            setCurrentPage(1);
                            close();
                          }}
                          onClose={close}
                          onExceedMaxDays={(limit) =>
                            toast.warning(
                              `Selecione um período de no máximo ${limit} dias.`
                            )
                          }
                        />

                        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 space-y-1">
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                            Ordenação por data
                          </span>
                          {DATA_SORT_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setSortBy(opt.value);
                                setCurrentPage(1);
                              }}
                              className={cn(
                                "flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors cursor-pointer",
                                sortBy === opt.value
                                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                                  : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                              )}
                            >
                              <span className="flex items-center gap-1.5">
                                <ArrowDownUp className="h-3 w-3" />
                                {opt.label}
                              </span>
                              {sortBy === opt.value && (
                                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                <TableHead>
                  <HeaderFilterPopover
                    accent="emerald"
                    label="Status"
                    active={statusFilter.length > 0}
                    activeCount={statusFilter.length}
                  >
                    {({ close }) => (
                      <CheckboxHeaderFilterContent
                        accent="emerald"
                        title="Filtrar por Status"
                        options={statusOptions}
                        selectedValues={statusFilter}
                        onToggleValue={(val) =>
                          toggleArrayFilter(setStatusFilter, val)
                        }
                        onClear={() => {
                          setStatusFilter([]);
                          setCurrentPage(1);
                        }}
                        onClose={close}
                      />
                    )}
                  </HeaderFilterPopover>
                </TableHead>

                {podeLancarAlgum && (
                  <TableHead className="text-right">Ações</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={colSpanCount} className="h-52 text-center">
                    <div className="flex flex-col items-center justify-center gap-3 text-zinc-500">
                      <Loader2 className="h-7 w-7 animate-spin text-emerald-500" />
                      <span className="text-xs font-medium">
                        Carregando pagamentos de {activeTabMeta.label} ({activeTabMeta.sigla})...
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredPagamentos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={colSpanCount} className="h-52 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 px-4 max-w-md mx-auto">
                      <Coins className="h-9 w-9 text-zinc-300 dark:text-zinc-700" />
                      <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                        Nenhum pagamento encontrado em {activeTabMeta.label} ({activeTabMeta.sigla})
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {hasActiveFilters
                          ? "Tente ajustar ou limpar os filtros nos cabeçalhos ou a busca rápida."
                          : "Ainda não há solicitações de pagamento registradas para esta UEN."}
                      </p>
                      {hasActiveFilters && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={handleClearFilters}
                          className="mt-1"
                        >
                          Limpar filtros
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((pag) => {
                  const isTicket =
                    pag.origem === PAGAMENTO_ORIGENS.TICKET ||
                    Boolean(pag.ticketId);
                  const isSindicancia =
                    pag.origem === PAGAMENTO_ORIGENS.SINDICANCIA ||
                    Boolean(pag.sindicanciaId);
                  const isRelatorio =
                    pag.origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO ||
                    Boolean(pag.relatorioId);
                  const statusLabel =
                    PAGAMENTO_STATUS_LABELS[pag.status] ||
                    pag.status ||
                    "Pendente";
                  const isLancado =
                    String(pag.status || "").toLowerCase() === "lancado";
                  const isPendente =
                    !pag.status ||
                    String(pag.status).toLowerCase() === "pendente";

                  return (
                    <TableRow
                      key={pag.id}
                      onClick={() => setSelectedPagamento(pag)}
                      className="cursor-pointer"
                    >
                      {/* Coluna 1: Referência (com link direto pro Ticket aberto!) */}
                      <TableCell className="py-3">
                        {isTicket ? (
                          <div className="space-y-1 max-w-[230px]">
                            <div className="flex items-center gap-1.5">
                              <Ticket className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                              <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                                {pag.ticketProtocolo || "Ticket"}
                              </span>
                            </div>
                            {pag.ticketId && (
                              <Link
                                href={`/tickets/interno/tratativas/${encodeURIComponent(
                                  pag.ticketId
                                )}`}
                                onClick={(e) => e.stopPropagation()}
                                title="Abrir tratativa do ticket"
                                className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300 transition-colors"
                              >
                                <span className="truncate max-w-[160px]">
                                  {podeVerDadosSensiveis
                                    ? `#${pag.ticketId}`
                                    : "Abrir ticket"}
                                </span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                              </Link>
                            )}
                            {pag.ticketTipoNome && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {pag.ticketTipoNome}
                              </p>
                            )}
                          </div>
                        ) : isSindicancia ? (
                          <div className="space-y-1 max-w-[210px]">
                            <div className="flex items-center gap-1.5">
                              <FileSearch className="h-3.5 w-3.5 text-red-500 shrink-0" />
                              <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                                Sind. #{pag.sindicanciaNumero ?? "—"}
                              </span>
                            </div>
                            {pag.sindicanciaPlaca && (
                              <span className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                                {pag.sindicanciaPlaca}
                              </span>
                            )}
                          </div>
                        ) : isRelatorio ? (
                          <div className="space-y-1 max-w-[220px]">
                            <div className="flex items-center gap-1.5">
                              <Wrench className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                              {pag.relatorioId ? (
                                <Link
                                  href={`/inteligencia/telecom/manutencao/relatorios/${encodeURIComponent(
                                    pag.relatorioId
                                  )}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400 truncate"
                                  title="Abrir relatório de manutenção"
                                >
                                  <span className="truncate">
                                    {pag.relatorioSiteNome || "Relatório"}
                                  </span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </Link>
                              ) : (
                                <span className="text-xs font-bold truncate">
                                  {pag.relatorioSiteNome || "Relatório"}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              Relatório de Manutenção
                            </p>
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-zinc-500">
                            {podeVerDadosSensiveis ? pag.id : "Pagamento"}
                          </span>
                        )}
                      </TableCell>

                      {/* Coluna 2: Apoio / Técnico */}
                      <TableCell className="py-3">
                        <div className="space-y-0.5 max-w-[210px]">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {pag.apoioNome || "—"}
                          </p>
                          {pag.apoioTipo === "tecnico" || isRelatorio ? (
                            <>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate font-mono">
                                {pag.apoioChavePix
                                  ? `PIX: ${pag.apoioChavePix}`
                                  : pag.apoioDocumento
                                  ? `Doc: ${pag.apoioDocumento}`
                                  : "Técnico"}
                              </p>
                              {pag.apoioChavePix && pag.apoioDocumento && (
                                <p className="font-mono text-[10px] text-zinc-400 truncate">
                                  Doc: {pag.apoioDocumento}
                                </p>
                              )}
                            </>
                          ) : (
                            <>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {pag.apoioGrupo || "Sem grupo"}
                              </p>
                              {podeVerDadosSensiveis && (
                                <p className="font-mono text-[10px] text-zinc-400">
                                  SCi2 #{pag.apoioIdSci2 ?? "—"}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </TableCell>

                      {/* Coluna 3: Cliente / Diretoria */}
                      <TableCell className="py-3">
                        <div className="space-y-0.5 max-w-[190px]">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {pag.clienteNome || "—"}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {pag.diretoriaNome || "—"}
                          </p>
                        </div>
                      </TableCell>

                      {/* Coluna 4: Objetivo & Adicionais */}
                      <TableCell className="py-3">
                        <div className="space-y-1.5 max-w-[260px]">
                          <div className="flex flex-wrap items-center gap-1">
                            {pag.tipo && (
                              <span className="inline-flex items-center rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                                {PAGAMENTO_TIPO_LABELS[pag.tipo] || pag.tipo}
                              </span>
                            )}
                          </div>
                          <p
                            className="text-xs text-zinc-800 dark:text-zinc-200 line-clamp-2"
                            title={pag.objetivo}
                          >
                            {pag.objetivo || "—"}
                          </p>
                          {(pag.inicio || pag.fim) && (
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {formatDateTimeShort(pag.inicio)} →{" "}
                              {formatDateTimeShort(pag.fim)}
                            </p>
                          )}
                          {(pag.horaAdicional ||
                            pag.kmAdicional ||
                            pag.valorExtra) && (
                            <div className="flex flex-wrap gap-1">
                              {pag.horaAdicional && (
                                <span className="inline-flex items-center gap-0.5 rounded border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                                  <Clock className="h-2.5 w-2.5" />+
                                  {pag.horaAdicionalQtd}h
                                </span>
                              )}
                              {pag.kmAdicional && (
                                <span className="inline-flex items-center gap-0.5 rounded border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                                  <Navigation className="h-2.5 w-2.5" />+
                                  {pag.kmAdicionalQtd}km
                                </span>
                              )}
                              {pag.valorExtra && (
                                <span className="inline-flex items-center gap-0.5 rounded border border-purple-500/30 bg-purple-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                                  <Receipt className="h-2.5 w-2.5" />
                                  {formatReaisBrl(pag.valorExtraQtd)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </TableCell>

                      {/* Coluna 5: Valor + NF */}
                      <TableCell className="py-3 whitespace-nowrap">
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {formatReaisBrl(pag.valor)}
                          </p>
                          {pag.notaFiscalUrl ? (
                            <a
                              href={pag.notaFiscalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                              title="Abrir Nota Fiscal"
                            >
                              <FileText className="h-2.5 w-2.5" />
                              NF
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : (
                            <span className="text-[10px] text-zinc-400">
                              Sem NF
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Coluna 6: Data / Solicitante */}
                      <TableCell className="py-3 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 tabular-nums">
                            {formatDateTimeShort(pag.criadoEm)}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[150px]">
                            {pag.criadoPorNome || pag.criadoPorEmail || "—"}
                          </p>
                        </div>
                      </TableCell>

                      {/* Coluna 7: Status */}
                      <TableCell className="py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                            getPagamentoStatusBadgeClass(pag.status)
                          )}
                        >
                          {isLancado && (
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                          )}
                          {isPendente && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                          )}
                          {statusLabel}
                        </span>
                      </TableCell>

                      {/* Coluna 8: Lançamento (Soft / SCi2) */}
                      {podeLancarAlgum && (
                        <TableCell
                          className="py-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isLancado ? (
                            <Tooltip
                              content={
                                pag.lancadoPor || pag.lancadoEm
                                  ? `Lançado por ${pag.lancadoPor || "—"} em ${formatDateTimeShort(pag.lancadoEm)}`
                                  : "Pagamento lançado"
                              }
                            >
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600 bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white shadow-xs">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {pag.lancamentoTipo === "sci2"
                                  ? "Lançado · SCi2"
                                  : "Lançado · Soft"}
                              </span>
                            </Tooltip>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {podeLancarSoft && (
                                <Tooltip content="Lançamento Soft (altera status para Lançado)">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={lancandoId === pag.id}
                                    onClick={() => handleRequestLancarSoft(pag)}
                                    className="h-8 px-2.5 text-xs border-emerald-500 bg-zinc-950 text-emerald-400 hover:bg-emerald-950/60 hover:text-emerald-300 hover:border-emerald-400 dark:border-emerald-500/80 dark:bg-zinc-950 dark:text-emerald-400 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300"
                                  >
                                    {lancandoId === pag.id ? (
                                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                    ) : (
                                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                    )}
                                    Soft
                                  </Button>
                                </Tooltip>
                              )}

                              {podeLancarSci2 && (
                                <Tooltip content="Lançamento Oficial no SCi2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={lancandoId === pag.id}
                                    onClick={() => handleLancarSci2(pag)}
                                    className="h-8 px-2.5 text-xs bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                                  >
                                    <Send className="h-3.5 w-3.5 mr-1" />
                                    SCi2
                                  </Button>
                                </Tooltip>
                              )}
                            </div>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Rodapé de Paginação (20 por página) + Carregar mais (+20 do banco) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-zinc-500 dark:text-zinc-400">
            {!loading && filteredPagamentos.length > 0 ? (
              <span>
                Mostrando{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {startRange}–{endRange}
                </strong>{" "}
                de{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {filteredPagamentos.length}
                </strong>{" "}
                carregado(s)
              </span>
            ) : (
              <span>
                {loading ? "Carregando..." : "0 registro(s) exibido(s)"}
              </span>
            )}
            {hasMore && !loading && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loadingMore || refreshing}
                onClick={handleLoadMore}
                className="h-7 px-2.5 text-[11px] border-emerald-500/35 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    Carregando...
                  </>
                ) : (
                  <>
                    <Download className="h-3 w-3 mr-1" />
                    Carregar mais (+{MORE_DB_LIMIT})
                  </>
                )}
              </Button>
            )}
          </div>

          {!loading && filteredPagamentos.length > 0 && (
            <div className="flex items-center justify-end gap-2">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Página{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {safeCurrentPage}
                </strong>{" "}
                de{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {totalPages}
                </strong>
              </span>
              <div className="inline-flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safeCurrentPage <= 1}
                  onClick={() =>
                    setCurrentPage((prev) => Math.max(1, prev - 1))
                  }
                  className="h-8 px-2.5 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
                  Anterior
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() =>
                    setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                  }
                  className="h-8 px-2.5 text-xs"
                >
                  Próxima
                  <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Sheet de Detalhes Completos do Pagamento */}
      <PagamentoDetalheSheet
        pagamento={selectedPagamento}
        onClose={() => setSelectedPagamento(null)}
        podeVerDadosSensiveis={podeVerDadosSensiveis}
        podeLancarSoft={podeLancarSoft}
        podeLancarSci2={podeLancarSci2}
        onLancarSoft={handleRequestLancarSoft}
        onLancarSci2={handleLancarSci2}
        lancandoId={lancandoId}
      />

      {/* Modal de Confirmação do Lançamento Soft */}
      <AnimatePresence>
        {podeLancarSoft && softConfirmPagamento && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            onClick={() => {
              if (!lancandoId) setSoftConfirmPagamento(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                    Confirmar Lançamento Soft
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    O status deste pagamento será alterado para{" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      Lançado
                    </strong>{" "}
                    e o seu usuário e data/hora serão registrados (sem envio ao
                    SCi2).
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Apoio</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {softConfirmPagamento.apoioNome || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Cliente</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {softConfirmPagamento.clienteNome || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Valor</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatReaisBrl(softConfirmPagamento.valor)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(lancandoId)}
                  onClick={() => setSoftConfirmPagamento(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={Boolean(lancandoId)}
                  onClick={handleConfirmLancarSoft}
                  className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  {lancandoId ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Lançando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                      Confirmar Lançamento
                    </>
                  )}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
