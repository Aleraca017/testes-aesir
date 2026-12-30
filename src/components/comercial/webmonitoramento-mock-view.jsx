"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Newspaper,
  Settings2,
  SlidersHorizontal,
  Smile,
  Package,
  Globe,
  ShoppingBag,
  Layers,
  ThumbsUp,
  ThumbsDown,
  Minus,
  FileText,
  DollarSign,
  TrendingDown,
  Tag,
  Calendar,
  MapPin,
  Search,
  RotateCcw,
  RefreshCw,
  Check,
  CheckCircle2,
  Sparkles,
  Clock,
  CheckCheck,
  Store,
  Plus,
  Trash2,
  Save,
  Star,
  ArrowDownAZ,
  X,
  Hash,
  AtSign,
  ListFilter,
  FolderPlus,
  Power,
  Pencil,
  Inbox,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import { cn } from "@/lib/utils";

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
import { FeedItemCard } from "@/components/webmonitoramento/feed/feed-item-card";

import {
  ComercialTourBar,
  useComercialDriverTour,
} from "@/components/comercial/comercial-tour-bar";
import { MockUfCidadeSelect } from "@/components/comercial/mock-uf-cidade-select";
import {
  createExtraSimulatedFeedItem,
  createInitialWebmonMockState,
} from "@/lib/comercial-mock-data";

const MODULOS_METADATA = {
  monitoramentoWebSentimento: {
    id: "monitoramentoWebSentimento",
    configKey: "sentimento",
    tipo: "sentimento",
    nome: "Sentimento",
    nomeCompleto: "Monitoramento Web — Sentimento",
    descricao:
      "Imprensa e portais de notícias com polaridade automática, Top 3 Keywords e queries booleanas.",
    icon: Smile,
    iconClass: "text-emerald-600 dark:text-emerald-400",
  },
  monitoramentoWebCargas: {
    id: "monitoramentoWebCargas",
    configKey: "cargas",
    tipo: "cargas",
    nome: "Cargas",
    nomeCompleto: "Monitoramento Web — Cargas",
    descricao:
      "Ocorrências rodoviárias, roubos, bloqueios e escoltas por região e corredor viário.",
    icon: Package,
    iconClass: "text-amber-600 dark:text-amber-400",
  },
  monitoramentoWebRedesSociais: {
    id: "monitoramentoWebRedesSociais",
    configKey: "redesSociais",
    tipo: "redesSociais",
    nome: "Redes Sociais",
    nomeCompleto: "Monitoramento Web — Redes Sociais",
    descricao:
      "Acompanhamento de hashtags, keywords e perfis em plataformas sociais.",
    icon: Globe,
    iconClass: "text-sky-600 dark:text-sky-400",
  },
  monitoramentoWebMarketplace: {
    id: "monitoramentoWebMarketplace",
    configKey: "marketplace",
    tipo: "marketplace",
    nome: "Marketplaces",
    nomeCompleto: "Monitoramento Web — Marketplaces",
    descricao:
      "Busca de anúncios por produto, cidade e faixa de preço no Facebook Marketplace e OLX.",
    icon: ShoppingBag,
    iconClass: "text-violet-600 dark:text-violet-400",
  },
};

const TABS = [
  {
    id: "dashboards",
    label: "Dashboards",
    icon: LayoutDashboard,
    resumo: "Indicadores, gráficos interativos e drilldown",
  },
  {
    id: "feed",
    label: "Feed",
    icon: Newspaper,
    resumo: "Publicações em tempo real e leitura",
  },
  {
    id: "configurar",
    label: "Configurar",
    icon: Settings2,
    resumo: "Regras, keywords, queries e marketplaces",
  },
];

const FEED_PERIOD_PRESETS = [
  { id: "7d", label: "Últimos 7 dias", days: 7 },
  { id: "15d", label: "Últimos 15 dias", days: 15 },
  { id: "30d", label: "Últimos 30 dias", days: 30 },
  { id: "custom", label: "Personalizado", days: null },
];

const SENTIMENTO_OPTIONS = [
  { value: "POSITIVO", label: "Positivo", color: "#10b981" },
  { value: "NEUTRO", label: "Neutro", color: "#94a3b8" },
  { value: "NEGATIVO", label: "Negativo", color: "#ef4444" },
];

const EMPTY_DASH_FILTERS = {
  sentimento: "",
  fonte: "",
  uf: "",
  marca: "",
  classificacao: "",
};

const EMPTY_FEED_FILTERS = {
  uf: "",
  apenasCidadesInteresse: false,
  fonte: "",
  classificacao: "",
  sentimento: "",
  busca: "",
};

const UF_NAME_MAP = new Map(BRASIL_UFS.map((u) => [u.sigla, u.nome]));

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function dateRangeToMs(de, ate) {
  const startMs = de ? new Date(`${de}T00:00:00`).getTime() : 0;
  const endMs = ate ? new Date(`${ate}T23:59:59.999`).getTime() : 0;
  return {
    startMs: Number.isFinite(startMs) ? startMs : 0,
    endMs: Number.isFinite(endMs) ? endMs : 0,
  };
}

function formatExpressionPtBr(expr) {
  if (typeof expr !== "string") return "";
  return expr.replace(/\bAND\b/g, "E").replace(/\bOR\b/g, "OU");
}

