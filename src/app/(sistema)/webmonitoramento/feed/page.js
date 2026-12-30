"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Newspaper,
  Smile,
  Package,
  Globe,
  Building2,
  Layers,
  MapPin,
  Calendar,
  Search,
  RefreshCw,
  Loader2,
  ShieldAlert,
  AlertCircle,
  RotateCcw,
  Check,
  Sparkles,
  ExternalLink,
  Clock,
  CheckCheck,
  ChevronDown,
  Inbox,
  Pencil,
  ShoppingBag,
  Store,
  TrendingDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { FeedItemCard } from "@/components/webmonitoramento/feed/feed-item-card";

const API_FEED = "/api/webmonitoramento/feed";
const API_FEED_STREAM = "/api/webmonitoramento/feed/stream";
const PAGE_BATCH_SIZE = 25;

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

const PERIOD_PRESETS = [
  { id: "7d", label: "Últimos 7 dias", days: 7 },
  { id: "15d", label: "Últimos 15 dias", days: 15 },
  { id: "30d", label: "Últimos 30 dias", days: 30 },
  { id: "60d", label: "Últimos 60 dias", days: 60 },
  { id: "custom", label: "Personalizado", days: null },
];

const SENTIMENTO_OPTIONS = [
  { value: "POSITIVO", label: "Positivo", color: "#10b981" },
  { value: "NEUTRO", label: "Neutro", color: "#94a3b8" },
  { value: "NEGATIVO", label: "Negativo", color: "#ef4444" },
];

const EMPTY_FILTERS = {
  uf: "",
  apenasCidadesInteresse: false,
  fonte: "",
  classificacao: "",
  sentimento: "",
  busca: "",
};

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const UF_NAME_MAP = new Map(BRASIL_UFS.map((u) => [u.sigla, u.nome]));

function computeDateRangeForDays(days) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const endStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const start = new Date(now);
  start.setDate(start.getDate() - Math.max(days - 1, 0));
  const startStr = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;

  return { de: startStr, ate: endStr };
}

function matchesAnyCidadeInteresse(item, cidadesInteresse) {
  if (!Array.isArray(cidadesInteresse) || cidadesInteresse.length === 0) {
    return false;
  }
  const itemCidadeUf = (item.cidadeUf || "").trim().toLocaleLowerCase("pt-BR");
  const itemCidade = (item.cidade || "").trim().toLocaleLowerCase("pt-BR");

  for (const rawAlvo of cidadesInteresse) {
    const alvo = String(rawAlvo || "").trim().toLocaleLowerCase("pt-BR");
    if (!alvo) continue;
    if (itemCidadeUf && itemCidadeUf === alvo) return true;

    const [alvoNome] = alvo.split(" - ").map((s) => s.trim());
    if (!item.uf && itemCidade && itemCidade === alvoNome) return true;
  }

  return false;
}