function buildExpressionString(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return "";
  const parts = [];
  tokens.forEach((tok, idx) => {
    if (idx > 0) {
      parts.push(tok.op === "OR" ? "OR" : "AND");
    }
    parts.push(tok.term);
  });
  return parts.join(" ");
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

function formatPriceRangeLabel(minPrice, maxPrice) {
  const hasMin = typeof minPrice === "number" && Number.isFinite(minPrice);
  const hasMax = typeof maxPrice === "number" && Number.isFinite(maxPrice);
  if (hasMin && hasMax) {
    return `${brlFormatter.format(minPrice)} até ${brlFormatter.format(maxPrice)}`;
  }
  if (hasMin) return `A partir de ${brlFormatter.format(minPrice)}`;
  if (hasMax) return `Até ${brlFormatter.format(maxPrice)}`;
  return null;
}

// ============================================================================
// Sub-editores da Aba Configurar (Mock local fiel ao Webmonitoramento real)
// ============================================================================

function MockSimpleTokenCard({
  title,
  subtitle,
  icon: Icon,
  prefix,
  displayPrefix = "",
  placeholder,
  hintText,
  items,
  emptyMessage,
  normalizeInput,
  validateInput,
  onAdd,
  onRemove,
  onSort,
}) {
  const [draft, setDraft] = useState("");

  const handleSubmit = () => {
    const raw = draft.trim();
    if (!raw) return;
    if (validateInput) {
      const err = validateInput(raw);
      if (err) {
        toast.warning("Valor inválido", { description: err });
        return;
      }
    }
    const normalized = normalizeInput ? normalizeInput(raw) : raw;
    if (!normalized) return;
    if (onAdd(normalized)) setDraft("");
  };

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs flex flex-col">
      <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
              <Icon className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {title}
                </CardTitle>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                  {items.length}
                </span>
              </div>
              <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {subtitle}
              </CardDescription>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={items.length < 2}
            onClick={onSort}
            className="h-7 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
          >
            <ArrowDownAZ className="h-3.5 w-3.5 mr-1" />
            A-Z
          </Button>
        </div>
      </CardHeader>

      <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-zinc-50/60 dark:bg-zinc-900/30 space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            {prefix && (
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">
                {prefix}
              </span>
            )}
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={placeholder}
              className={cn(
                "h-9 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800",
                prefix && "pl-7"
              )}
            />
          </div>
          <Button
            type="button"
            size="sm"
            disabled={!draft.trim()}
            onClick={handleSubmit}
            className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 shrink-0"
          >
            <Plus className="h-4 w-4 mr-1" />
            Adicionar
          </Button>
        </div>
        {hintText && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {hintText}
          </p>
        )}
      </div>

      <CardContent className="p-0 flex-1">
        <div className="max-h-[300px] overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/20">
                <TableHead className="w-12 text-xs">#</TableHead>
                <TableHead className="text-xs">Valor</TableHead>
                <TableHead className="w-16 text-right text-xs">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="h-24 text-center text-xs text-zinc-500"
                  >
                    {emptyMessage}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item, idx) => (
                  <TableRow
                    key={item}
                    className="border-zinc-100 dark:border-zinc-800/80"
                  >
                    <TableCell className="font-mono text-xs text-zinc-400">
                      {String(idx + 1).padStart(2, "0")}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {displayPrefix}
                      {item}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onRemove(item)}
                        className="h-7 w-7 text-zinc-400 hover:text-red-600 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function MockSentimentoCargasEditor({ data, onChange }) {
  const cidadesInteresse = useMemo(
    () => (Array.isArray(data?.cidadesInteresse) ? data.cidadesInteresse : []),
    [data]
  );
  const keywords = useMemo(
    () => (Array.isArray(data?.keywords) ? data.keywords : []),
    [data]
  );
  const topKeywords = useMemo(
    () => (Array.isArray(data?.topKeywords) ? data.topKeywords : []),
    [data]
  );
  const queries = useMemo(
    () => (Array.isArray(data?.query) ? data.query : []),
    [data]
  );

  const [ufDraft, setUfDraft] = useState("");
  const [cidadeDraft, setCidadeDraft] = useState("");
  const [keywordDraft, setKeywordDraft] = useState("");

  const [termDraft, setTermDraft] = useState("");
  const [nextOperator, setNextOperator] = useState("");
  const [queryTokens, setQueryTokens] = useState([]);
  const termInputRef = useRef(null);
  const [creatingNewClassif, setCreatingNewClassif] = useState(false);
  const [selectedClassif, setSelectedClassif] = useState("");
  const [newClassifDraft, setNewClassifDraft] = useState("");

  const classificacoesExistentes = useMemo(() => {
    const map = new Map();
    for (const q of queries) {
      const c = typeof q?.classificacao === "string" ? q.classificacao.trim() : "";
      if (c) map.set(c.toLocaleLowerCase("pt-BR"), c);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [queries]);

  const classificacaoOptions = useMemo(
    () => classificacoesExistentes.map((c) => ({ value: c, label: c })),
    [classificacoesExistentes]
  );

  const availableTopKeywordOptions = useMemo(() => {
    const topSet = new Set(topKeywords);
    return keywords
      .filter((k) => !topSet.has(k))
      .map((k) => ({ value: k, label: k }));
  }, [keywords, topKeywords]);

  const handleAddCidade = () => {
    if (!ufDraft || !cidadeDraft) return;
    const formatted = `${cidadeDraft.trim()} - ${ufDraft.trim().toUpperCase()}`;
    if (
      cidadesInteresse.some(
        (c) => c.toLocaleLowerCase("pt-BR") === formatted.toLocaleLowerCase("pt-BR")
      )
    ) {
      toast.warning("Cidade já adicionada", {
        description: `"${formatted}" já está na lista.`,
      });
      return;
    }
    onChange({ ...data, cidadesInteresse: [...cidadesInteresse, formatted] });
    setCidadeDraft("");
  };

  const handleAddKeyword = () => {
    const raw = keywordDraft.trim();
    if (!raw) return;
    if (/\s/.test(raw)) {
      toast.warning("Apenas uma palavra por vez", {
        description: "Informe uma keyword sem espaços.",
      });
      return;
    }
    const normalized = raw.toLocaleLowerCase("pt-BR");
    if (keywords.includes(normalized)) {
      toast.warning("Keyword já cadastrada");
      return;
    }
    onChange({ ...data, keywords: [...keywords, normalized] });
    setKeywordDraft("");
  };

  const handleToggleTopKeyword = (kw) => {
    if (topKeywords.includes(kw)) {
      onChange({ ...data, topKeywords: topKeywords.filter((k) => k !== kw) });
      return;
    }
    if (topKeywords.length >= 3) {
      toast.warning("Limite de 3 Top Keywords", {
        description: "Remova uma das 3 selecionadas antes de escolher outra.",
      });
      return;
    }
    onChange({ ...data, topKeywords: [...topKeywords, kw] });
  };

  const handleSelectOperator = (op) => {
    setNextOperator(op);
    setTimeout(() => termInputRef.current?.focus(), 0);
  };

  const handleAddTokenToBuilder = () => {
    const cleaned = termDraft.trim();
    if (!cleaned) return;
    if (queryTokens.length > 0 && !nextOperator) {
      toast.warning("Escolha E ou OU", {
        description: "Selecione o conector antes de adicionar outro termo.",
      });
      return;
    }
    const op = queryTokens.length === 0 ? null : nextOperator;
    setQueryTokens((prev) => [...prev, { term: cleaned, op }]);
    setTermDraft("");
    setNextOperator("");
  };

  const isNewClassifMode =
    creatingNewClassif || classificacoesExistentes.length === 0;
  const effectiveClassificacao = isNewClassifMode
    ? newClassifDraft.trim()
    : selectedClassif.trim();

  const handleAddBuiltQuery = () => {
    if (queryTokens.length === 0 || !effectiveClassificacao) return;
    const expressao = buildExpressionString(queryTokens);
    onChange({
      ...data,
      query: [...queries, { classificacao: effectiveClassificacao, expressao }],
    });
    setQueryTokens([]);
    setTermDraft("");
    setNextOperator("");
    setSelectedClassif(effectiveClassificacao);
    setNewClassifDraft("");
    setCreatingNewClassif(false);
    toast.success("Query adicionada", {
      description: `Classificação "${effectiveClassificacao}" pronta para uso.`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Cidades de Interesse */}
        <Card
          data-tour="wm-config-cidades"
          className="lg:col-span-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
        >
          <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                  <MapPin className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-semibold">
                      Cidades de Interesse
                    </CardTitle>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                      {cidadesInteresse.length}
                    </span>
                  </div>
                  <CardDescription className="text-xs">
                    Municípios prioritários do seu monitoramento.
                  </CardDescription>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={cidadesInteresse.length < 2}
                onClick={() =>
                  onChange({
                    ...data,
                    cidadesInteresse: [...cidadesInteresse].sort((a, b) =>
                      a.localeCompare(b, "pt-BR")
                    ),
                  })
                }
                className="h-7 px-2 text-xs text-zinc-500"
              >
                <ArrowDownAZ className="h-3.5 w-3.5 mr-1" />
                A-Z
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            <MockUfCidadeSelect
              uf={ufDraft}
              cidade={cidadeDraft}
              onUfChange={setUfDraft}
              onCidadeChange={setCidadeDraft}
              ufLabel="Estado (UF)"
              cidadeLabel="Cidade"
            />
            <Button
              type="button"
              size="sm"
              disabled={!ufDraft || !cidadeDraft}
              onClick={handleAddCidade}
              className="w-full h-9 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Adicionar Cidade de Interesse
            </Button>

            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap gap-2">
              {cidadesInteresse.map((cidadeItem) => (
                <span
                  key={cidadeItem}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
                >
                  <MapPin className="h-3 w-3 text-zinc-400 shrink-0" />
                  <span>{cidadeItem}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...data,
                        cidadesInteresse: cidadesInteresse.filter(
                          (c) => c !== cidadeItem
                        ),
                      })
                    }
                    className="ml-0.5 rounded p-0.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Keywords + Top 3 */}
        <Card
          data-tour="wm-config-keywords"
          className="lg:col-span-7 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
        >
          <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                  <Tag className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-semibold">
                      Keywords & Top 3 Keywords
                    </CardTitle>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                      {keywords.length}
                    </span>
                  </div>
                  <CardDescription className="text-xs">
                    Termos monitorados e até 3 destaques exibidos nas dashboards.
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>

          <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-amber-500/[0.04] dark:bg-amber-500/[0.06] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-500 fill-amber-500/20" />
                <span className="text-xs font-semibold">Top Keywords</span>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">
                {topKeywords.length} / 3 selecionadas
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <div className="sm:col-span-6">
                <SearchableSelect
                  value=""
                  onValueChange={(val) => val && handleToggleTopKeyword(val)}
                  options={availableTopKeywordOptions}
                  placeholder={
                    topKeywords.length >= 3
                      ? "Limite de 3 atingido"
                      : "Selecionar uma top keyword..."
                  }
                  searchPlaceholder="Buscar keyword..."
                  icon={Star}
                  disabled={keywords.length === 0 || topKeywords.length >= 3}
                  className="h-9 text-xs"
                />
              </div>

              <div className="sm:col-span-6 flex flex-wrap gap-1.5">
                {topKeywords.map((kw, i) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30"
                  >
                    <span className="text-[10px] font-bold opacity-70">
                      #{i + 1}
                    </span>
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleTopKeyword(kw)}
                      className="rounded-full p-0.5 hover:bg-amber-500/20 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-zinc-50/60 dark:bg-zinc-900/30">
            <div className="flex gap-2">
              <Input
                value={keywordDraft}
                onChange={(e) => setKeywordDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddKeyword();
                  }
                }}
                placeholder="Digite uma palavra (ex.: atraso, carga, roubo)..."
                className="h-9 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              />
              <Button
                type="button"
                size="sm"
                disabled={!keywordDraft.trim()}
                onClick={handleAddKeyword}
                className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 shrink-0"
              >
                <Plus className="h-4 w-4 mr-1" />
                Adicionar
              </Button>
            </div>
          </div>

          <CardContent className="p-0">
            <div className="max-h-[240px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/20">
                    <TableHead className="w-12 text-xs">#</TableHead>
                    <TableHead className="text-xs">Palavra</TableHead>
                    <TableHead className="w-24 text-right text-xs">
                      Ações
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {keywords.map((kw, idx) => {
                    const isTop = topKeywords.includes(kw);
                    return (
                      <TableRow
                        key={kw}
                        className="border-zinc-100 dark:border-zinc-800/80"
                      >
                        <TableCell className="font-mono text-xs text-zinc-400">
                          {String(idx + 1).padStart(2, "0")}
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          <div className="flex items-center gap-2">
                            <span>{kw}</span>
                            {isTop && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                                Top
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleToggleTopKeyword(kw)}
                              className={cn(
                                "h-7 w-7",
                                isTop ? "text-amber-500" : "text-zinc-400"
                              )}
                            >
                              <Star
                                className={cn(
                                  "h-3.5 w-3.5",
                                  isTop && "fill-amber-500"
                                )}
                              />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                onChange({
                                  ...data,
                                  keywords: keywords.filter((k) => k !== kw),
                                  topKeywords: topKeywords.filter(
                                    (k) => k !== kw
                                  ),
                                })
                              }
                              className="h-7 w-7 text-zinc-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Construtor de Queries */}
      <Card
        data-tour="wm-config-query"
        className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
      >
        <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
              <Search className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-semibold">
                  Queries de Busca & Classificações
                </CardTitle>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                  {queries.length}
                </span>
              </div>
              <CardDescription className="text-xs">
                Monte expressões combinando termos com E / OU e associe uma classificação de assunto.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <div className="p-4 md:p-5 border-b border-zinc-100 dark:border-zinc-800/90 bg-zinc-50/60 dark:bg-zinc-900/30 space-y-4">
          <div className="space-y-2.5">
            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              1. Monte a expressão da query
            </Label>

            <div className="flex flex-col sm:flex-row gap-2">
              {queryTokens.length > 0 && (
                <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5 shrink-0 self-start">
                  <button
                    type="button"
                    onClick={() => handleSelectOperator("AND")}
                    className={cn(
                      "px-3 h-8 rounded text-xs font-semibold transition-colors cursor-pointer",
                      nextOperator === "AND"
                        ? "bg-emerald-600 text-white"
                        : "text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    E
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectOperator("OR")}
                    className={cn(
                      "px-3 h-8 rounded text-xs font-semibold transition-colors cursor-pointer",
                      nextOperator === "OR"
                        ? "bg-sky-600 text-white"
                        : "text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    OU
                  </button>
                </div>
              )}

              <Input
                ref={termInputRef}
                value={termDraft}
                disabled={queryTokens.length > 0 && !nextOperator}
                onChange={(e) => setTermDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddTokenToBuilder();
                  }
                }}
                placeholder={
                  queryTokens.length === 0
                    ? "Digite o primeiro termo (ex.: transvanguard)..."
                    : !nextOperator
                    ? "Escolha E ou OU ao lado..."
                    : `Próximo termo para unir com ${nextOperator === "OR" ? "OU" : "E"}...`
                }
                className="h-9 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 flex-1"
              />

              <Button
                type="button"
                size="sm"
                disabled={(queryTokens.length > 0 && !nextOperator) || !termDraft.trim()}
                onClick={handleAddTokenToBuilder}
                className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 shrink-0"
              >
                <Plus className="h-4 w-4 mr-1" />
                Adicionar termo
              </Button>
            </div>

            {queryTokens.length > 0 && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {queryTokens.map((tok, idx) => (
                    <React.Fragment key={`${tok.term}-${idx}`}>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setQueryTokens((prev) =>
                              prev.map((t, i) =>
                                i === idx
                                  ? { ...t, op: t.op === "OR" ? "AND" : "OR" }
                                  : t
                              )
                            )
                          }
                          className={cn(
                            "px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer",
                            tok.op === "OR"
                              ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          )}
                        >
                          {tok.op === "OR" ? "OU" : "E"}
                        </button>
                      )}
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                        {tok.term}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
            <div className="md:col-span-8 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-medium">
                  2. Classificação da query
                </Label>
                {classificacoesExistentes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCreatingNewClassif((p) => !p)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 cursor-pointer"
                  >
                    {isNewClassifMode ? (
                      <>
                        <ListFilter className="h-3 w-3" />
                        Selecionar existente
                      </>
                    ) : (
                      <>
                        <FolderPlus className="h-3 w-3" />
                        Cadastrar nova
                      </>
                    )}
                  </button>
                )}
              </div>

              {isNewClassifMode ? (
                <Input
                  value={newClassifDraft}
                  onChange={(e) => setNewClassifDraft(e.target.value)}
                  placeholder="Ex.: Crise Operacional, Reputação..."
                  className="h-10 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                />
              ) : (
                <SearchableSelect
                  value={selectedClassif}
                  onValueChange={setSelectedClassif}
                  options={classificacaoOptions}
                  placeholder="Selecione uma classificação..."
                  searchPlaceholder="Buscar classificação..."
                />
              )}
            </div>

            <div className="md:col-span-4">
              <Button
                type="button"
                disabled={queryTokens.length === 0 || !effectiveClassificacao}
                onClick={handleAddBuiltQuery}
                className="w-full h-10 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Adicionar Query à Lista
              </Button>
            </div>
          </div>
        </div>

        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/20">
                <TableHead className="w-12 text-xs">#</TableHead>
                <TableHead className="w-52 text-xs">Classificação</TableHead>
                <TableHead className="text-xs">Expressão</TableHead>
                <TableHead className="w-16 text-right text-xs">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {queries.map((item, idx) => (
                <TableRow
                  key={`${item.classificacao}-${item.expressao}-${idx}`}
                  className="border-zinc-100 dark:border-zinc-800/80"
                >
                  <TableCell className="font-mono text-xs text-zinc-400">
                    {String(idx + 1).padStart(2, "0")}
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      {item.classificacao}
                    </span>
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    {formatExpressionPtBr(item.expressao)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        onChange({
                          ...data,
                          query: queries.filter((_, i) => i !== idx),
                        })
                      }
                      className="h-7 w-7 text-zinc-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function MockRedesSociaisEditor({ data, onChange }) {
  const hashtags = Array.isArray(data?.hashtags) ? data.hashtags : [];
  const keywords = Array.isArray(data?.keywords) ? data.keywords : [];
  const perfis = Array.isArray(data?.perfis) ? data.perfis : [];

  const handleAdd = (field, val) => {
    const cur = Array.isArray(data?.[field]) ? data[field] : [];
    if (cur.some((i) => i.toLocaleLowerCase("pt-BR") === val.toLocaleLowerCase("pt-BR"))) {
      toast.warning("Item já cadastrado");
      return false;
    }
    onChange({ ...data, [field]: [...cur, val] });
    return true;
  };

  return (
    <div
      data-tour="wm-config-cidades"
      className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start"
    >
      <MockSimpleTokenCard
        title="Hashtags"
        subtitle="Hashtags acompanhadas nas redes."
        icon={Hash}
        prefix="#"
        placeholder="Ex.: seguranca"
        hintText="Sem espaços."
        items={hashtags}
        emptyMessage="Nenhuma hashtag cadastrada."
        validateInput={(raw) =>
          /\s/.test(raw.replace(/^#+/, ""))
            ? "Hashtags não podem conter espaços."
            : null
        }
        normalizeInput={(raw) => `#${raw.replace(/^#+/, "").trim()}`}
        onAdd={(val) => handleAdd("hashtags", val)}
        onRemove={(val) =>
          onChange({ ...data, hashtags: hashtags.filter((i) => i !== val) })
        }
        onSort={() =>
          onChange({
            ...data,
            hashtags: [...hashtags].sort((a, b) => a.localeCompare(b, "pt-BR")),
          })
        }
      />

      <MockSimpleTokenCard
        title="Keywords"
        subtitle="Palavras-chave monitoradas."
        icon={Tag}
        placeholder="Ex.: entrega, rastreio..."
        hintText="Uma palavra por vez."
        items={keywords}
        emptyMessage="Nenhuma keyword cadastrada."
        validateInput={(raw) =>
          /\s/.test(raw) ? "Informe uma palavra por vez." : null
        }
        normalizeInput={(raw) => raw.trim().toLocaleLowerCase("pt-BR")}
        onAdd={(val) => handleAdd("keywords", val)}
        onRemove={(val) =>
          onChange({ ...data, keywords: keywords.filter((i) => i !== val) })
        }
        onSort={() =>
          onChange({
            ...data,
            keywords: [...keywords].sort((a, b) => a.localeCompare(b, "pt-BR")),
          })
        }
      />

      <MockSimpleTokenCard
        title="Perfis"
        subtitle="Perfis monitorados (@)."
        icon={AtSign}
        prefix="@"
        displayPrefix="@"
        placeholder="Ex.: perfil_oficial"
        hintText="Digite o identificador do perfil."
        items={perfis}
        emptyMessage="Nenhum perfil cadastrado."
        validateInput={(raw) =>
          /\s/.test(raw.replace(/^@+/, ""))
            ? "Perfis não podem conter espaços."
            : null
        }
        normalizeInput={(raw) => raw.replace(/^@+/, "").trim()}
        onAdd={(val) => handleAdd("perfis", val)}
        onRemove={(val) =>
          onChange({ ...data, perfis: perfis.filter((i) => i !== val) })
        }
        onSort={() =>
          onChange({
            ...data,
            perfis: [...perfis].sort((a, b) => a.localeCompare(b, "pt-BR")),
          })
        }
      />
    </div>
  );
}

function FacebookBrandIcon({ className = "h-4 w-4", ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  );
}

function MercadoLivreBrandIcon({ className = "h-4 w-4", ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <ellipse cx="12" cy="12" rx="10" ry="7.2" />
      <path d="M5.5 11.8c1.9-1.6 4.1-2.1 6.5-1 2.4-1.1 4.6-.6 6.5 1" />
      <path d="M8.5 12.6l2 1.6a1.5 1.5 0 0 0 2.1-.1l2.9-2.2" />
    </svg>
  );
}

const MARKETPLACE_PLATAFORMAS = [
  {
    id: "facebook",
    nome: "Facebook Marketplace",
    icon: FacebookBrandIcon,
    descricao: "Busca de anúncios locais por cidade e faixa de preço.",
    disponivel: true,
    idleIconClass: "text-blue-600 dark:text-blue-400",
    activeCardClass:
      "border-blue-500/50 bg-blue-500/10 text-blue-950 dark:text-blue-100",
    activeIconClass: "border-blue-500/30 bg-blue-600 text-white",
    activeCheckClass: "border-blue-600 bg-blue-600 text-white",
    badgeClass:
      "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",
  },
  {
    id: "olx",
    nome: "OLX",
    icon: ShoppingBag,
    descricao: "Varredura regional de classificados por UF/cidade e preço.",
    disponivel: true,
    idleIconClass: "text-purple-600 dark:text-purple-400",
    activeCardClass:
      "border-purple-500/50 bg-purple-500/10 text-purple-950 dark:text-purple-100",
    activeIconClass: "border-purple-500/30 bg-purple-600 text-white",
    activeCheckClass: "border-purple-600 bg-purple-600 text-white",
    badgeClass:
      "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25",
  },
  {
    id: "mercadolivre",
    nome: "Mercado Livre",
    icon: MercadoLivreBrandIcon,
    descricao: "Integração com buscas de anúncios prevista para breve.",
    disponivel: false,
    idleIconClass: "text-amber-600/80 dark:text-amber-400/80",
  },
];

function MockMarketplaceEditor({ data, onChange }) {
  const facebookItems = useMemo(
    () => (Array.isArray(data?.facebook) ? data.facebook : []),
    [data]
  );
  const olxItems = useMemo(
    () => (Array.isArray(data?.olx) ? data.olx : []),
    [data]
  );

  const [selectedPlatforms, setSelectedPlatforms] = useState(["facebook"]);
  const [queryDraft, setQueryDraft] = useState("");
  const [ufDraft, setUfDraft] = useState("");
  const [cidadeDraft, setCidadeDraft] = useState("");
  const [minPriceDraft, setMinPriceDraft] = useState("");
  const [maxPriceDraft, setMaxPriceDraft] = useState("");

  const combinedRows = useMemo(() => {
    const rows = [];
    for (const platId of ["facebook", "olx"]) {
      const meta = MARKETPLACE_PLATAFORMAS.find((p) => p.id === platId);
      const list = platId === "facebook" ? facebookItems : olxItems;
      for (const item of list) {
        rows.push({ platformId: platId, platformMeta: meta, item });
      }
    }
    return rows;
  }, [facebookItems, olxItems]);

  const handleAddSearch = () => {
    if (selectedPlatforms.length === 0 || !queryDraft.trim() || !ufDraft || !cidadeDraft) {
      return;
    }
    const nextFacebook = [...facebookItems];
    const nextOlx = [...olxItems];
    const minP = minPriceDraft ? Number(minPriceDraft) : null;
    const maxP = maxPriceDraft ? Number(maxPriceDraft) : null;

    for (const pid of selectedPlatforms) {
      const newEntry = {
        id: `${pid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        query: queryDraft.trim(),
        cidade: cidadeDraft,
        uf: ufDraft,
        minPrice: Number.isFinite(minP) ? minP : null,
        maxPrice: Number.isFinite(maxP) ? maxP : null,
        enabled: true,
      };
      if (pid === "facebook") nextFacebook.push(newEntry);
      if (pid === "olx") nextOlx.push(newEntry);
    }

    onChange({ ...data, facebook: nextFacebook, olx: nextOlx });
    setQueryDraft("");
    setMinPriceDraft("");
    setMaxPriceDraft("");
    toast.success("Monitoramento de Marketplace adicionado!");
  };

  const handleToggleItem = (platformId, itemId) => {
    const list = platformId === "facebook" ? facebookItems : olxItems;
    const updated = list.map((it) =>
      it.id === itemId ? { ...it, enabled: !it.enabled } : it
    );
    onChange({ ...data, [platformId]: updated });
  };

  const handleRemoveItem = (platformId, itemId) => {
    const list = platformId === "facebook" ? facebookItems : olxItems;
    onChange({ ...data, [platformId]: list.filter((it) => it.id !== itemId) });
  };

  return (
    <div className="space-y-6">
      <Card
        data-tour="wm-config-cidades"
        className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
      >
        <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
              <Store className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold">
                Novo Monitoramento em Marketplaces
              </CardTitle>
              <CardDescription className="text-xs">
                Escolha Facebook Marketplace e/ou OLX, informe o produto, cidade e faixa de preço.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 md:p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {MARKETPLACE_PLATAFORMAS.map((plat) => {
              const PlatIcon = plat.icon;
              const isSelected = selectedPlatforms.includes(plat.id);
              if (!plat.disponivel) {
                return (
                  <div
                    key={plat.id}
                    className="flex items-start gap-3 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-3.5 opacity-70"
                  >
                    <div className={cn("h-8 w-8 rounded-lg border flex items-center justify-center", plat.idleIconClass)}>
                      <PlatIcon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold">{plat.nome}</p>
                        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          Em breve
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-1">{plat.descricao}</p>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={plat.id}
                  type="button"
                  onClick={() =>
                    setSelectedPlatforms((prev) =>
                      prev.includes(plat.id)
                        ? prev.filter((id) => id !== plat.id)
                        : [...prev, plat.id]
                    )
                  }
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                    isSelected
                      ? plat.activeCardClass
                      : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
                  )}
                >
                  <div
                    className={cn(
                      "h-8 w-8 rounded-lg border flex items-center justify-center shrink-0",
                      isSelected ? plat.activeIconClass : plat.idleIconClass
                    )}
                  >
                    <PlatIcon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold">{plat.nome}</p>
                    <p className="text-[11px] opacity-80 mt-0.5">{plat.descricao}</p>
                  </div>
                  <div
                    className={cn(
                      "h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5",
                      isSelected
                        ? plat.activeCheckClass
                        : "border-zinc-300 dark:border-zinc-700"
                    )}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/30 p-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5 space-y-2">
                <Label className="text-xs font-medium">2. O que buscar *</Label>
                <Input
                  value={queryDraft}
                  onChange={(e) => setQueryDraft(e.target.value)}
                  placeholder="Ex.: Rastreador GPS, Pneu 295/80..."
                  className="h-10 text-xs bg-white dark:bg-zinc-900"
                />
              </div>

              <div className="lg:col-span-7">
                <MockUfCidadeSelect
                  uf={ufDraft}
                  cidade={cidadeDraft}
                  onUfChange={setUfDraft}
                  onCidadeChange={setCidadeDraft}
                  required
                  ufLabel="3. Estado (UF)"
                  cidadeLabel="Cidade da busca"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
              <div className="md:col-span-4 space-y-1.5">
                <Label className="text-xs font-medium">Preço mínimo (R$)</Label>
                <Input
                  type="number"
                  value={minPriceDraft}
                  onChange={(e) => setMinPriceDraft(e.target.value)}
                  placeholder="Sem mínimo"
                  className="h-10 text-xs bg-white dark:bg-zinc-900"
                />
              </div>
              <div className="md:col-span-4 space-y-1.5">
                <Label className="text-xs font-medium">Preço máximo (R$)</Label>
                <Input
                  type="number"
                  value={maxPriceDraft}
                  onChange={(e) => setMaxPriceDraft(e.target.value)}
                  placeholder="Sem máximo"
                  className="h-10 text-xs bg-white dark:bg-zinc-900"
                />
              </div>
              <div className="md:col-span-4">
                <Button
                  type="button"
                  disabled={
                    selectedPlatforms.length === 0 ||
                    !queryDraft.trim() ||
                    !ufDraft ||
                    !cidadeDraft
                  }
                  onClick={handleAddSearch}
                  className="w-full h-10 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950"
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Adicionar Monitoramento
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card
        data-tour="wm-config-query"
        className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
      >
        <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90">
          <div className="flex items-center gap-2">
            <CardTitle className="text-sm font-semibold">
              Buscas Configuradas por Plataforma
            </CardTitle>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
              {combinedRows.length}
            </span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/20">
                <TableHead className="w-44 text-xs">Plataforma</TableHead>
                <TableHead className="text-xs">O que buscar</TableHead>
                <TableHead className="text-xs">Cidade / UF</TableHead>
                <TableHead className="text-xs">Faixa de Preço</TableHead>
                <TableHead className="w-28 text-center text-xs">Status</TableHead>
                <TableHead className="w-16 text-right text-xs">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {combinedRows.map(({ platformId, platformMeta, item }) => {
                const RowIcon = platformMeta?.icon || Store;
                const priceLabel = formatPriceRangeLabel(
                  item.minPrice,
                  item.maxPrice
                );
                const isEnabled = item.enabled !== false;
                return (
                  <TableRow
                    key={`${platformId}-${item.id}`}
                    className={cn(!isEnabled && "opacity-60")}
                  >
                    <TableCell className="text-xs">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border",
                          platformMeta?.badgeClass
                        )}
                      >
                        <RowIcon className="h-3 w-3" />
                        {platformMeta?.nome}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs font-semibold">
                      {item.query}
                    </TableCell>
                    <TableCell className="text-xs">
                      {item.cidade} - {item.uf}
                    </TableCell>
                    <TableCell className="text-xs">
                      {priceLabel || "Qualquer valor"}
                    </TableCell>
                    <TableCell className="text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleItem(platformId, item.id)}
                        className={cn(
                          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer",
                          isEnabled
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                            : "bg-zinc-100 dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-800"
                        )}
                      >
                        <Power className="h-3 w-3" />
                        {isEnabled ? "Ativo" : "Pausado"}
                      </button>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveItem(platformId, item.id)}
                        className="h-7 w-7 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Componente Principal do Mock de Webmonitoramento
// ============================================================================
export function WebmonitoramentoMockView() {
  const [mockState, setMockState] = useState(() =>
    createInitialWebmonMockState()
  );
  const [anchorNowMs, setAnchorNowMs] = useState(() => Date.now());
  const [savedConfigSnapshot, setSavedConfigSnapshot] = useState(() =>
    JSON.stringify(createInitialWebmonMockState().config)
  );
  const [activeTab, setActiveTab] = useState("dashboards");
  const [moduloAtivo, setModuloAtivo] = useState("monitoramentoWebSentimento");

  // Estados da aba Dashboards
  const initialDashDates = useMemo(() => computeDateRangeForDays(7), []);
  const [dashPresetId, setDashPresetId] = useState("7d");
  const [dashDraftDe, setDashDraftDe] = useState(initialDashDates.de);
  const [dashDraftAte, setDashDraftAte] = useState(initialDashDates.ate);
  const [dashAppliedDe, setDashAppliedDe] = useState(initialDashDates.de);
  const [dashAppliedAte, setDashAppliedAte] = useState(initialDashDates.ate);
  const [dashFilters, setDashFilters] = useState(EMPTY_DASH_FILTERS);
  const [drilldown, setDrilldown] = useState(null);

  // Estados da aba Feed
  const [feedPresetId, setFeedPresetId] = useState("7d");
  const [feedDraftDe, setFeedDraftDe] = useState(initialDashDates.de);
  const [feedDraftAte, setFeedDraftAte] = useState(initialDashDates.ate);
  const [feedAppliedDe, setFeedAppliedDe] = useState(initialDashDates.de);
  const [feedAppliedAte, setFeedAppliedAte] = useState(initialDashDates.ate);
  const [feedFilters, setFeedFilters] = useState(EMPTY_FEED_FILTERS);
  const [newItemIds, setNewItemIds] = useState(() => new Set());
  const [readerItem, setReaderItem] = useState(null);
  const simSeqRef = useRef(1);

  const clienteAtual = mockState.cliente;
  const modulosAtivos = clienteAtual.modulosAtivos;
  const activeMeta = MODULOS_METADATA[moduloAtivo];

  const moduloConfig = useMemo(() => {
    const cfg = mockState.config;
    if (moduloAtivo === "monitoramentoWebRedesSociais") {
      return {
        tipo: "redesSociais",
        hashtags: cfg.redesSociais.hashtags,
        keywords: cfg.redesSociais.keywords,
        perfis: cfg.redesSociais.perfis,
        query: [],
      };
    }
    if (moduloAtivo === "monitoramentoWebMarketplace") {
      const fb = cfg.marketplace.facebook || [];
      const olx = cfg.marketplace.olx || [];
      const all = [...fb, ...olx];
      const buscas = Array.from(new Set(all.map((i) => i.query).filter(Boolean)));
      const cidades = Array.from(
        new Set(all.map((i) => `${i.cidade} - ${i.uf}`))
      );
      return {
        tipo: "marketplace",
        plataformas: ["Facebook Marketplace", "OLX"],
        buscas,
        cidadesInteresse: cidades,
        query: buscas.map((b) => ({ classificacao: b })),
      };
    }
    const key = moduloAtivo === "monitoramentoWebCargas" ? "cargas" : "sentimento";
    return {
      tipo: key,
      ...cfg[key],
    };
  }, [mockState.config, moduloAtivo]);

  const rawItems = useMemo(
    () => mockState.itemsByModulo[moduloAtivo] || [],
    [mockState.itemsByModulo, moduloAtivo]
  );

  const isMarketplace = moduloAtivo === "monitoramentoWebMarketplace";
  const isRedesSociais = moduloAtivo === "monitoramentoWebRedesSociais";

  // ----------------- LÓGICA DA ABA DASHBOARDS -----------------
  const dashPeriodoMs = useMemo(
    () => dateRangeToMs(dashAppliedDe, dashAppliedAte),
    [dashAppliedDe, dashAppliedAte]
  );

  const dashFilterOptions = useMemo(() => {
    const fontesSet = new Map();
    const ufsSet = new Set();
    const marcasSet = new Map();
    const classifSet = new Map();

    for (const q of moduloConfig?.query || []) {
      const c = typeof q?.classificacao === "string" ? q.classificacao.trim() : "";
      if (c) classifSet.set(c.toLocaleLowerCase("pt-BR"), c);
    }

    for (const item of rawItems) {
      if (item.fonte) fontesSet.set(item.fonte.toLocaleLowerCase("pt-BR"), item.fonte);
      if (item.uf) ufsSet.add(item.uf);
      if (isMarketplace) {
        if (item.cidadeUf) {
          marcasSet.set(item.cidadeUf.toLocaleLowerCase("pt-BR"), item.cidadeUf);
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
  }, [rawItems, moduloConfig, isMarketplace]);

  const dashAllFilteredItems = useMemo(() => {
    return rawItems.filter((item) => {
      if (dashFilters.sentimento && item.sentimento !== dashFilters.sentimento) {
        return false;
      }
      if (
        dashFilters.fonte &&
        (item.fonte || "").toLocaleLowerCase("pt-BR") !==
          dashFilters.fonte.toLocaleLowerCase("pt-BR")
      ) {
        return false;
      }
      if (dashFilters.uf && item.uf !== dashFilters.uf) return false;
      if (dashFilters.marca) {
        if (isMarketplace) {
          if (
            (item.cidadeUf || "").toLocaleLowerCase("pt-BR") !==
            dashFilters.marca.toLocaleLowerCase("pt-BR")
          ) {
            return false;
          }
        } else {
          const cleanTarget = dashFilters.marca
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
        dashFilters.classificacao &&
        (item.classificacao || "").toLocaleLowerCase("pt-BR") !==
          dashFilters.classificacao.toLocaleLowerCase("pt-BR")
      ) {
        return false;
      }
      return true;
    });
  }, [rawItems, dashFilters, isMarketplace]);

  const dashPeriodItems = useMemo(() => {
    if (!dashPeriodoMs.startMs || !dashPeriodoMs.endMs) {
      return dashAllFilteredItems;
    }
    return dashAllFilteredItems.filter(
      (it) => it.ts >= dashPeriodoMs.startMs && it.ts <= dashPeriodoMs.endMs
    );
  }, [dashAllFilteredItems, dashPeriodoMs]);

  const dashKpis = useMemo(() => {
    const total = dashPeriodItems.length;
    let positivo = 0;
    let neutro = 0;
    let negativo = 0;
    for (const it of dashPeriodItems) {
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
  }, [dashPeriodItems]);

  const marketplaceKpis = useMemo(() => {
    const pricedItems = dashPeriodItems.filter(
      (it) => typeof it.price === "number" && Number.isFinite(it.price)
    );
    const priceDropItems = dashPeriodItems.filter((it) => it.priceDropped);
    let sum = 0;
    let minPrice = null;
    let maxPrice = null;
    for (const it of pricedItems) {
      sum += it.price;
      if (minPrice === null || it.price < minPrice) minPrice = it.price;
      if (maxPrice === null || it.price > maxPrice) maxPrice = it.price;
    }
    return {
      pricedItems,
      priceDropItems,
      avgPrice: pricedItems.length > 0 ? sum / pricedItems.length : null,
      minPrice,
      maxPrice,
    };
  }, [dashPeriodItems]);

  const anchor24hMs = useMemo(() => {
    const todayRange = computeDateRangeForDays(1);
    if (dashAppliedAte === todayRange.ate && anchorNowMs > 0) {
      return anchorNowMs;
    }
    return dashPeriodoMs.endMs || anchorNowMs;
  }, [dashAppliedAte, dashPeriodoMs.endMs, anchorNowMs]);

  // ----------------- LÓGICA DA ABA FEED -----------------
  const feedPeriodoMs = useMemo(
    () => dateRangeToMs(feedAppliedDe, feedAppliedAte),
    [feedAppliedDe, feedAppliedAte]
  );

  const cidadesInteresseFeed = useMemo(
    () => moduloConfig?.cidadesInteresse || [],
    [moduloConfig]
  );

  const feedFilterOptions = useMemo(() => {
    const ufsSet = new Set();
    const catSet = new Map();
    const fontesSet = new Map();
    for (const q of moduloConfig?.query || []) {
      if (q.classificacao) {
        catSet.set(q.classificacao.toLocaleLowerCase("pt-BR"), q.classificacao);
      }
    }
    for (const item of rawItems) {
      if (item.uf) ufsSet.add(item.uf);
      if (item.fonte) fontesSet.set(item.fonte.toLocaleLowerCase("pt-BR"), item.fonte);
      if (item.classificacao) {
        catSet.set(item.classificacao.toLocaleLowerCase("pt-BR"), item.classificacao);
      }
    }
    return {
      ufs: Array.from(ufsSet)
        .sort()
        .map((sigla) => ({
          value: sigla,
          label: sigla,
          description: UF_NAME_MAP.get(sigla),
        })),
      fontes: Array.from(fontesSet.values())
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((f) => ({ value: f, label: f })),
      categorias: Array.from(catSet.values())
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((c) => ({ value: c, label: c })),
    };
  }, [rawItems, moduloConfig]);

  const feedFilteredItems = useMemo(() => {
    const q = feedFilters.busca.trim().toLocaleLowerCase("pt-BR");
    return [...rawItems]
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .filter((item) => {
        if (
          feedPeriodoMs.startMs &&
          feedPeriodoMs.endMs &&
          (item.ts < feedPeriodoMs.startMs || item.ts > feedPeriodoMs.endMs)
        ) {
          return false;
        }
        if (feedFilters.uf && item.uf !== feedFilters.uf) return false;
        if (
          feedFilters.apenasCidadesInteresse &&
          !matchesAnyCidadeInteresse(item, cidadesInteresseFeed)
        ) {
          return false;
        }
        if (
          feedFilters.fonte &&
          (item.fonte || "").toLocaleLowerCase("pt-BR") !==
            feedFilters.fonte.toLocaleLowerCase("pt-BR")
        ) {
          return false;
        }
        if (
          feedFilters.classificacao &&
          (item.classificacao || "").toLocaleLowerCase("pt-BR") !==
            feedFilters.classificacao.toLocaleLowerCase("pt-BR")
        ) {
          return false;
        }
        if (feedFilters.sentimento && item.sentimento !== feedFilters.sentimento) {
          return false;
        }
        if (q) {
          const hay = [item.titulo, item.resumo, item.fonte, item.cidadeUf]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("pt-BR");
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [rawItems, feedFilters, feedPeriodoMs, cidadesInteresseFeed]);

  const handlePushLiveItem = useCallback(
    (showToast = true) => {
      const nextSeq = simSeqRef.current;
      simSeqRef.current += 1;
      const now = Date.now();
      setAnchorNowMs(now);
      const novo = createExtraSimulatedFeedItem(moduloAtivo, nextSeq, now);
      setMockState((prev) => ({
        ...prev,
        itemsByModulo: {
          ...prev.itemsByModulo,
          [moduloAtivo]: [novo, ...(prev.itemsByModulo[moduloAtivo] || [])],
        },
      }));
      setNewItemIds((prev) => {
        const next = new Set(prev);
        next.add(novo.id);
        return next;
      });
      if (showToast) {
        toast.success("Nova publicação recebida em tempo real", {
          description: novo.titulo,
        });
      }
    },
    [moduloAtivo]
  );

  // Entrega automática de uma ocorrência nova quando entra no Feed pela 1ª vez
  const autoFeedTickedRef = useRef(false);
  useEffect(() => {
    if (activeTab !== "feed" || autoFeedTickedRef.current) return;
    const tid = setTimeout(() => {
      autoFeedTickedRef.current = true;
      handlePushLiveItem(true);
    }, 1800);
    return () => clearTimeout(tid);
  }, [activeTab, handlePushLiveItem]);

  const handleEditSentimento = async (item, novoSentimento) => {
    setMockState((prev) => ({
      ...prev,
      itemsByModulo: {
        ...prev.itemsByModulo,
        [moduloAtivo]: (prev.itemsByModulo[moduloAtivo] || []).map((it) =>
          it.id === item.id
            ? { ...it, sentimento: novoSentimento, sentimentoEditado: true }
            : it
        ),
      },
    }));
    if (readerItem?.id === item.id) {
      setReaderItem((prev) =>
        prev
          ? { ...prev, sentimento: novoSentimento, sentimentoEditado: true }
          : null
      );
    }
    toast.success("Sentimento atualizado!", {
      description: `Classificação alterada manualmente para ${novoSentimento}.`,
    });
  };

  // ----------------- LÓGICA DA ABA CONFIGURAR -----------------
  const activeConfigKey = activeMeta?.configKey || "sentimento";
  const activeConfigData = mockState.config[activeConfigKey] || {};
  const hasConfigChanges =
    JSON.stringify(mockState.config) !== savedConfigSnapshot;

  const handleUpdateActiveConfig = (nextEntry) => {
    setMockState((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        [activeConfigKey]: nextEntry,
      },
    }));
  };

  const totalGeralItens = useMemo(() => {
    const cfg = mockState.config || {};
    let total = 0;
    for (const modId of modulosAtivos) {
      const key = MODULOS_METADATA[modId]?.configKey;
      const entry = key ? cfg[key] : null;
      if (!entry) continue;
      if (key === "redesSociais") {
        total +=
          (entry.hashtags?.length || 0) +
          (entry.keywords?.length || 0) +
          (entry.perfis?.length || 0);
      } else if (key === "marketplace") {
        total += (entry.facebook?.length || 0) + (entry.olx?.length || 0);
      } else {
        total +=
          (entry.cidadesInteresse?.length || 0) +
          (entry.keywords?.length || 0) +
          (entry.query?.length || 0);
      }
    }
    return total;
  }, [mockState.config, modulosAtivos]);

  const moduloSelectOptions = useMemo(
    () =>
      modulosAtivos
        .map((id) => {
          const meta = MODULOS_METADATA[id];
          if (!meta) return null;
          return { value: id, label: meta.nomeCompleto };
        })
        .filter(Boolean),
    [modulosAtivos]
  );

  const handleSaveConfig = () => {
    setSavedConfigSnapshot(JSON.stringify(mockState.config));
    toast.success("Alterações salvas com sucesso!", {
      description:
        "O motor de monitoramento passa a utilizar as novas regras automaticamente.",
    });
  };

  const handleReloadConfig = () => {
    try {
      const parsed = JSON.parse(savedConfigSnapshot);
      setMockState((prev) => ({
        ...prev,
        config: parsed,
      }));
      toast.info("Configurações recarregadas.");
    } catch {
      // ignora fallback
    }
  };

  const handleResetMock = () => {
    const now = Date.now();
    const fresh = createInitialWebmonMockState(now);
    setAnchorNowMs(now);
    setMockState(fresh);
    setSavedConfigSnapshot(JSON.stringify(fresh.config));
    setDashFilters(EMPTY_DASH_FILTERS);
    setFeedFilters(EMPTY_FEED_FILTERS);
    setNewItemIds(new Set());
    setReaderItem(null);
    setDrilldown(null);
    autoFeedTickedRef.current = false;
    simSeqRef.current = 1;
    toast.info("Dados restaurados", {
      description: "O painel voltou ao cenário inicial.",
    });
  };

  // ----------------- TOUR GUIADO (DRIVER.JS) -----------------
  const allTourSteps = useMemo(
    () => [
      {
        id: "wm-tabs",
        tab: "dashboards",
        shortLabel: "Abas do módulo",
        element: '[data-tour="wm-tabs"]',
        title: "As 3 áreas do módulo",
        description:
          "Alterne entre Dashboards (indicadores e gráficos), Feed (publicações em tempo real) e Configurar (suas regras de monitoramento).",
        instruction:
          "Navegue pelas abas acima ou avance passo a passo pelo tour.",
        side: "bottom",
        align: "start",
      },
      {
        id: "wm-modulo-switcher",
        tab: "dashboards",
        shortLabel: "4 Motores de busca",
        element: '[data-tour="wm-modulo-switcher"]',
        title: "Escolha do motor de monitoramento",
        description:
          "Alterne entre seus motores ativos: Sentimento (imprensa), Cargas (ocorrências rodoviárias), Redes Sociais (perfis e hashtags) e Marketplaces (Facebook e OLX).",
        instruction:
          "Troque para Cargas, Redes Sociais ou Marketplaces e veja seus indicadores se adaptarem na hora.",
        side: "bottom",
        align: "start",
      },
      {
        id: "wm-dash-filters",
        tab: "dashboards",
        shortLabel: "Filtros e Período",
        element: '[data-tour="wm-dash-filters"]',
        title: "Período e filtros rápidos",
        description:
          "Escolha o recorte (Últimas 24h, 7, 15, 30 dias ou personalizado) e filtre por Sentimento, Fonte/Plataforma, Estado, Marca/Cidade ou Assunto.",
        side: "bottom",
        align: "start",
      },
      {
        id: "wm-dash-kpis",
        tab: "dashboards",
        shortLabel: "KPIs clicáveis",
        element: '[data-tour="wm-dash-kpis"]',
        title: "Indicadores clicáveis",
        description:
          "Acompanhe o volume total e a distribuição por sentimento (ou preço médio, menor preço e quedas de preço em Marketplaces).",
        instruction:
          "Clique em qualquer card para filtrar os gráficos ou abrir a lista de publicações.",
        side: "bottom",
        align: "start",
      },
      {
        id: "wm-dash-charts-top",
        tab: "dashboards",
        shortLabel: "Polaridade e Fontes",
        element: '[data-tour="wm-dash-charts-top"]',
        title: "Sentimento e principais fontes",
        description:
          "Compare a polaridade das suas Top Keywords e acompanhe o ranking Top 5 das fontes que mais publicaram no período.",
        instruction:
          "Clique em qualquer barra ou fatia para abrir os detalhes na lateral.",
        side: "top",
        align: "center",
      },
      {
        id: "wm-dash-charts-bottom",
        tab: "dashboards",
        shortLabel: "Evolução temporal",
        element: '[data-tour="wm-dash-charts-bottom"]',
        title: "Evolução por marca, assunto e hora",
        description:
          "Visualize tendências diárias (Linhas, Barras ou Radar) e o volume hora a hora nas últimas 24h para identificar picos rapidamente.",
        side: "top",
        align: "center",
      },
      {
        id: "wm-feed-live",
        tab: "feed",
        shortLabel: "Feed Ao Vivo",
        element: '[data-tour="wm-feed-live"]',
        title: "Feed em tempo real",
        description:
          "Cada matéria, ocorrência ou anúncio aparece aqui conforme é coletado ao vivo, destacando automaticamente as novas entradas.",
        instruction:
          "Clique em 'Atualizar' para buscar novas ocorrências ou acompanhe o selo Ao vivo.",
        side: "bottom",
        align: "start",
      },
      {
        id: "wm-feed-filters",
        tab: "feed",
        shortLabel: "Filtros do Feed",
        element: '[data-tour="wm-feed-filters"]',
        title: "Cidades de interesse e busca",
        description:
          "Filtre por UF, Categoria, Sentimento ou texto e ative 'Cidades de interesse' para focar só nas praças estratégicas da sua operação.",
        side: "bottom",
        align: "start",
      },
      {
        id: "wm-feed-list",
        tab: "feed",
        shortLabel: "Cartões e Reclassificação",
        element: '[data-tour="wm-feed-list"]',
        title: "Leitura completa e ajuste de sentimento",
        description:
          "Clique nas tags para filtrar na hora, abra o leitor completo na lateral ou use o ícone de lápis para ajustar manualmente o sentimento.",
        instruction:
          "Clique no lápis ao lado do sentimento ou em 'Ler conteúdo' em qualquer card.",
        side: "top",
        align: "start",
      },
      {
        id: "wm-config-cidades",
        tab: "configurar",
        shortLabel: "Cidades e Keywords",
        element: '[data-tour="wm-config-cidades"]',
        title: "Onde e o que monitorar",
        description:
          "Defina suas Cidades de Interesse, Keywords e Top 3 Keywords (ou Hashtags/Perfis em Redes Sociais e Produtos/Preços em Marketplaces).",
        side: "bottom",
        align: "start",
      },
      {
        id: "wm-config-query",
        tab: "configurar",
        shortLabel: "Construtor E / OU",
        element: '[data-tour="wm-config-query"]',
        title: "Construtor visual de queries",
        description:
          "Combine palavras com operadores E e OU sem sintaxe técnica e vincule cada regra a uma Classificação de assunto.",
        side: "top",
        align: "center",
      },
      {
        id: "wm-config-save",
        tab: "configurar",
        shortLabel: "Salvar Configuração",
        element: '[data-tour="wm-config-save"]',
        title: "Publicação imediata das regras",
        description:
          "Ao salvar, o motor passa a coletar e classificar novos resultados conforme suas regras.",
        side: "bottom",
        align: "end",
      },
    ],
    []
  );

  const handlePrepareStep = useCallback(async (step) => {
    if (step?.tab) {
      setActiveTab(step.tab);
    }
  }, []);

  const { startTour } = useComercialDriverTour({
    steps: allTourSteps,
    onPrepareStep: handlePrepareStep,
  });

  const handleStartTabTour = () => {
    const firstIdx = allTourSteps.findIndex((s) => s.tab === activeTab);
    startTour(firstIdx >= 0 ? firstIdx : 0);
  };

  const activeTabMeta = TABS.find((t) => t.id === activeTab);

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1520px] mx-auto">
      {/* Barra Superior de Tour Guiado */}
      <ComercialTourBar
        moduloNome="Webmonitoramento"
        resumoExplicativo="Acompanhe seus indicadores, feed ao vivo e regras de monitoramento em um só lugar."
        steps={allTourSteps}
        activeTabLabel={activeTabMeta?.label}
        onStartFullTour={() => startTour(0)}
        onStartTabTour={handleStartTabTour}
        onJumpToStep={(idx) => startTour(idx)}
        onResetMock={handleResetMock}
      />

      {/* Navegação entre as 3 telas do Webmonitoramento (Dashboards, Feed, Configurar) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          data-tour="wm-tabs"
          className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900/80 p-1"
        >
          {TABS.map((tab) => {
            const TabIcon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer",
                  isActive
                    ? "bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs border border-zinc-200/80 dark:border-zinc-800"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
                )}
              >
                <TabIcon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cabeçalho fiel à página ativa do clientes-aesir */}
      {activeTab === "dashboards" ? (
        <div className="flex flex-col gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800 md:flex-row md:items-center md:justify-between">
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

          <Button
            type="button"
            variant="outline"
            onClick={() => toast.success("Indicadores atualizados!")}
            className="border-zinc-200 dark:border-zinc-800 self-start md:self-auto"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Atualizar dados
          </Button>
        </div>
      ) : activeTab === "feed" ? (
        <div
          data-tour="wm-feed-live"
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
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Ao vivo
                </span>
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
                onClick={() => setNewItemIds(new Set())}
                className="border-sky-500/30 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
              >
                <CheckCheck className="h-4 w-4 mr-1.5" />
                Limpar destaque ({newItemIds.size})
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={() => handlePushLiveItem(true)}
              className="border-zinc-200 dark:border-zinc-800"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Atualizar
            </Button>
          </div>
        </div>
      ) : (
        <div
          data-tour="wm-config-save"
          className="flex flex-col gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800 md:flex-row md:items-center md:justify-between"
        >
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-xl bg-zinc-900/5 dark:bg-zinc-100/10 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                Configuração do Webmonitoramento
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Configure os parâmetros de monitoramento por módulo contratado.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasConfigChanges ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 font-medium">
                Alterações não salvas
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Sincronizado ({totalGeralItens})
              </span>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={handleReloadConfig}
              className="border-zinc-200 dark:border-zinc-800"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Recarregar
            </Button>

            <Button
              type="button"
              onClick={handleSaveConfig}
              disabled={!hasConfigChanges}
              className="bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 shadow-sm disabled:opacity-50"
            >
              <Save className="h-4 w-4 mr-2" />
              Salvar Alterações
            </Button>
          </div>
        </div>
      )}

      {/* Seletor de Módulo Contratado (padrão clientes-aesir: SearchableSelect + atalhos) */}
      <Card
        data-tour="wm-modulo-switcher"
        className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
      >
        <CardContent className="p-4 md:p-5">
          <div className="grid grid-cols-1 gap-4 items-end">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-zinc-500" />
                {activeTab === "dashboards"
                  ? "Serviço contratado"
                  : activeTab === "feed"
                  ? "Tipo de webmonitoramento"
                  : "Módulo contratado"}
              </Label>
              <SearchableSelect
                value={moduloAtivo}
                onValueChange={(val) => {
                  if (!val) return;
                  setModuloAtivo(val);
                  setDashFilters(EMPTY_DASH_FILTERS);
                  setFeedFilters(EMPTY_FEED_FILTERS);
                }}
                options={moduloSelectOptions}
                placeholder="Selecione o serviço..."
                searchPlaceholder="Buscar serviço..."
                emptyMessage="Nenhum serviço disponível."
                icon={Layers}
              />
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap gap-2">
            {modulosAtivos.map((modId) => {
              const meta = MODULOS_METADATA[modId];
              if (!meta) return null;
              const Icon = meta.icon;
              const isActive = modId === moduloAtivo;
              const entry = mockState.config?.[meta.configKey] || {};
              const resumo =
                meta.configKey === "redesSociais"
                  ? `${entry.hashtags?.length || 0} hashtags • ${entry.keywords?.length || 0} keywords • ${entry.perfis?.length || 0} perfis`
                  : meta.configKey === "marketplace"
                  ? `${entry.facebook?.length || 0} Facebook • ${entry.olx?.length || 0} OLX`
                  : `${entry.cidadesInteresse?.length || 0} cidades • ${entry.keywords?.length || 0} keywords • ${entry.query?.length || 0} queries`;

              return (
                <button
                  key={modId}
                  type="button"
                  onClick={() => {
                    setModuloAtivo(modId);
                    setDashFilters(EMPTY_DASH_FILTERS);
                    setFeedFilters(EMPTY_FEED_FILTERS);
                  }}
                  className={cn(
                    "inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer",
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
                  {activeTab === "configurar" ? (
                    <div>
                      <p className="font-semibold leading-tight">{meta.nome}</p>
                      <p
                        className={cn(
                          "text-[11px] font-normal leading-tight mt-0.5",
                          isActive
                            ? "text-zinc-300 dark:text-zinc-600"
                            : "text-zinc-500 dark:text-zinc-400"
                        )}
                      >
                        {resumo}
                      </p>
                    </div>
                  ) : (
                    <span>{meta.nome}</span>
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* CONTEÚDO DA ABA ATIVA */}
      <AnimatePresence mode="wait">
        {activeTab === "dashboards" && (
          <motion.div
            key={`dash-${moduloAtivo}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            <div data-tour="wm-dash-filters">
              <DashboardsFilters
                moduloTipo={moduloConfig?.tipo || "sentimento"}
                presetId={dashPresetId}
                onSelectPreset={(preset) => {
                  setDashPresetId(preset.id);
                  if (!preset.days) return;
                  const range = computeDateRangeForDays(preset.days);
                  setDashDraftDe(range.de);
                  setDashDraftAte(range.ate);
                  setDashAppliedDe(range.de);
                  setDashAppliedAte(range.ate);
                }}
                draftDe={dashDraftDe}
                draftAte={dashDraftAte}
                appliedDe={dashAppliedDe}
                appliedAte={dashAppliedAte}
                onDraftDeChange={(val) => {
                  setDashPresetId("custom");
                  setDashDraftDe(val);
                }}
                onDraftAteChange={(val) => {
                  setDashPresetId("custom");
                  setDashDraftAte(val);
                }}
                onApplyCustomDates={() => {
                  if (!dashDraftDe || !dashDraftAte) return;
                  if (dashDraftDe > dashDraftAte) {
                    toast.warning("Intervalo inválido");
                    return;
                  }
                  setDashAppliedDe(dashDraftDe);
                  setDashAppliedAte(dashDraftAte);
                }}
                loading={false}
                filters={dashFilters}
                onFilterChange={(field, val) =>
                  setDashFilters((prev) => ({ ...prev, [field]: val || "" }))
                }
                onClearFilters={() => setDashFilters(EMPTY_DASH_FILTERS)}
                options={dashFilterOptions}
              />
            </div>

            {/* KPIs */}
            <div data-tour="wm-dash-kpis">
              {isMarketplace ? (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card
                    onClick={() =>
                      dashPeriodItems.length > 0 &&
                      setDrilldown({
                        title: "Todos os anúncios no período",
                        subtitle: `${dashAppliedDe} até ${dashAppliedAte}`,
                        items: dashPeriodItems,
                      })
                    }
                    className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs cursor-pointer hover:border-zinc-400"
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">
                          Anúncios no período
                        </p>
                        <p className="text-2xl font-bold mt-0.5">
                          {dashKpis.total}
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
                    className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs cursor-pointer hover:border-blue-500/50"
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">Preço médio</p>
                        <p className="text-xl sm:text-2xl font-bold mt-0.5">
                          {marketplaceKpis.avgPrice !== null
                            ? brlFormatter.format(marketplaceKpis.avgPrice)
                            : "—"}
                        </p>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                        <DollarSign className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card
                    onClick={() =>
                      marketplaceKpis.pricedItems.length > 0 &&
                      setDrilldown({
                        title: "Anúncios a partir do menor preço",
                        items: [...marketplaceKpis.pricedItems].sort(
                          (a, b) => (a.price || 0) - (b.price || 0)
                        ),
                      })
                    }
                    className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs cursor-pointer hover:border-amber-500/50"
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">
                          Menor preço encontrado
                        </p>
                        <p className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                          {marketplaceKpis.minPrice !== null
                            ? brlFormatter.format(marketplaceKpis.minPrice)
                            : "—"}
                        </p>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
                        <Tag className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card
                    onClick={() =>
                      marketplaceKpis.priceDropItems.length > 0 &&
                      setDrilldown({
                        title: "Anúncios com queda de preço",
                        items: marketplaceKpis.priceDropItems,
                      })
                    }
                    className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs cursor-pointer hover:border-emerald-500/50"
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">Quedas de preço</p>
                        <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {marketplaceKpis.priceDropItems.length}
                        </p>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                        <TrendingDown className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                    </CardContent>
                  </Card>
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card
                    onClick={() =>
                      dashPeriodItems.length > 0 &&
                      setDrilldown({
                        title: "Todas as publicações no período",
                        subtitle: `${dashAppliedDe} até ${dashAppliedAte}`,
                        items: dashPeriodItems,
                      })
                    }
                    className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs cursor-pointer hover:border-zinc-400"
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">
                          Publicações no período
                        </p>
                        <p className="text-2xl font-bold mt-0.5">
                          {dashKpis.total}
                        </p>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                        <FileText className="h-5 w-5 text-zinc-600 dark:text-zinc-300" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card
                    onClick={() =>
                      setDashFilters((prev) => ({
                        ...prev,
                        sentimento:
                          prev.sentimento === "POSITIVO" ? "" : "POSITIVO",
                      }))
                    }
                    className={cn(
                      "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs cursor-pointer hover:border-emerald-500/50",
                      dashFilters.sentimento === "POSITIVO" &&
                        "ring-2 ring-emerald-500 border-emerald-500"
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">Positivas</p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                            {dashKpis.positivo}
                          </span>
                          <span className="text-xs text-zinc-400">
                            ({dashKpis.positivoPct}%)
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
                      setDashFilters((prev) => ({
                        ...prev,
                        sentimento: prev.sentimento === "NEUTRO" ? "" : "NEUTRO",
                      }))
                    }
                    className={cn(
                      "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs cursor-pointer hover:border-zinc-400",
                      dashFilters.sentimento === "NEUTRO" &&
                        "ring-2 ring-zinc-500 border-zinc-500"
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">Neutras</p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-2xl font-bold">
                            {dashKpis.neutro}
                          </span>
                          <span className="text-xs text-zinc-400">
                            ({dashKpis.neutroPct}%)
                          </span>
                        </div>
                      </div>
                      <div className="h-10 w-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                        <Minus className="h-5 w-5 text-zinc-500" />
                      </div>
                    </CardContent>
                  </Card>

                  <Card
                    onClick={() =>
                      setDashFilters((prev) => ({
                        ...prev,
                        sentimento:
                          prev.sentimento === "NEGATIVO" ? "" : "NEGATIVO",
                      }))
                    }
                    className={cn(
                      "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs cursor-pointer hover:border-red-500/50",
                      dashFilters.sentimento === "NEGATIVO" &&
                        "ring-2 ring-red-500 border-red-500"
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-zinc-500">Negativas</p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-2xl font-bold text-red-600 dark:text-red-400">
                            {dashKpis.negativo}
                          </span>
                          <span className="text-xs text-zinc-400">
                            ({dashKpis.negativoPct}%)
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
            </div>

            {/* Gráficos Linha 1 */}
            <div
              data-tour="wm-dash-charts-top"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
            >
              <div className="lg:col-span-7">
                <SentimentoKeywordsCard
                  items={dashPeriodItems}
                  moduloConfig={moduloConfig}
                  onDrilldown={setDrilldown}
                />
              </div>
              <div className="lg:col-span-5">
                <PrincipaisFontesCard
                  items={dashPeriodItems}
                  moduloConfig={moduloConfig}
                  onDrilldown={setDrilldown}
                />
              </div>
            </div>

            {/* Gráficos Linha 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-6">
                <CidadesInteresseCard
                  items={dashPeriodItems}
                  moduloConfig={moduloConfig}
                  onDrilldown={setDrilldown}
                />
              </div>
              <div className="lg:col-span-6">
                <EvolucaoMarcaCard
                  items={dashPeriodItems}
                  moduloConfig={moduloConfig}
                  startMs={dashPeriodoMs.startMs}
                  endMs={dashPeriodoMs.endMs}
                  onDrilldown={setDrilldown}
                />
              </div>
            </div>

            {/* Gráficos Linha 3 & 4 */}
            <div data-tour="wm-dash-charts-bottom" className="space-y-6">
              <EvolucaoSentimentoCard
                items={dashPeriodItems}
                moduloConfig={moduloConfig}
                startMs={dashPeriodoMs.startMs}
                endMs={dashPeriodoMs.endMs}
                onDrilldown={setDrilldown}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-6">
                  <EvolucaoAssuntoCard
                    items={dashPeriodItems}
                    moduloConfig={moduloConfig}
                    startMs={dashPeriodoMs.startMs}
                    endMs={dashPeriodoMs.endMs}
                    onDrilldown={setDrilldown}
                  />
                </div>
                <div className="lg:col-span-6">
                  <EvolucaoHoraCard
                    allFilteredItems={dashAllFilteredItems}
                    moduloConfig={moduloConfig}
                    anchorEndMs={anchor24hMs}
                    onDrilldown={setDrilldown}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === "feed" && (
          <motion.div
            key={`feed-${moduloAtivo}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-5"
          >
            {/* Filtros do Feed */}
            <Card
              data-tour="wm-feed-filters"
              className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs"
            >
              <CardContent className="p-4 md:p-5 space-y-4">
                <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800/80">
                  <div className="space-y-2">
                    <Label className="text-xs font-medium flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                      Período das publicações
                    </Label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {FEED_PERIOD_PRESETS.map((preset) => {
                        const isSelected = feedPresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setFeedPresetId(preset.id);
                              if (!preset.days) return;
                              const range = computeDateRangeForDays(preset.days);
                              setFeedDraftDe(range.de);
                              setFeedDraftAte(range.ate);
                              setFeedAppliedDe(range.de);
                              setFeedAppliedAte(range.ate);
                            }}
                            className={cn(
                              "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer",
                              isSelected
                                ? "bg-zinc-900 text-zinc-50 border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100"
                                : "bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800"
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-500">De</Label>
                      <Input
                        type="date"
                        value={feedDraftDe}
                        onChange={(e) => {
                          setFeedPresetId("custom");
                          setFeedDraftDe(e.target.value);
                        }}
                        className="h-9 w-40 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-500">Até</Label>
                      <Input
                        type="date"
                        value={feedDraftAte}
                        onChange={(e) => {
                          setFeedPresetId("custom");
                          setFeedDraftAte(e.target.value);
                        }}
                        className="h-9 w-40 text-xs"
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        feedDraftDe === feedAppliedDe &&
                        feedDraftAte === feedAppliedAte
                      }
                      onClick={() => {
                        setFeedAppliedDe(feedDraftDe);
                        setFeedAppliedAte(feedDraftAte);
                      }}
                      className="h-9 px-3"
                    >
                      <Check className="h-3.5 w-3.5 mr-1" />
                      Aplicar
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-2 space-y-1.5">
                    <Label className="text-xs font-medium">Estado</Label>
                    <SearchableSelect
                      value={feedFilters.uf}
                      onValueChange={(val) =>
                        setFeedFilters((p) => ({ ...p, uf: val || "" }))
                      }
                      options={feedFilterOptions.ufs}
                      placeholder="Todos"
                      clearOptionLabel="Todos os estados"
                      allowClear
                      icon={MapPin}
                    />
                  </div>

                  <div
                    className={cn(
                      "space-y-1.5",
                      isMarketplace ? "lg:col-span-2" : "lg:col-span-3"
                    )}
                  >
                    <Label className="text-xs font-medium">
                      Cidades de interesse
                    </Label>
                    <button
                      type="button"
                      disabled={isRedesSociais || cidadesInteresseFeed.length === 0}
                      onClick={() =>
                        setFeedFilters((p) => ({
                          ...p,
                          apenasCidadesInteresse: !p.apenasCidadesInteresse,
                        }))
                      }
                      className={cn(
                        "flex h-10 w-full items-center justify-between gap-2 rounded-md border px-3 text-xs transition-all cursor-pointer disabled:opacity-50",
                        feedFilters.apenasCidadesInteresse
                          ? "border-zinc-900 bg-zinc-900/5 font-medium dark:border-zinc-200 dark:bg-zinc-100/10"
                          : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60"
                      )}
                    >
                      <span className="truncate">
                        {isRedesSociais
                          ? "Não aplicável"
                          : `Cadastradas (${cidadesInteresseFeed.length})`}
                      </span>
                      <span
                        className={cn(
                          "inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors",
                          feedFilters.apenasCidadesInteresse
                            ? "bg-zinc-900 dark:bg-zinc-100"
                            : "bg-zinc-200 dark:bg-zinc-800"
                        )}
                      >
                        <span
                          className={cn(
                            "h-4 w-4 rounded-full bg-white dark:bg-zinc-950 transition-all",
                            feedFilters.apenasCidadesInteresse
                              ? "ml-auto"
                              : "mr-auto"
                          )}
                        />
                      </span>
                    </button>
                  </div>

                  {isMarketplace && (
                    <div className="lg:col-span-2 space-y-1.5">
                      <Label className="text-xs font-medium">Plataforma</Label>
                      <SearchableSelect
                        value={feedFilters.fonte}
                        onValueChange={(val) =>
                          setFeedFilters((p) => ({ ...p, fonte: val || "" }))
                        }
                        options={feedFilterOptions.fontes}
                        placeholder="Todas"
                        clearOptionLabel="Todas"
                        allowClear
                        icon={Store}
                      />
                    </div>
                  )}

                  <div
                    className={cn(
                      "space-y-1.5",
                      isMarketplace ? "lg:col-span-2" : "lg:col-span-3"
                    )}
                  >
                    <Label className="text-xs font-medium">
                      {isMarketplace ? "Produto / Busca" : "Categoria"}
                    </Label>
                    <SearchableSelect
                      value={feedFilters.classificacao}
                      onValueChange={(val) =>
                        setFeedFilters((p) => ({
                          ...p,
                          classificacao: val || "",
                        }))
                      }
                      options={feedFilterOptions.categorias}
                      placeholder="Todas"
                      clearOptionLabel="Todas"
                      allowClear
                      icon={Layers}
                    />
                  </div>

                  <div className="lg:col-span-2 space-y-1.5">
                    <Label className="text-xs font-medium">Sentimento</Label>
                    <SearchableSelect
                      value={feedFilters.sentimento}
                      onValueChange={(val) =>
                        setFeedFilters((p) => ({
                          ...p,
                          sentimento: val || "",
                        }))
                      }
                      options={SENTIMENTO_OPTIONS}
                      placeholder="Todos"
                      clearOptionLabel="Todos"
                      allowClear
                      icon={Smile}
                    />
                  </div>

                  <div className="lg:col-span-2 space-y-1.5">
                    <Label className="text-xs font-medium">Buscar</Label>
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        value={feedFilters.busca}
                        onChange={(e) =>
                          setFeedFilters((p) => ({
                            ...p,
                            busca: e.target.value,
                          }))
                        }
                        placeholder="Título ou fonte..."
                        className="h-10 pl-8 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <span>
                    Exibindo{" "}
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {feedFilteredItems.length}
                    </strong>{" "}
                    publicações
                  </span>
                  {(feedFilters.uf ||
                    feedFilters.apenasCidadesInteresse ||
                    feedFilters.fonte ||
                    feedFilters.classificacao ||
                    feedFilters.sentimento ||
                    feedFilters.busca) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setFeedFilters(EMPTY_FEED_FILTERS)}
                      className="h-7 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5 mr-1" />
                      Limpar filtros
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Lista de Publicações */}
            <div data-tour="wm-feed-list" className="space-y-3.5">
              {feedFilteredItems.length === 0 ? (
                <Card className="border-zinc-200 dark:border-zinc-800">
                  <CardContent className="py-14 flex flex-col items-center text-center gap-2">
                    <Inbox className="h-6 w-6 text-zinc-400" />
                    <p className="text-sm font-semibold">
                      Nenhuma publicação encontrada
                    </p>
                    <p className="text-xs text-zinc-500">
                      Ajuste os filtros ou clique em Atualizar acima.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                feedFilteredItems.map((item) => (
                  <FeedItemCard
                    key={item.id}
                    item={item}
                    isNew={newItemIds.has(item.id)}
                    isMarketplace={isMarketplace}
                    canEditSentimento
                    onEditSentimento={handleEditSentimento}
                    onOpenReader={setReaderItem}
                    onMarkSeen={(id) =>
                      setNewItemIds((prev) => {
                        const next = new Set(prev);
                        next.delete(id);
                        return next;
                      })
                    }
                    onQuickFilter={(field, value) =>
                      setFeedFilters((prev) => ({
                        ...prev,
                        [field]: prev[field] === value ? "" : value,
                      }))
                    }
                  />
                ))
              )}
            </div>
          </motion.div>
        )}

        {activeTab === "configurar" && (
          <motion.div
            key={`cfg-${moduloAtivo}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            {moduloAtivo === "monitoramentoWebRedesSociais" ? (
              <MockRedesSociaisEditor
                data={activeConfigData}
                onChange={handleUpdateActiveConfig}
              />
            ) : moduloAtivo === "monitoramentoWebMarketplace" ? (
              <MockMarketplaceEditor
                data={activeConfigData}
                onChange={handleUpdateActiveConfig}
              />
            ) : (
              <MockSentimentoCargasEditor
                data={activeConfigData}
                onChange={handleUpdateActiveConfig}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Drilldown Sheet das Dashboards */}
      <DrilldownSheet
        drilldown={drilldown}
        onClose={() => setDrilldown(null)}
        onApplyQuickFilter={(qf) => {
          if (qf?.field) {
            setDashFilters((prev) => ({
              ...prev,
              [qf.field]: qf.value || "",
            }));
          }
        }}
      />

      {/* Reader Sheet do Feed */}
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
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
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
                  {SENTIMENTO_OPTIONS.map((opt) => {
                    const active = readerItem.sentimento === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleEditSentimento(readerItem, opt.value)}
                        className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer",
                          active
                            ? "bg-zinc-900 text-zinc-50 border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 font-semibold"
                            : "bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800"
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
                  {readerItem.sentimentoEditado && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                      <Pencil className="h-3 w-3" />
                      editado
                    </span>
                  )}
                </SheetDescription>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto space-y-4">
                {readerItem.imageUrl && (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden flex items-center justify-center max-h-64 bg-zinc-100 dark:bg-zinc-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={readerItem.imageUrl}
                      alt={readerItem.titulo}
                      className="max-h-64 w-auto object-contain"
                    />
                  </div>
                )}

                <div className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                  {readerItem.textoCompleto || readerItem.resumo}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