export default function WebmonitoramentoFeedPage() {
  const { apiFetch } = useApiAuth();

  const initialDates = useMemo(() => computeDateRangeForDays(7), []);

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState("");

  const [usuario, setUsuario] = useState(null);
  const [clientesDisponiveis, setClientesDisponiveis] = useState([]);
  const [selectedClienteId, setSelectedClienteId] = useState("");
  const [clienteAtual, setClienteAtual] = useState(null);
  const [moduloAtivo, setModuloAtivo] = useState("");
  const [cidadesInteresse, setCidadesInteresse] = useState([]);
  const [classificacoesConfiguradas, setClassificacoesConfiguradas] = useState(
    []
  );

  const [presetId, setPresetId] = useState("7d");
  const [draftDe, setDraftDe] = useState(initialDates.de);
  const [draftAte, setDraftAte] = useState(initialDates.ate);
  const [appliedDe, setAppliedDe] = useState(initialDates.de);
  const [appliedAte, setAppliedAte] = useState(initialDates.ate);

  const [items, setItems] = useState([]);
  const [newItemIds, setNewItemIds] = useState(() => new Set());
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);

  // Estado SSE
  const [sseConnected, setSseConnected] = useState(false);
  const streamAnchorMsRef = useRef(0);
  const knownIdsRef = useRef(new Set());

  // Leitor de matéria completa (Sheet)
  const [readerItem, setReaderItem] = useState(null);
  const [loadingFullText, setLoadingFullText] = useState(false);

  const applyFeedPayload = useCallback((data) => {
    if (data?.usuario) setUsuario(data.usuario);
    if (Array.isArray(data?.clientesDisponiveis)) {
      setClientesDisponiveis(data.clientesDisponiveis);
    }

    setClienteAtual(data?.cliente || null);
    setModuloAtivo(data?.moduloAtivo || "");
    setCidadesInteresse(
      Array.isArray(data?.cidadesInteresse) ? data.cidadesInteresse : []
    );
    setClassificacoesConfiguradas(
      Array.isArray(data?.classificacoesConfiguradas)
        ? data.classificacoesConfiguradas
        : []
    );
    const nextItems = Array.isArray(data?.items) ? data.items : [];
    knownIdsRef.current = new Set(nextItems.map((it) => it.id));
    setItems(nextItems);
    setNewItemIds(new Set());
    setVisibleCount(PAGE_BATCH_SIZE);

    streamAnchorMsRef.current = data?.serverNowMs || Date.now();

    if (data?.periodo) {
      setAppliedDe(data.periodo.de || "");
      setAppliedAte(data.periodo.ate || "");
      setDraftDe(data.periodo.de || "");
      setDraftAte(data.periodo.ate || "");
    }
  }, []);

  // Carga inicial
  useEffect(() => {
    let isMounted = true;

    async function initialLoad() {
      try {
        const params = new URLSearchParams({
          de: initialDates.de,
          ate: initialDates.ate,
        });
        const response = await apiFetch(`${API_FEED}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!isMounted) return;

        if (response.status === 403) {
          setAccessDeniedMessage(
            data?.error || "Você não possui permissão para visualizar o feed."
          );
          return;
        }

        if (!response.ok) {
          toast.error("Erro ao carregar feed", {
            description:
              data?.error || "Não foi possível carregar as publicações.",
          });
          return;
        }

        if (data?.cliente?.id) {
          setSelectedClienteId(data.cliente.id);
        }
        applyFeedPayload(data);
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

    initialLoad();
    return () => {
      isMounted = false;
    };
  }, [apiFetch, applyFeedPayload, initialDates]);

  const fetchFeed = useCallback(
    async ({ clienteId, modulo, de, ate, onlyFeed = true }) => {
      if (usuario?.isInterno && !clienteId) {
        setClienteAtual(null);
        setModuloAtivo("");
        setItems([]);
        setNewItemIds(new Set());
        return;
      }

      setLoadingFeed(true);
      try {
        const params = new URLSearchParams();
        if (clienteId) params.set("clienteId", clienteId);
        if (modulo) params.set("modulo", modulo);
        if (de) params.set("de", de);
        if (ate) params.set("ate", ate);
        if (onlyFeed) params.set("onlyFeed", "1");

        const response = await apiFetch(`${API_FEED}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao atualizar feed", {
            description:
              data?.error || "Não foi possível consultar as publicações.",
          });
          return;
        }

        applyFeedPayload(data);
      } catch {
        toast.error("Falha de conexão", {
          description: "Erro ao consultar as publicações do feed.",
        });
      } finally {
        setLoadingFeed(false);
      }
    },
    [apiFetch, applyFeedPayload, usuario?.isInterno]
  );

  // Conexão SSE em tempo real para novas notícias (com Bearer token via apiFetch)
  const activeClienteIdForSse = clienteAtual?.id || "";

  useEffect(() => {
    if (!activeClienteIdForSse || !moduloAtivo) {
      return undefined;
    }

    const abortController = new AbortController();
    let reconnectTimer = null;
    let isUnmounted = false;

    async function connectFeedStream() {
      try {
        const params = new URLSearchParams({
          clienteId: activeClienteIdForSse,
          modulo: moduloAtivo,
          sinceMs: String(streamAnchorMsRef.current || Date.now()),
        });

        const response = await apiFetch(
          `${API_FEED_STREAM}?${params.toString()}`,
          {
            method: "GET",
            headers: {
              Accept: "text/event-stream",
            },
            signal: abortController.signal,
          }
        );

        if (!response.ok || !response.body) {
          if (!isUnmounted) {
            setSseConnected(false);
            reconnectTimer = setTimeout(connectFeedStream, 5000);
          }
          return;
        }

        if (!isUnmounted) {
          setSseConnected(true);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (!isUnmounted) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder
            .decode(value, { stream: true })
            .replace(/\r\n/g, "\n");
          const rawBlocks = buffer.split("\n\n");
          buffer = rawBlocks.pop() || "";

          for (const block of rawBlocks) {
            const lines = block.split("\n");
            let eventType = "message";
            let dataPayload = "";

            for (const line of lines) {
              if (line.startsWith("event:")) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataPayload += line.slice(5).trim();
              }
            }

            if (eventType === "connected") {
              setSseConnected(true);
            } else if (eventType === "error") {
              // Erro no listener do servidor: encerra e reconecta
              setSseConnected(false);
              try {
                await reader.cancel();
              } catch {
                // ignora
              }
              break;
            } else if (eventType === "new_items" && dataPayload) {
              try {
                const parsed = JSON.parse(dataPayload);
                const incoming = Array.isArray(parsed.items)
                  ? parsed.items
                  : [];
                if (incoming.length === 0) continue;

                const fresh = incoming.filter(
                  (it) => it?.id && !knownIdsRef.current.has(it.id)
                );
                if (fresh.length === 0) continue;

                for (const f of fresh) {
                  knownIdsRef.current.add(f.id);
                }

                streamAnchorMsRef.current = Date.now();

                setItems((prev) => {
                  const existingIds = new Set(prev.map((p) => p.id));
                  const trulyNew = fresh.filter((it) => !existingIds.has(it.id));
                  if (trulyNew.length === 0) return prev;
                  // Novas publicações recebidas ao vivo ficam no topo do feed
                  return [...trulyNew, ...prev];
                });

                const addedIds = fresh.map((f) => f.id);
                setNewItemIds((prev) => {
                  const next = new Set(prev);
                  for (const id of addedIds) next.add(id);
                  return next;
                });

                toast.info(
                  addedIds.length === 1
                    ? "Nova publicação recebida em tempo real"
                    : `${addedIds.length} novas publicações recebidas`,
                  {
                    description:
                      "Destacada com feixe luminoso no topo do feed.",
                  }
                );
              } catch {
                // ignora chunk malformado
              }
            }
          }
        }

        if (!isUnmounted) {
          setSseConnected(false);
          reconnectTimer = setTimeout(connectFeedStream, 3500);
        }
      } catch (err) {
        if (err?.name === "AbortError" || isUnmounted) return;
        setSseConnected(false);
        reconnectTimer = setTimeout(connectFeedStream, 5000);
      }
    }

    connectFeedStream();

    return () => {
      isUnmounted = true;
      setSseConnected(false);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      abortController.abort();
    };
  }, [activeClienteIdForSse, moduloAtivo, apiFetch]);

  const handleSelectCliente = (nextClienteId) => {
    if (nextClienteId === selectedClienteId) return;
    setSelectedClienteId(nextClienteId);
    setFilters(EMPTY_FILTERS);
    fetchFeed({
      clienteId: nextClienteId,
      modulo: "",
      de: appliedDe,
      ate: appliedAte,
      onlyFeed: true,
    });
  };

  const handleSelectModulo = (nextModulo) => {
    if (!nextModulo || nextModulo === moduloAtivo) return;
    setModuloAtivo(nextModulo);
    setFilters(EMPTY_FILTERS);
    fetchFeed({
      clienteId: clienteAtual?.id || selectedClienteId,
      modulo: nextModulo,
      de: appliedDe,
      ate: appliedAte,
      onlyFeed: true,
    });
  };

  const handleSelectPreset = (preset) => {
    setPresetId(preset.id);
    if (!preset.days) return;

    const range = computeDateRangeForDays(preset.days);
    setDraftDe(range.de);
    setDraftAte(range.ate);

    if (clienteAtual?.id || !usuario?.isInterno) {
      fetchFeed({
        clienteId: clienteAtual?.id || selectedClienteId,
        modulo: moduloAtivo,
        de: range.de,
        ate: range.ate,
        onlyFeed: true,
      });
    } else {
      setAppliedDe(range.de);
      setAppliedAte(range.ate);
    }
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
      fetchFeed({
        clienteId: clienteAtual?.id || selectedClienteId,
        modulo: moduloAtivo,
        de: draftDe,
        ate: draftAte,
        onlyFeed: true,
      });
    } else {
      setAppliedDe(draftDe);
      setAppliedAte(draftAte);
    }
  };

  const handleOpenReader = async (item) => {
    setReaderItem(item);
    if (item.textoCompleto !== undefined) return;

    setLoadingFullText(true);
    try {
      const params = new URLSearchParams({
        clienteId: clienteAtual?.id || selectedClienteId,
        modulo: moduloAtivo,
        docId: item.id,
      });
      const response = await apiFetch(`${API_FEED}?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error("Erro ao carregar conteúdo", {
          description:
            data?.error || "Não foi possível carregar o texto completo.",
        });
        return;
      }
      if (data?.item) {
        setReaderItem(data.item);
        setItems((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, ...data.item } : p))
        );
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível buscar o conteúdo completo.",
      });
    } finally {
      setLoadingFullText(false);
    }
  };

  const handleMarkItemSeen = (id) => {
    setNewItemIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handleMarkAllSeen = () => {
    setNewItemIds(new Set());
  };

  const [savingReaderSentimento, setSavingReaderSentimento] = useState(false);

  const handleEditSentimento = useCallback(
    async (item, novoSentimento) => {
      if (!item?.id || !moduloAtivo || !novoSentimento) return;
      try {
        const response = await apiFetch(API_FEED, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            docId: item.id,
            modulo: moduloAtivo,
            sentimento: novoSentimento,
          }),
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao alterar sentimento", {
            description:
              data?.error || "Não foi possível atualizar o sentimento.",
          });
          return;
        }

        const updatedFields = {
          sentimento: data.sentimento || novoSentimento,
          sentimentoEditado:
            data.sentimentoEditado !== undefined
              ? Boolean(data.sentimentoEditado)
              : true,
        };

        setItems((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, ...updatedFields } : p))
        );
        setReaderItem((prev) =>
          prev && prev.id === item.id ? { ...prev, ...updatedFields } : prev
        );

        if (!data.unchanged) {
          toast.success("Sentimento atualizado", {
            description: `Sentimento alterado para ${
              SENTIMENTO_OPTIONS.find((o) => o.value === updatedFields.sentimento)
                ?.label || updatedFields.sentimento
            }.`,
          });
        }
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível enviar a alteração de sentimento.",
        });
      }
    },
    [apiFetch, moduloAtivo]
  );

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]:
        typeof value === "boolean" ? value : value || "",
    }));
    setVisibleCount(PAGE_BATCH_SIZE);
  };

  const handleQuickFilter = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: prev[field] === value ? "" : value,
    }));
    setVisibleCount(PAGE_BATCH_SIZE);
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
        description: `${cli.modulosAtivos.length} serviço(s): ${nomes}`,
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

  // Opções dinâmicas de UF, Fonte e Categoria (Classificação / Busca)
  const filterOptions = useMemo(() => {
    const ufsSet = new Set();
    const categoriasMap = new Map();
    const fontesMap = new Map();

    if (moduloAtivo === "monitoramentoWebMarketplace") {
      fontesMap.set("facebook marketplace", "Facebook Marketplace");
      fontesMap.set("olx", "OLX");
    }

    for (const c of classificacoesConfiguradas) {
      if (c) categoriasMap.set(c.toLocaleLowerCase("pt-BR"), c);
    }

    for (const it of items) {
      if (it.uf) ufsSet.add(it.uf);
      if (it.fonte) {
        fontesMap.set(it.fonte.toLocaleLowerCase("pt-BR"), it.fonte);
      }
      if (it.classificacao) {
        categoriasMap.set(
          it.classificacao.toLocaleLowerCase("pt-BR"),
          it.classificacao
        );
      }
    }

    return {
      ufs: Array.from(ufsSet)
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((sigla) => ({
          value: sigla,
          label: sigla,
          description: UF_NAME_MAP.get(sigla),
        })),
      fontes: Array.from(fontesMap.values())
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((f) => ({ value: f, label: f })),
      categorias: Array.from(categoriasMap.values())
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((cat) => ({ value: cat, label: cat })),
    };
  }, [items, classificacoesConfiguradas, moduloAtivo]);

  const filteredItems = useMemo(() => {
    const searchTerm = filters.busca.trim().toLocaleLowerCase("pt-BR");

    return items.filter((item) => {
      if (filters.uf && item.uf !== filters.uf) {
        return false;
      }

      if (filters.apenasCidadesInteresse) {
        if (!matchesAnyCidadeInteresse(item, cidadesInteresse)) {
          return false;
        }
      }

      if (
        filters.fonte &&
        (item.fonte || "").toLocaleLowerCase("pt-BR") !==
          filters.fonte.toLocaleLowerCase("pt-BR")
      ) {
        return false;
      }

      if (
        filters.classificacao &&
        (item.classificacao || "").toLocaleLowerCase("pt-BR") !==
          filters.classificacao.toLocaleLowerCase("pt-BR")
      ) {
        return false;
      }

      if (filters.sentimento && item.sentimento !== filters.sentimento) {
        return false;
      }

      if (searchTerm) {
        const matchText =
          (item.titulo || "").toLocaleLowerCase("pt-BR").includes(searchTerm) ||
          (item.resumo || "").toLocaleLowerCase("pt-BR").includes(searchTerm) ||
          (item.fonte || "").toLocaleLowerCase("pt-BR").includes(searchTerm) ||
          (item.cidadeUf || "").toLocaleLowerCase("pt-BR").includes(searchTerm) ||
          (item.marketplaceLocation || "")
            .toLocaleLowerCase("pt-BR")
            .includes(searchTerm) ||
          (item.pesquisa || "")
            .toLocaleLowerCase("pt-BR")
            .includes(searchTerm) ||
          (item.marcas || []).some((m) =>
            m.toLocaleLowerCase("pt-BR").includes(searchTerm)
          ) ||
          (item.palavrasChave || []).some((k) =>
            k.toLocaleLowerCase("pt-BR").includes(searchTerm)
          );
        if (!matchText) return false;
      }

      return true;
    });
  }, [items, filters, cidadesInteresse]);

  const paginatedItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const hasActiveFilter = Boolean(
    filters.uf ||
      filters.apenasCidadesInteresse ||
      filters.fonte ||
      filters.classificacao ||
      filters.sentimento ||
      filters.busca.trim()
  );

  const hasPendingDateChange =
    Boolean(draftDe && draftAte) &&
    (draftDe !== appliedDe || draftAte !== appliedAte);

  const isRedesSociais = moduloAtivo === "monitoramentoWebRedesSociais";
  const isMarketplace = moduloAtivo === "monitoramentoWebMarketplace";
  const canUseCidadesSwitch = !isRedesSociais && cidadesInteresse.length > 0;

  if (loadingInitial) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-zinc-500 dark:text-zinc-400">
        <Loader2 className="h-7 w-7 animate-spin text-zinc-700 dark:text-zinc-300" />
        <p className="text-sm">Carregando feed de webmonitoramento...</p>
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
    <div className="space-y-6 p-4 md:p-6 max-w-[1280px] mx-auto">
      {/* Cabeçalho */}
      <motion.div
        data-tour="webmon-feed-header"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="flex flex-col gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-zinc-900/5 dark:bg-zinc-100/10 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
            <Newspaper className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                Feed de Monitoramento
              </h1>

              {clienteAtual && moduloAtivo && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border",
                    sseConnected
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                      : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      sseConnected
                        ? "bg-emerald-500 animate-pulse"
                        : "bg-amber-500"
                    )}
                  />
                  {sseConnected ? "Ao vivo" : "Conectando..."}
                </span>
              )}
            </div>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Acompanhamento contínuo em tempo real das publicações coletadas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {newItemIds.size > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleMarkAllSeen}
              className="border-sky-500/30 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
            >
              <CheckCheck className="h-4 w-4 mr-1.5" />
              Limpar destaque ({newItemIds.size})
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={() =>
              fetchFeed({
                clienteId: clienteAtual?.id || selectedClienteId,
                modulo: moduloAtivo,
                de: appliedDe,
                ate: appliedAte,
                onlyFeed: false,
              })
            }
            disabled={loadingFeed || (!clienteAtual && usuario?.isInterno)}
            className="border-zinc-200 dark:border-zinc-800"
          >
            <RefreshCw
              className={cn("h-4 w-4 mr-2", loadingFeed && "animate-spin")}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {/* Emulação de Cliente (apenas interno autorizado) + Seletor do Tipo de Webmonitoramento */}
      <Card
        data-tour="webmon-feed-contexto"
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
                  htmlFor="select-cliente-feed"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
                >
                  <Building2 className="h-3.5 w-3.5 text-zinc-500" />
                  Emular cliente
                </Label>
                <SearchableSelect
                  id="select-cliente-feed"
                  value={selectedClienteId}
                  onValueChange={handleSelectCliente}
                  options={clienteOptions}
                  placeholder="Selecione um cliente para acompanhar o feed..."
                  searchPlaceholder="Buscar cliente..."
                  emptyMessage="Nenhum cliente com webmonitoramento contratado."
                  icon={Building2}
                  disabled={loadingFeed}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label
                htmlFor="select-modulo-feed"
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
              >
                <Layers className="h-3.5 w-3.5 text-zinc-500" />
                Tipo de webmonitoramento
              </Label>
              <SearchableSelect
                id="select-modulo-feed"
                value={moduloAtivo}
                onValueChange={handleSelectModulo}
                options={moduloOptions}
                placeholder={
                  !clienteAtual
                    ? "Selecione um cliente primeiro..."
                    : "Selecione o tipo de webmonitoramento..."
                }
                searchPlaceholder="Buscar tipo..."
                emptyMessage="Nenhum módulo contratado."
                icon={Layers}
                disabled={
                  !clienteAtual || loadingFeed || modulosAtivos.length === 0
                }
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
                    disabled={loadingFeed}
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

      {/* Conteúdo do Feed */}
      <AnimatePresence mode="wait">
        {!clienteAtual ? (
          <motion.div
            key="no-cliente"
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
                    Selecione um cliente para abrir o feed
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Escolha um cliente acima para acompanhar as publicações em
                    tempo real.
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
                    Este cliente não possui módulos de webmonitoramento ativos.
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
            className="space-y-5"
          >
            {/* Card de Período + Filtros */}
            <Card
              data-tour="webmon-feed-filtros"
              className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
            >
              <CardContent className="p-4 md:p-5 space-y-4">
                {/* Período (padrão 7 dias + expandir) */}
                <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800/80">
                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                      Período das publicações
                    </Label>
                    <div
                      role="radiogroup"
                      aria-label="Período das publicações"
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      {PERIOD_PRESETS.map((preset) => {
                        const isSelected = presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            disabled={loadingFeed}
                            onClick={() => handleSelectPreset(preset)}
                            className={cn(
                              "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer disabled:opacity-50",
                              isSelected
                                ? "bg-zinc-900 text-zinc-50 border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 shadow-2xs"
                                : "bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                            )}
                          >
                            <span
                              className={cn(
                                "h-3 w-3 rounded-full border flex items-center justify-center",
                                isSelected
                                  ? "border-zinc-50 dark:border-zinc-950"
                                  : "border-zinc-400 dark:border-zinc-600"
                              )}
                            >
                              {isSelected && (
                                <span className="h-1.5 w-1.5 rounded-full bg-zinc-50 dark:bg-zinc-950" />
                              )}
                            </span>
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end gap-2.5">
                    <div className="space-y-1">
                      <Label
                        htmlFor="feed-date-de"
                        className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                      >
                        De
                      </Label>
                      <Input
                        id="feed-date-de"
                        type="date"
                        value={draftDe}
                        max={draftAte || undefined}
                        disabled={loadingFeed}
                        onChange={(e) => {
                          setPresetId("custom");
                          setDraftDe(e.target.value);
                        }}
                        className="h-9 w-40 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label
                        htmlFor="feed-date-ate"
                        className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                      >
                        Até
                      </Label>
                      <Input
                        id="feed-date-ate"
                        type="date"
                        value={draftAte}
                        min={draftDe || undefined}
                        disabled={loadingFeed}
                        onChange={(e) => {
                          setPresetId("custom");
                          setDraftAte(e.target.value);
                        }}
                        className="h-9 w-40 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                      />
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        loadingFeed ||
                        !draftDe ||
                        !draftAte ||
                        !hasPendingDateChange
                      }
                      onClick={handleApplyCustomDates}
                      className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950"
                    >
                      <Check className="h-3.5 w-3.5 mr-1" />
                      Aplicar
                    </Button>
                  </div>
                </div>

                {/* Filtros: Estado, Switch Cidades de Interesse, Plataforma (Marketplace), Categoria/Busca, Sentimento e Busca livre */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                  {/* Estado (UF) */}
                  <div className="lg:col-span-2 space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Estado
                    </Label>
                    <SearchableSelect
                      value={filters.uf}
                      onValueChange={(val) => handleFilterChange("uf", val)}
                      options={filterOptions.ufs}
                      placeholder="Todos"
                      searchPlaceholder="Buscar UF..."
                      emptyMessage="Nenhuma UF encontrada."
                      clearOptionLabel="Todos os estados"
                      allowClear
                      icon={MapPin}
                    />
                  </div>

                  {/* Switch: Cidades de Interesse */}
                  <div
                    className={cn(
                      "space-y-1.5",
                      isMarketplace ? "lg:col-span-2" : "lg:col-span-3"
                    )}
                  >
                    <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Cidades de interesse
                    </Label>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={filters.apenasCidadesInteresse}
                      disabled={!canUseCidadesSwitch}
                      onClick={() =>
                        handleFilterChange(
                          "apenasCidadesInteresse",
                          !filters.apenasCidadesInteresse
                        )
                      }
                      title={
                        isRedesSociais
                          ? "Indisponível para o módulo de Redes Sociais"
                          : cidadesInteresse.length === 0
                          ? "Nenhuma cidade cadastrada para este cliente"
                          : `Filtrar pelas ${cidadesInteresse.length} cidades cadastradas`
                      }
                      className={cn(
                        "flex h-10 w-full items-center justify-between gap-2 rounded-md border px-3 text-xs transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
                        filters.apenasCidadesInteresse
                          ? "border-zinc-900 bg-zinc-900/5 text-zinc-900 dark:border-zinc-200 dark:bg-zinc-100/10 dark:text-zinc-100 font-medium"
                          : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400"
                      )}
                    >
                      <span className="truncate">
                        {isRedesSociais
                          ? "Não aplicável"
                          : `Cadastradas (${cidadesInteresse.length})`}
                      </span>

                      <span
                        className={cn(
                          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors p-0.5",
                          filters.apenasCidadesInteresse
                            ? "bg-zinc-900 dark:bg-zinc-100"
                            : "bg-zinc-200 dark:bg-zinc-800"
                        )}
                      >
                        <motion.span
                          layout
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 32,
                          }}
                          className={cn(
                            "h-4 w-4 rounded-full shadow-xs",
                            filters.apenasCidadesInteresse
                              ? "ml-auto bg-white dark:bg-zinc-950"
                              : "mr-auto bg-white dark:bg-zinc-400"
                          )}
                        />
                      </span>
                    </button>
                  </div>

                  {isMarketplace && (
                    <div className="lg:col-span-2 space-y-1.5">
                      <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Plataforma
                      </Label>
                      <SearchableSelect
                        value={filters.fonte}
                        onValueChange={(val) =>
                          handleFilterChange("fonte", val)
                        }
                        options={filterOptions.fontes}
                        placeholder="Todas"
                        searchPlaceholder="Buscar plataforma..."
                        emptyMessage="Nenhuma plataforma."
                        clearOptionLabel="Todas as plataformas"
                        allowClear
                        icon={Store}
                      />
                    </div>
                  )}

                  {/* Categoria / Produto Buscado */}
                  <div
                    className={cn(
                      "space-y-1.5",
                      isMarketplace ? "lg:col-span-2" : "lg:col-span-3"
                    )}
                  >
                    <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {isMarketplace ? "Produto / Busca" : "Categoria"}
                    </Label>
                    <SearchableSelect
                      value={filters.classificacao}
                      onValueChange={(val) =>
                        handleFilterChange("classificacao", val)
                      }
                      options={filterOptions.categorias}
                      placeholder={
                        isMarketplace
                          ? "Todas as buscas"
                          : "Todas as categorias"
                      }
                      searchPlaceholder={
                        isMarketplace ? "Buscar produto..." : "Buscar categoria..."
                      }
                      emptyMessage={
                        isMarketplace
                          ? "Nenhuma busca encontrada."
                          : "Nenhuma categoria encontrada."
                      }
                      clearOptionLabel={
                        isMarketplace
                          ? "Todas as buscas"
                          : "Todas as categorias"
                      }
                      allowClear
                      icon={Layers}
                    />
                  </div>

                  {/* Sentimento */}
                  <div className="lg:col-span-2 space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Sentimento
                    </Label>
                    <SearchableSelect
                      value={filters.sentimento}
                      onValueChange={(val) =>
                        handleFilterChange("sentimento", val)
                      }
                      options={SENTIMENTO_OPTIONS}
                      placeholder="Todos"
                      searchPlaceholder="Buscar sentimento..."
                      clearOptionLabel="Todos os sentimentos"
                      allowClear
                      icon={Smile}
                    />
                  </div>

                  {/* Busca livre */}
                  <div className="lg:col-span-2 space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Buscar
                    </Label>
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        value={filters.busca}
                        onChange={(e) =>
                          handleFilterChange("busca", e.target.value)
                        }
                        placeholder={
                          isMarketplace
                            ? "Anúncio ou local..."
                            : "Título ou fonte..."
                        }
                        className="h-10 pl-8 text-xs bg-white dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Barra de contagem e limpar filtros */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <div className="flex items-center gap-2">
                    <span>
                      Exibindo{" "}
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        {filteredItems.length}
                      </strong>{" "}
                      de {items.length} publicações no período
                    </span>
                    {newItemIds.size > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                        <Sparkles className="h-3 w-3" />
                        {newItemIds.size}{" "}
                        {newItemIds.size === 1 ? "nova" : "novas"}
                      </span>
                    )}
                  </div>

                  {hasActiveFilter && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setFilters(EMPTY_FILTERS);
                        setVisibleCount(PAGE_BATCH_SIZE);
                      }}
                      className="h-7 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                      Limpar filtros
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Lista de Notícias */}
            {loadingFeed ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-6 w-6 animate-spin" />
                <p className="text-sm">Carregando publicações do período...</p>
              </div>
            ) : filteredItems.length === 0 ? (
              <Card
                data-tour="webmon-feed-lista"
                className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80"
              >
                <CardContent className="py-16 flex flex-col items-center text-center gap-2.5">
                  <div className="h-11 w-11 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                    <Inbox className="h-5 w-5 text-zinc-400" />
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Nenhuma publicação encontrada
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
                    {hasActiveFilter
                      ? "Tente ajustar ou limpar os filtros ativos para visualizar outras publicações."
                      : "Não há publicações registradas para este período. Você pode expandir o intervalo acima."}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div data-tour="webmon-feed-lista" className="space-y-3.5">
                {paginatedItems.map((item) => (
                  <FeedItemCard
                    key={item.id}
                    item={item}
                    isNew={newItemIds.has(item.id)}
                    isMarketplace={isMarketplace}
                    canEditSentimento={Boolean(usuario?.podeEditarSentimento)}
                    onEditSentimento={handleEditSentimento}
                    onOpenReader={handleOpenReader}
                    onMarkSeen={handleMarkItemSeen}
                    onQuickFilter={handleQuickFilter}
                  />
                ))}

                {visibleCount < filteredItems.length && (
                  <div className="pt-2 flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setVisibleCount((prev) => prev + PAGE_BATCH_SIZE)
                      }
                      className="border-zinc-200 dark:border-zinc-800"
                    >
                      <ChevronDown className="h-4 w-4 mr-1.5" />
                      Carregar mais publicações (
                      {filteredItems.length - visibleCount} restantes)
                    </Button>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Painel Lateral de Leitura Completa sob demanda */}
      <Sheet
        open={Boolean(readerItem)}
        onOpenChange={(open) => {
          if (!open) setReaderItem(null);
        }}
      >
        <SheetContent
          onClose={() => setReaderItem(null)}
          className="w-full sm:max-w-2xl lg:w-[680px] p-5 sm:p-7 flex flex-col justify-start gap-5"
        >
          {readerItem && (
            <>
              <SheetHeader className="pb-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1 font-semibold text-zinc-800 dark:text-zinc-200">
                    <Globe className="h-3.5 w-3.5" />
                    {readerItem.fonte}
                  </span>
                  {readerItem.ts && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {new Date(readerItem.ts).toLocaleString("pt-BR")}
                    </span>
                  )}
                  {readerItem.cidadeUf && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {readerItem.cidadeUf}
                    </span>
                  )}
                </div>

                <SheetTitle className="text-base sm:text-xl leading-snug">
                  {readerItem.titulo}
                </SheetTitle>

                <SheetDescription className="flex flex-wrap items-center gap-2 pt-1">
                  <span
                    className={cn(
                      "px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                      readerItem.sentimento === "POSITIVO"
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : readerItem.sentimento === "NEGATIVO"
                        ? "bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/30"
                        : "bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700"
                    )}
                  >
                    {SENTIMENTO_OPTIONS.find(
                      (o) => o.value === readerItem.sentimento
                    )?.label || "Neutro"}
                  </span>

                  {readerItem.sentimentoEditado && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <Pencil className="h-2.5 w-2.5" />
                      <span>editado</span>
                    </span>
                  )}

                  {readerItem.classificacao && (
                    <span className="px-2 py-0.5 rounded-md text-xs bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800">
                      {readerItem.classificacao}
                    </span>
                  )}
                  {typeof readerItem.price === "number" &&
                    Number.isFinite(readerItem.price) && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/30">
                        {brlFormatter.format(readerItem.price)}
                      </span>
                    )}
                  {readerItem.priceDropped &&
                    typeof readerItem.previousPrice === "number" &&
                    Number.isFinite(readerItem.previousPrice) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        <TrendingDown className="h-3 w-3" />
                        era {brlFormatter.format(readerItem.previousPrice)}
                      </span>
                    )}
                  {readerItem.urlNoticia && (
                    <a
                      href={readerItem.urlNoticia}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {isMarketplace
                        ? "Abrir anúncio original"
                        : "Abrir publicação original"}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </SheetDescription>

                {usuario?.podeEditarSentimento && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mr-1">
                      Alterar sentimento:
                    </span>
                    {SENTIMENTO_OPTIONS.map((opt) => {
                      const active = readerItem.sentimento === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={savingReaderSentimento || active}
                          onClick={async () => {
                            setSavingReaderSentimento(true);
                            try {
                              await handleEditSentimento(readerItem, opt.value);
                            } finally {
                              setSavingReaderSentimento(false);
                            }
                          }}
                          className={cn(
                            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer disabled:cursor-default",
                            active
                              ? "bg-zinc-900 text-zinc-50 border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 font-semibold"
                              : "bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          )}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: opt.color }}
                          />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </SheetHeader>

              <div className="flex-1 overflow-y-auto pr-1 space-y-4">
                {readerItem.imageUrl && (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/60 overflow-hidden flex items-center justify-center max-h-72">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={readerItem.imageUrl}
                      alt={readerItem.titulo}
                      className="max-h-72 w-auto object-contain"
                    />
                  </div>
                )}

                {isMarketplace && readerItem.marketplaceLocation && (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 p-3 text-xs text-zinc-600 dark:text-zinc-300 flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-zinc-400 shrink-0" />
                    <span>
                      Localização informada no anúncio:{" "}
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        {readerItem.marketplaceLocation}
                      </strong>
                    </span>
                  </div>
                )}

                {loadingFullText ? (
                  <div className="flex items-center justify-center py-16 gap-2.5 text-xs text-zinc-500">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Carregando conteúdo completo...</span>
                  </div>
                ) : readerItem.textoCompleto ? (
                  <div className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                    {readerItem.textoCompleto}
                  </div>
                ) : readerItem.resumo ? (
                  <div className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {readerItem.resumo}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Nenhum texto adicional disponível para esta publicação.
                  </p>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
