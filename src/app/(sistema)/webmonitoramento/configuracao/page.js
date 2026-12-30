"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Radar,
  Package,
  Smile,
  Globe,
  Search,
  Tag,
  Hash,
  AtSign,
  MapPin,
  Star,
  Plus,
  Trash2,
  Save,
  Loader2,
  RefreshCw,
  CheckCircle2,
  ArrowDownAZ,
  Building2,
  Layers,
  ShieldAlert,
  AlertCircle,
  SlidersHorizontal,
  X,
  FolderPlus,
  ListFilter,
  ShoppingBag,
  Store,
  DollarSign,
  Check,
  Clock,
  Power,
} from "lucide-react";
import { FaFacebook } from "react-icons/fa";
import { SiMercadopago } from "react-icons/si";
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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { UfCidadeSelect } from "@/components/ui/uf-cidade-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/webmonitoramento/configuracao";

const MODULOS_METADATA = {
  monitoramentoWebSentimento: {
    id: "monitoramentoWebSentimento",
    configKey: "sentimento",
    nome: "Sentimento",
    nomeCompleto: "Monitoramento Web — Sentimento",
    descricao:
      "Cidades de interesse, keywords, top 3 keywords e queries classificadas para análise de sentimento.",
    icon: Smile,
    iconClass: "text-emerald-600 dark:text-emerald-400",
  },
  monitoramentoWebCargas: {
    id: "monitoramentoWebCargas",
    configKey: "cargas",
    nome: "Cargas",
    nomeCompleto: "Monitoramento Web — Cargas",
    descricao:
      "Cidades de interesse, keywords, top 3 keywords e queries classificadas para monitoramento de cargas.",
    icon: Package,
    iconClass: "text-amber-600 dark:text-amber-400",
  },
  monitoramentoWebRedesSociais: {
    id: "monitoramentoWebRedesSociais",
    configKey: "redesSociais",
    nome: "Redes Sociais",
    nomeCompleto: "Monitoramento Web — Redes Sociais",
    descricao:
      "Hashtags, keywords e perfis monitorados em plataformas sociais.",
    icon: Globe,
    iconClass: "text-sky-600 dark:text-sky-400",
  },
  monitoramentoWebMarketplace: {
    id: "monitoramentoWebMarketplace",
    configKey: "marketplace",
    nome: "Marketplaces",
    nomeCompleto: "Monitoramento Web — Marketplaces",
    descricao:
      "Monitoramento de anúncios por produto, cidade e faixa de preço no Facebook Marketplace e OLX.",
    icon: ShoppingBag,
    iconClass: "text-violet-600 dark:text-violet-400",
  },
};

const EMPTY_SENTIMENTO_CARGAS = {
  cidadesInteresse: [],
  keywords: [],
  query: [],
  topKeywords: [],
};

const EMPTY_REDES_SOCIAIS = {
  hashtags: [],
  keywords: [],
  perfis: [],
};

const EMPTY_MARKETPLACE = {
  facebook: [],
  olx: [],
  mercadolivre: [],
};

function getEmptyConfigForKey(configKey) {
  if (configKey === "redesSociais") {
    return { ...EMPTY_REDES_SOCIAIS };
  }
  if (configKey === "marketplace") {
    return { ...EMPTY_MARKETPLACE };
  }
  return { ...EMPTY_SENTIMENTO_CARGAS };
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

function formatExpressionPtBr(expr) {
  if (typeof expr !== "string") return "";
  return expr
    .replace(/\bAND\b/g, "E")
    .replace(/\bOR\b/g, "OU");
}

function countItemsInConfig(configKey, entry) {
  if (!entry || typeof entry !== "object") return 0;
  if (configKey === "redesSociais") {
    return (
      (entry.hashtags?.length || 0) +
      (entry.keywords?.length || 0) +
      (entry.perfis?.length || 0)
    );
  }
  if (configKey === "marketplace") {
    return (
      (entry.facebook?.length || 0) +
      (entry.olx?.length || 0) +
      (entry.mercadolivre?.length || 0)
    );
  }
  return (
    (entry.cidadesInteresse?.length || 0) +
    (entry.keywords?.length || 0) +
    (entry.query?.length || 0)
  );
}

// ============================================================================
// Editor simples de lista (usado em Hashtags, Keywords de Redes Sociais e Perfis)
// ============================================================================
function SimpleTokenCard({
  title,
  subtitle,
  icon: Icon,
  prefix,
  displayPrefix = "",
  placeholder,
  hintText,
  items,
  disabled,
  emptyMessage,
  normalizeInput,
  validateInput,
  onAdd,
  onRemove,
  onSort,
}) {
  const [draft, setDraft] = useState("");
  const [filterText, setFilterText] = useState("");

  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLocaleLowerCase("pt-BR");
    if (!q) return items;
    return items.filter((item) =>
      `${displayPrefix}${item}`.toLocaleLowerCase("pt-BR").includes(q)
    );
  }, [items, filterText, displayPrefix]);

  const handleSubmit = () => {
    const raw = draft.trim();
    if (!raw) return;

    if (validateInput) {
      const errorMsg = validateInput(raw);
      if (errorMsg) {
        toast.warning("Valor inválido", { description: errorMsg });
        return;
      }
    }

    const normalized = normalizeInput ? normalizeInput(raw) : raw;
    if (!normalized) {
      toast.warning("Valor inválido", {
        description: "Informe um termo válido para adicionar.",
      });
      return;
    }

    const ok = onAdd(normalized);
    if (ok) setDraft("");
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
            disabled={disabled || items.length < 2}
            onClick={onSort}
            title="Ordenar de A a Z"
            className="h-7 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
          >
            <ArrowDownAZ className="h-3.5 w-3.5 mr-1" />
            A-Z
          </Button>
        </div>
      </CardHeader>

      <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-zinc-50/60 dark:bg-zinc-900/30 space-y-2.5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            {prefix && (
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400 dark:text-zinc-500">
                {prefix}
              </span>
            )}
            <Input
              value={draft}
              disabled={disabled}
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
            disabled={disabled || !draft.trim()}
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

        {items.length > 5 && (
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Filtrar ${title.toLowerCase()}...`}
              className="h-8 pl-8 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
            />
          </div>
        )}
      </div>

      <CardContent className="p-0 flex-1">
        <div className="max-h-[380px] overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/20">
                <TableHead className="w-12 text-xs">#</TableHead>
                <TableHead className="text-xs">Valor</TableHead>
                <TableHead className="w-16 text-right text-xs">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="h-28 text-center text-xs text-zinc-500 dark:text-zinc-400"
                  >
                    {items.length === 0
                      ? emptyMessage
                      : "Nenhum item corresponde ao filtro."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((item, idx) => (
                  <TableRow
                    key={item}
                    className="border-zinc-100 dark:border-zinc-800/80 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors"
                  >
                    <TableCell className="font-mono text-xs text-zinc-400">
                      {String(idx + 1).padStart(2, "0")}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-zinc-900 dark:text-zinc-100 break-words">
                      {displayPrefix}
                      {item}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={disabled}
                        onClick={() => onRemove(item)}
                        aria-label={`Remover ${displayPrefix}${item}`}
                        className="h-7 w-7 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400"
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

// ============================================================================
// Editor completo para Sentimento e Cargas
// ============================================================================
function SentimentoCargasEditor({ data, disabled, onChange }) {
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

  // Estado local: Cidades de Interesse
  const [ufDraft, setUfDraft] = useState("");
  const [cidadeDraft, setCidadeDraft] = useState("");

  // Estado local: Keywords
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keywordFilter, setKeywordFilter] = useState("");

  // Estado local: Construtor de Query
  const [termDraft, setTermDraft] = useState("");
  const [nextOperator, setNextOperator] = useState("");
  const [queryTokens, setQueryTokens] = useState([]);
  const termInputRef = React.useRef(null);
  const [creatingNewClassif, setCreatingNewClassif] = useState(false);
  const [selectedClassif, setSelectedClassif] = useState("");
  const [newClassifDraft, setNewClassifDraft] = useState("");
  const [queryFilter, setQueryFilter] = useState("");

  const classificacoesExistentes = useMemo(() => {
    const map = new Map();
    for (const q of queries) {
      const c = typeof q?.classificacao === "string" ? q.classificacao.trim() : "";
      if (!c) continue;
      const key = c.toLocaleLowerCase("pt-BR");
      if (!map.has(key)) map.set(key, c);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, "pt-BR", { sensitivity: "base" })
    );
  }, [queries]);

  const classificacaoOptions = useMemo(
    () =>
      classificacoesExistentes.map((c) => ({
        value: c,
        label: c,
      })),
    [classificacoesExistentes]
  );

  const filteredKeywords = useMemo(() => {
    const q = keywordFilter.trim().toLocaleLowerCase("pt-BR");
    if (!q) return keywords;
    return keywords.filter((k) => k.includes(q));
  }, [keywords, keywordFilter]);

  const availableTopKeywordOptions = useMemo(() => {
    const topSet = new Set(topKeywords);
    return keywords
      .filter((k) => !topSet.has(k))
      .map((k) => ({ value: k, label: k }));
  }, [keywords, topKeywords]);

  const filteredQueries = useMemo(() => {
    const q = queryFilter.trim().toLocaleLowerCase("pt-BR");
    if (!q) return queries;
    return queries.filter(
      (item) =>
        item.classificacao.toLocaleLowerCase("pt-BR").includes(q) ||
        item.expressao.toLocaleLowerCase("pt-BR").includes(q) ||
        formatExpressionPtBr(item.expressao).toLocaleLowerCase("pt-BR").includes(q)
    );
  }, [queries, queryFilter]);

  // --- Handlers: Cidades ---
  const handleAddCidade = () => {
    if (!ufDraft || !cidadeDraft) {
      toast.warning("Selecione estado e cidade", {
        description: "Escolha a UF e a cidade antes de adicionar.",
      });
      return;
    }
    const formatted = `${cidadeDraft.trim()} - ${ufDraft.trim().toUpperCase()}`;
    const exists = cidadesInteresse.some(
      (c) => c.toLocaleLowerCase("pt-BR") === formatted.toLocaleLowerCase("pt-BR")
    );
    if (exists) {
      toast.warning("Cidade já adicionada", {
        description: `"${formatted}" já está nas cidades de interesse.`,
      });
      return;
    }
    onChange({
      ...data,
      cidadesInteresse: [...cidadesInteresse, formatted],
    });
    setCidadeDraft("");
  };

  const handleRemoveCidade = (target) => {
    onChange({
      ...data,
      cidadesInteresse: cidadesInteresse.filter((c) => c !== target),
    });
  };

  const handleSortCidades = () => {
    onChange({
      ...data,
      cidadesInteresse: [...cidadesInteresse].sort((a, b) =>
        a.localeCompare(b, "pt-BR", { sensitivity: "base" })
      ),
    });
  };

  // --- Handlers: Keywords & Top Keywords ---
  const handleAddKeyword = () => {
    const raw = keywordDraft.trim();
    if (!raw) return;

    if (/\s/.test(raw)) {
      toast.warning("Apenas uma palavra por vez", {
        description: "Informe uma única keyword sem espaços.",
      });
      return;
    }

    const normalized = raw.toLocaleLowerCase("pt-BR");
    if (keywords.includes(normalized)) {
      toast.warning("Keyword já cadastrada", {
        description: `"${normalized}" já existe na lista de keywords.`,
      });
      return;
    }

    onChange({
      ...data,
      keywords: [...keywords, normalized],
    });
    setKeywordDraft("");
  };

  const handleRemoveKeyword = (target) => {
    onChange({
      ...data,
      keywords: keywords.filter((k) => k !== target),
      topKeywords: topKeywords.filter((k) => k !== target),
    });
  };

  const handleSortKeywords = () => {
    onChange({
      ...data,
      keywords: [...keywords].sort((a, b) =>
        a.localeCompare(b, "pt-BR", { sensitivity: "base" })
      ),
    });
  };

  const handleToggleTopKeyword = (kw) => {
    if (topKeywords.includes(kw)) {
      onChange({
        ...data,
        topKeywords: topKeywords.filter((k) => k !== kw),
      });
      return;
    }

    if (topKeywords.length >= 3) {
      toast.warning("Limite de 3 Top Keywords", {
        description: "Remova uma das 3 selecionadas antes de escolher outra.",
      });
      return;
    }

    onChange({
      ...data,
      topKeywords: [...topKeywords, kw],
    });
  };

  // --- Handlers: Construtor de Query ---
  const handleSelectOperator = (op) => {
    setNextOperator(op);
    setTimeout(() => {
      termInputRef.current?.focus();
    }, 0);
  };

  const handleAddTokenToBuilder = () => {
    const cleaned = termDraft.trim();
    if (!cleaned) return;

    if (queryTokens.length > 0 && !nextOperator) {
      toast.warning("Escolha E ou OU", {
        description:
          "Selecione o conector E ou OU antes de adicionar uma nova palavra.",
      });
      return;
    }

    const op = queryTokens.length === 0 ? null : nextOperator;
    setQueryTokens((prev) => [...prev, { term: cleaned, op }]);
    setTermDraft("");
    setNextOperator("");
  };

  const handleToggleTokenOp = (index) => {
    if (index === 0) return;
    setQueryTokens((prev) =>
      prev.map((tok, i) =>
        i === index ? { ...tok, op: tok.op === "OR" ? "AND" : "OR" } : tok
      )
    );
  };

  const handleRemoveToken = (index) => {
    setQueryTokens((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length > 0 && next[0].op !== null) {
        next[0] = { ...next[0], op: null };
      }
      if (next.length === 0) {
        setNextOperator("");
      }
      return next;
    });
  };

  const previewExpression = useMemo(
    () => buildExpressionString(queryTokens),
    [queryTokens]
  );

  const isNewClassifMode =
    creatingNewClassif || classificacoesExistentes.length === 0;

  const effectiveClassificacao = isNewClassifMode
    ? newClassifDraft.trim()
    : selectedClassif.trim();

  const handleAddBuiltQuery = () => {
    if (queryTokens.length === 0) {
      toast.warning("Adicione ao menos um termo", {
        description: "Monte a expressão da query antes de salvar na lista.",
      });
      return;
    }

    if (!effectiveClassificacao) {
      toast.warning("Classificação obrigatória", {
        description:
          "Selecione uma classificação existente ou cadastre uma nova.",
      });
      return;
    }

    const expressao = buildExpressionString(queryTokens);
    const duplicate = queries.some(
      (q) =>
        q.classificacao.toLocaleLowerCase("pt-BR") ===
          effectiveClassificacao.toLocaleLowerCase("pt-BR") &&
        q.expressao.toLocaleLowerCase("pt-BR") ===
          expressao.toLocaleLowerCase("pt-BR")
    );

    if (duplicate) {
      toast.warning("Query duplicada", {
        description: "Essa combinação de classificação e expressão já existe.",
      });
      return;
    }

    onChange({
      ...data,
      query: [
        ...queries,
        {
          classificacao: effectiveClassificacao,
          expressao,
        },
      ],
    });

    setQueryTokens([]);
    setTermDraft("");
    setNextOperator("");
    setSelectedClassif(effectiveClassificacao);
    setNewClassifDraft("");
    setCreatingNewClassif(false);
    toast.success("Query adicionada", {
      description: `Classificação "${effectiveClassificacao}" pronta para salvar.`,
    });
  };

  const handleRemoveQuery = (idxToRemove) => {
    onChange({
      ...data,
      query: queries.filter((_, idx) => idx !== idxToRemove),
    });
  };

  return (
    <div className="space-y-6">
      {/* Linha 1: Cidades de Interesse + Keywords / Top 3 Keywords */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Cidades de Interesse */}
        <Card className="lg:col-span-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
          <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                  <MapPin className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Cidades de Interesse
                    </CardTitle>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                      {cidadesInteresse.length}
                    </span>
                  </div>
                  <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Selecione o estado e a cidade para incluir no monitoramento.
                  </CardDescription>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled || cidadesInteresse.length < 2}
                onClick={handleSortCidades}
                className="h-7 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
              >
                <ArrowDownAZ className="h-3.5 w-3.5 mr-1" />
                A-Z
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            <div className="space-y-3">
              <UfCidadeSelect
                uf={ufDraft}
                cidade={cidadeDraft}
                onUfChange={setUfDraft}
                onCidadeChange={setCidadeDraft}
                disabled={disabled}
                ufLabel="Estado (UF)"
                cidadeLabel="Cidade"
              />
              <Button
                type="button"
                size="sm"
                disabled={disabled || !ufDraft || !cidadeDraft}
                onClick={handleAddCidade}
                className="w-full h-9 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Adicionar Cidade de Interesse
              </Button>
            </div>

            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
              {cidadesInteresse.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Nenhuma cidade de interesse adicionada.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-[260px] overflow-y-auto pr-1">
                  {cidadesInteresse.map((cidadeItem) => (
                    <span
                      key={cidadeItem}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
                    >
                      <MapPin className="h-3 w-3 text-zinc-400 shrink-0" />
                      <span>{cidadeItem}</span>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleRemoveCidade(cidadeItem)}
                        aria-label={`Remover ${cidadeItem}`}
                        className="ml-0.5 rounded p-0.5 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Keywords + Top 3 Keywords */}
        <Card className="lg:col-span-7 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
          <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                  <Tag className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Keywords & Top 3 Keywords
                    </CardTitle>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                      {keywords.length}
                    </span>
                  </div>
                  <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Adicione uma palavra por vez e destaque até 3 como principais.
                  </CardDescription>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled || keywords.length < 2}
                onClick={handleSortKeywords}
                className="h-7 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
              >
                <ArrowDownAZ className="h-3.5 w-3.5 mr-1" />
                A-Z
              </Button>
            </div>
          </CardHeader>

          {/* Top 3 Keywords */}
          <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-amber-500/[0.04] dark:bg-amber-500/[0.06] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-500 fill-amber-500/20" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Top Keywords
                </span>
              </div>
              <span
                className={cn(
                  "text-[11px] font-medium px-2 py-0.5 rounded-full border",
                  topKeywords.length === 3
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                    : "bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800"
                )}
              >
                {topKeywords.length} / 3 selecionadas
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <div className="sm:col-span-6">
                <SearchableSelect
                  value=""
                  onValueChange={(val) => {
                    if (val) handleToggleTopKeyword(val);
                  }}
                  options={availableTopKeywordOptions}
                  placeholder={
                    keywords.length === 0
                      ? "Cadastre keywords abaixo primeiro..."
                      : topKeywords.length >= 3
                      ? "Limite de 3 atingido"
                      : "Selecionar uma top keyword..."
                  }
                  searchPlaceholder="Buscar entre as keywords..."
                  emptyMessage="Nenhuma keyword disponível."
                  icon={Star}
                  disabled={
                    disabled || keywords.length === 0 || topKeywords.length >= 3
                  }
                  className="h-9 text-xs"
                />
              </div>

              <div className="sm:col-span-6 flex flex-wrap gap-1.5">
                {topKeywords.length === 0 ? (
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Selecione até 3 keywords ou clique na estrela na lista abaixo.
                  </span>
                ) : (
                  topKeywords.map((kw, i) => (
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
                        disabled={disabled}
                        onClick={() => handleToggleTopKeyword(kw)}
                        aria-label={`Remover ${kw} das Top Keywords`}
                        className="rounded-full p-0.5 hover:bg-amber-500/20 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Input de nova keyword */}
          <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-zinc-50/60 dark:bg-zinc-900/30 space-y-2.5">
            <div className="flex gap-2">
              <Input
                value={keywordDraft}
                disabled={disabled}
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
                disabled={disabled || !keywordDraft.trim()}
                onClick={handleAddKeyword}
                className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 shrink-0"
              >
                <Plus className="h-4 w-4 mr-1" />
                Adicionar
              </Button>
            </div>

            {keywords.length > 5 && (
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={keywordFilter}
                  onChange={(e) => setKeywordFilter(e.target.value)}
                  placeholder="Filtrar keywords..."
                  className="h-8 pl-8 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                />
              </div>
            )}
          </div>

          {/* Lista de keywords */}
          <CardContent className="p-0">
            <div className="max-h-[260px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/20">
                    <TableHead className="w-12 text-xs">#</TableHead>
                    <TableHead className="text-xs">Palavra</TableHead>
                    <TableHead className="w-28 text-right text-xs">
                      Ações
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredKeywords.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={3}
                        className="h-24 text-center text-xs text-zinc-500 dark:text-zinc-400"
                      >
                        {keywords.length === 0
                          ? "Nenhuma keyword cadastrada."
                          : "Nenhuma keyword corresponde ao filtro."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredKeywords.map((kw, idx) => {
                      const isTop = topKeywords.includes(kw);
                      return (
                        <TableRow
                          key={kw}
                          className="border-zinc-100 dark:border-zinc-800/80 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors"
                        >
                          <TableCell className="font-mono text-xs text-zinc-400">
                            {String(idx + 1).padStart(2, "0")}
                          </TableCell>
                          <TableCell className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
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
                                disabled={disabled}
                                onClick={() => handleToggleTopKeyword(kw)}
                                title={
                                  isTop
                                    ? "Remover das Top Keywords"
                                    : "Marcar como Top Keyword"
                                }
                                className={cn(
                                  "h-7 w-7",
                                  isTop
                                    ? "text-amber-500 hover:text-amber-600 hover:bg-amber-500/10"
                                    : "text-zinc-400 hover:text-amber-500 hover:bg-amber-500/10"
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
                                disabled={disabled}
                                onClick={() => handleRemoveKeyword(kw)}
                                aria-label={`Remover ${kw}`}
                                className="h-7 w-7 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Linha 2: Construtor e Lista de Queries */}
      <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
        <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                <Search className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Queries de Busca
                  </CardTitle>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                    {queries.length}
                  </span>
                </div>
                <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Monte expressões combinando termos com E ou OU e associe uma classificação.
                </CardDescription>
              </div>
            </div>
          </div>
        </CardHeader>

        {/* Construtor de Query */}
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
                    disabled={disabled}
                    onClick={() => handleSelectOperator("AND")}
                    className={cn(
                      "px-3 h-8 rounded text-xs font-semibold transition-colors cursor-pointer",
                      nextOperator === "AND"
                        ? "bg-emerald-600 text-white"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    )}
                  >
                    E
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSelectOperator("OR")}
                    className={cn(
                      "px-3 h-8 rounded text-xs font-semibold transition-colors cursor-pointer",
                      nextOperator === "OR"
                        ? "bg-sky-600 text-white"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    )}
                  >
                    OU
                  </button>
                </div>
              )}

              <Input
                ref={termInputRef}
                value={termDraft}
                disabled={disabled || (queryTokens.length > 0 && !nextOperator)}
                onChange={(e) => setTermDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddTokenToBuilder();
                  }
                }}
                placeholder={
                  queryTokens.length === 0
                    ? "Digite o primeiro termo ou palavra..."
                    : !nextOperator
                    ? "Escolha E ou OU ao lado para digitar a próxima palavra..."
                    : `Digite a próxima palavra para unir com ${nextOperator === "OR" ? "OU" : "E"}...`
                }
                className="h-9 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 flex-1"
              />

              <Button
                type="button"
                size="sm"
                disabled={
                  disabled ||
                  (queryTokens.length > 0 && !nextOperator) ||
                  !termDraft.trim()
                }
                onClick={handleAddTokenToBuilder}
                className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 shrink-0"
              >
                <Plus className="h-4 w-4 mr-1" />
                Adicionar termo
              </Button>
            </div>

            {/* Visualização da query em montagem */}
            {queryTokens.length > 0 && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Termos da query atual (clique em E/OU para alternar):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setQueryTokens([]);
                      setNextOperator("");
                    }}
                    className="text-[11px] text-zinc-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    Limpar montagem
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {queryTokens.map((tok, idx) => (
                    <React.Fragment key={`${tok.term}-${idx}`}>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleToggleTokenOp(idx)}
                          title="Clique para alternar entre E e OU"
                          className={cn(
                            "px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer",
                            tok.op === "OR"
                              ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          )}
                        >
                          {tok.op === "OR" ? "OU" : "E"}
                        </button>
                      )}
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800">
                        <span>{tok.term}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveToken(idx)}
                          aria-label={`Remover termo ${tok.term}`}
                          className="text-zinc-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    </React.Fragment>
                  ))}
                </div>

                <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 flex-wrap">
                  <span>Prévia:</span>
                  <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 font-medium text-xs break-all">
                    {formatExpressionPtBr(previewExpression)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Passo 2: Classificação + Botão finalizar */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
            <div className="md:col-span-8 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  2. Classificação da query
                </Label>
                {classificacoesExistentes.length > 0 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setCreatingNewClassif((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    {isNewClassifMode ? (
                      <>
                        <ListFilter className="h-3 w-3" />
                        Selecionar existente
                      </>
                    ) : (
                      <>
                        <FolderPlus className="h-3 w-3" />
                        Cadastrar nova classificação
                      </>
                    )}
                  </button>
                )}
              </div>

              {isNewClassifMode ? (
                <Input
                  value={newClassifDraft}
                  disabled={disabled}
                  onChange={(e) => setNewClassifDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && queryTokens.length > 0) {
                      e.preventDefault();
                      handleAddBuiltQuery();
                    }
                  }}
                  placeholder="Digite o nome da nova classificação (ex.: Sinistro, Reclamação, Crise)..."
                  className="h-10 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                />
              ) : (
                <SearchableSelect
                  value={selectedClassif}
                  onValueChange={setSelectedClassif}
                  options={classificacaoOptions}
                  placeholder="Selecione uma classificação..."
                  searchPlaceholder="Buscar classificação..."
                  emptyMessage="Nenhuma classificação encontrada."
                  disabled={disabled}
                  renderFooter={({ close }) => (
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingNewClassif(true);
                        close();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900 cursor-pointer"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      Cadastrar nova classificação...
                    </button>
                  )}
                />
              )}
            </div>

            <div className="md:col-span-4">
              <Button
                type="button"
                disabled={
                  disabled ||
                  queryTokens.length === 0 ||
                  !effectiveClassificacao
                }
                onClick={handleAddBuiltQuery}
                className="w-full h-10 bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Adicionar Query à Lista
              </Button>
            </div>
          </div>
        </div>

        {/* Lista de Queries cadastradas */}
        <CardContent className="p-0">
          {queries.length > 4 && (
            <div className="p-3 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-zinc-900/20">
              <div className="relative max-w-sm">
                <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={queryFilter}
                  onChange={(e) => setQueryFilter(e.target.value)}
                  placeholder="Filtrar por classificação ou expressão..."
                  className="h-8 pl-8 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                />
              </div>
            </div>
          )}

          <div className="max-h-[400px] overflow-y-auto">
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
                {filteredQueries.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-28 text-center text-xs text-zinc-500 dark:text-zinc-400"
                    >
                      {queries.length === 0
                        ? "Nenhuma query cadastrada para este módulo."
                        : "Nenhuma query corresponde ao filtro."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredQueries.map((item, idx) => {
                    const realIndex = queries.indexOf(item);
                    return (
                      <TableRow
                        key={`${item.classificacao}-${item.expressao}-${idx}`}
                        className="border-zinc-100 dark:border-zinc-800/80 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors"
                      >
                        <TableCell className="font-mono text-xs text-zinc-400">
                          {String(idx + 1).padStart(2, "0")}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800">
                            {item.classificacao}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100 break-words">
                            {formatExpressionPtBr(item.expressao)}
                          </p>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={disabled}
                            onClick={() => handleRemoveQuery(realIndex)}
                            aria-label={`Remover query ${item.classificacao}`}
                            className="h-7 w-7 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Editor completo para Redes Sociais
// ============================================================================
function RedesSociaisEditor({ data, disabled, onChange }) {
  const hashtags = Array.isArray(data?.hashtags) ? data.hashtags : [];
  const keywords = Array.isArray(data?.keywords) ? data.keywords : [];
  const perfis = Array.isArray(data?.perfis) ? data.perfis : [];

  const handleAddItem = (field, value, label) => {
    const current = Array.isArray(data?.[field]) ? data[field] : [];
    const exists = current.some(
      (i) => i.toLocaleLowerCase("pt-BR") === value.toLocaleLowerCase("pt-BR")
    );
    if (exists) {
      toast.warning("Item já cadastrado", {
        description: `"${value}" já está em ${label}.`,
      });
      return false;
    }
    onChange({
      ...data,
      [field]: [...current, value],
    });
    return true;
  };

  const handleRemoveItem = (field, value) => {
    const current = Array.isArray(data?.[field]) ? data[field] : [];
    onChange({
      ...data,
      [field]: current.filter((i) => i !== value),
    });
  };

  const handleSortItems = (field) => {
    const current = Array.isArray(data?.[field]) ? data[field] : [];
    onChange({
      ...data,
      [field]: [...current].sort((a, b) =>
        a.localeCompare(b, "pt-BR", { sensitivity: "base" })
      ),
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      <SimpleTokenCard
        title="Hashtags"
        subtitle="Hashtags acompanhadas nas redes sociais."
        icon={Hash}
        prefix="#"
        placeholder="Ex.: seguranca ou #seguranca"
        hintText="Digite uma hashtag por vez (sem espaços)."
        items={hashtags}
        disabled={disabled}
        emptyMessage="Nenhuma hashtag cadastrada."
        validateInput={(raw) => {
          const clean = raw.replace(/^#+/, "");
          if (!clean) return "Digite o texto da hashtag.";
          if (/\s/.test(clean)) return "Hashtags não podem conter espaços.";
          return null;
        }}
        normalizeInput={(raw) => `#${raw.replace(/^#+/, "").trim()}`}
        onAdd={(val) => handleAddItem("hashtags", val, "Hashtags")}
        onRemove={(val) => handleRemoveItem("hashtags", val)}
        onSort={() => handleSortItems("hashtags")}
      />

      <SimpleTokenCard
        title="Keywords"
        subtitle="Palavras-chave monitoradas nas publicações."
        icon={Tag}
        placeholder="Ex.: reclamacao, entrega..."
        hintText="Informe apenas uma palavra por vez (sem espaços)."
        items={keywords}
        disabled={disabled}
        emptyMessage="Nenhuma keyword cadastrada."
        validateInput={(raw) => {
          if (/\s/.test(raw)) return "Informe apenas uma palavra por vez (sem espaços).";
          return null;
        }}
        normalizeInput={(raw) => raw.trim().toLocaleLowerCase("pt-BR")}
        onAdd={(val) => handleAddItem("keywords", val, "Keywords")}
        onRemove={(val) => handleRemoveItem("keywords", val)}
        onSort={() => handleSortItems("keywords")}
      />

      <SimpleTokenCard
        title="Perfis"
        subtitle="Perfis monitorados nas redes sociais."
        icon={AtSign}
        prefix="@"
        displayPrefix="@"
        placeholder="Ex.: perfil_oficial"
        hintText="Digite um perfil por vez (sem espaços)."
        items={perfis}
        disabled={disabled}
        emptyMessage="Nenhum perfil cadastrado."
        validateInput={(raw) => {
          const clean = raw.replace(/^@+/, "");
          if (!clean) return "Digite o nome do perfil.";
          if (/\s/.test(clean)) return "Perfis não podem conter espaços.";
          return null;
        }}
        normalizeInput={(raw) => raw.replace(/^@+/, "").trim()}
        onAdd={(val) => handleAddItem("perfis", val, "Perfis")}
        onRemove={(val) => handleRemoveItem("perfis", val)}
        onSort={() => handleSortItems("perfis")}
      />
    </div>
  );
}

// ============================================================================
// Editor completo para Marketplaces (Facebook Marketplace, OLX e Mercado Livre futuro)
// ============================================================================
const MARKETPLACE_PLATAFORMAS = [
  {
    id: "facebook",
    nome: "Facebook Marketplace",
    nomeCurto: "Facebook",
    icon: FaFacebook,
    descricao: "Busca de anúncios locais por cidade e faixa de preço.",
    disponivel: true,
    idleIconClass: "text-blue-600 dark:text-blue-400",
    activeCardClass:
      "border-blue-500/50 bg-blue-500/10 text-blue-950 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-100 shadow-2xs",
    activeIconClass: "border-blue-500/30 bg-blue-600 text-white",
    activeCheckClass: "border-blue-600 bg-blue-600 text-white",
    activeTabClass: "bg-blue-600 text-white border-blue-600",
    badgeClass:
      "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",
  },
  {
    id: "olx",
    nome: "OLX",
    nomeCurto: "OLX",
    icon: ShoppingBag,
    descricao: "Varredura regional de classificados por UF/cidade e preço.",
    disponivel: true,
    idleIconClass: "text-purple-600 dark:text-purple-400",
    activeCardClass:
      "border-purple-500/50 bg-purple-500/10 text-purple-950 dark:border-purple-500/40 dark:bg-purple-500/15 dark:text-purple-100 shadow-2xs",
    activeIconClass: "border-purple-500/30 bg-purple-600 text-white",
    activeCheckClass: "border-purple-600 bg-purple-600 text-white",
    activeTabClass: "bg-purple-600 text-white border-purple-600",
    badgeClass:
      "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25",
  },
  {
    id: "mercadolivre",
    nome: "Mercado Livre",
    nomeCurto: "Mercado Livre",
    icon: SiMercadopago,
    descricao: "Integração com buscas de anúncios prevista para breve.",
    disponivel: false,
    emBreve: true,
    idleIconClass: "text-amber-600/80 dark:text-amber-400/80",
    badgeClass:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
];

const PLATAFORMAS_DISPONIVEIS_IDS = MARKETPLACE_PLATAFORMAS.filter(
  (p) => p.disponivel
).map((p) => p.id);

const brlCurrencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function slugifyCidadeMarketplace(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 100);
}

function slugifyQueryPart(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function parseOptionalPriceInput(raw) {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  const trimmed = String(raw).trim();
  if (!trimmed) return { valid: true, value: null };
  const parsed = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { valid: false, value: null };
  }
  return { valid: true, value: Math.round(parsed * 100) / 100 };
}

function formatPriceRangeLabel(minPrice, maxPrice) {
  const hasMin = typeof minPrice === "number" && Number.isFinite(minPrice);
  const hasMax = typeof maxPrice === "number" && Number.isFinite(maxPrice);

  if (hasMin && hasMax) {
    return `${brlCurrencyFormatter.format(minPrice)} até ${brlCurrencyFormatter.format(maxPrice)}`;
  }
  if (hasMin) {
    return `A partir de ${brlCurrencyFormatter.format(minPrice)}`;
  }
  if (hasMax) {
    return `Até ${brlCurrencyFormatter.format(maxPrice)}`;
  }
  return null;
}

function MarketplaceEditor({ data, disabled, onChange }) {
  const facebookItems = useMemo(
    () => (Array.isArray(data?.facebook) ? data.facebook : []),
    [data]
  );
  const olxItems = useMemo(
    () => (Array.isArray(data?.olx) ? data.olx : []),
    [data]
  );
  const mercadolivreItems = useMemo(
    () => (Array.isArray(data?.mercadolivre) ? data.mercadolivre : []),
    [data]
  );

  const [selectedPlatforms, setSelectedPlatforms] = useState([]);
  const [queryDraft, setQueryDraft] = useState("");
  const [ufDraft, setUfDraft] = useState("");
  const [cidadeDraft, setCidadeDraft] = useState("");
  const [minPriceDraft, setMinPriceDraft] = useState("");
  const [maxPriceDraft, setMaxPriceDraft] = useState("");

  const [platformTab, setPlatformTab] = useState("todos");
  const [searchFilter, setSearchFilter] = useState("");

  const buildNextData = (overrides = {}) => ({
    facebook: overrides.facebook ?? facebookItems,
    olx: overrides.olx ?? olxItems,
    mercadolivre: overrides.mercadolivre ?? mercadolivreItems,
  });

  const handleTogglePlatform = (platformId) => {
    const meta = MARKETPLACE_PLATAFORMAS.find((p) => p.id === platformId);
    if (!meta || !meta.disponivel) return;

    setSelectedPlatforms((prev) =>
      prev.includes(platformId)
        ? prev.filter((id) => id !== platformId)
        : [...prev, platformId]
    );
  };

  const handleToggleSelectAllAvailable = () => {
    setSelectedPlatforms((prev) =>
      prev.length === PLATAFORMAS_DISPONIVEIS_IDS.length
        ? []
        : [...PLATAFORMAS_DISPONIVEIS_IDS]
    );
  };

  const handleAddSearch = () => {
    if (selectedPlatforms.length === 0) {
      toast.warning("Selecione um monitoramento", {
        description:
          "Marque Facebook Marketplace e/ou OLX antes de cadastrar a busca.",
      });
      return;
    }

    const cleanedQuery = queryDraft.trim().replace(/\s+/g, " ");
    if (!cleanedQuery) {
      toast.warning("Informe o que buscar", {
        description: "Digite o produto ou termo que deve ser monitorado.",
      });
      return;
    }

    if (!ufDraft || !cidadeDraft) {
      toast.warning("Selecione estado e cidade", {
        description: "Escolha a UF e a cidade onde a busca será realizada.",
      });
      return;
    }

    const minParsed = parseOptionalPriceInput(minPriceDraft);
    const maxParsed = parseOptionalPriceInput(maxPriceDraft);

    if (!minParsed.valid || !maxParsed.valid) {
      toast.warning("Valor de preço inválido", {
        description: "Informe apenas valores numéricos maiores ou iguais a zero.",
      });
      return;
    }

    if (
      minParsed.value !== null &&
      maxParsed.value !== null &&
      minParsed.value > maxParsed.value
    ) {
      toast.warning("Faixa de preço inválida", {
        description: "O preço mínimo não pode ser maior que o preço máximo.",
      });
      return;
    }

    const normalizedUf = ufDraft.trim().toUpperCase();
    const normalizedCidade = cidadeDraft.trim();
    const locationSlug = slugifyCidadeMarketplace(normalizedCidade);
    const olxState = normalizedUf.toLowerCase();
    const querySlug = slugifyQueryPart(cleanedQuery) || "busca";
    const stamp = Date.now().toString(36);

    const listsByPlatform = {
      facebook: [...facebookItems],
      olx: [...olxItems],
      mercadolivre: [...mercadolivreItems],
    };

    const addedPlatforms = [];
    const skippedPlatforms = [];

    for (const platformId of selectedPlatforms) {
      const currentList = listsByPlatform[platformId] || [];
      const isDuplicate = currentList.some(
        (item) =>
          item.query.toLocaleLowerCase("pt-BR") ===
            cleanedQuery.toLocaleLowerCase("pt-BR") &&
          item.uf === normalizedUf &&
          item.cidade.toLocaleLowerCase("pt-BR") ===
            normalizedCidade.toLocaleLowerCase("pt-BR") &&
          (item.minPrice ?? null) === minParsed.value &&
          (item.maxPrice ?? null) === maxParsed.value
      );

      const platMeta = MARKETPLACE_PLATAFORMAS.find((p) => p.id === platformId);
      const platLabel = platMeta?.nome || platformId;

      if (isDuplicate) {
        skippedPlatforms.push(platLabel);
        continue;
      }

      currentList.push({
        id: `${platformId}_${querySlug}_${locationSlug || "br"}-${olxState}_${stamp}`,
        query: cleanedQuery,
        cidade: normalizedCidade,
        uf: normalizedUf,
        location: locationSlug,
        olxState,
        minPrice: minParsed.value,
        maxPrice: maxParsed.value,
        enabled: true,
      });

      listsByPlatform[platformId] = currentList;
      addedPlatforms.push(platLabel);
    }

    if (addedPlatforms.length === 0) {
      toast.warning("Busca já cadastrada", {
        description: `Essa busca já está configurada em ${skippedPlatforms.join(" e ")}.`,
      });
      return;
    }

    onChange(buildNextData(listsByPlatform));
    setQueryDraft("");
    setMinPriceDraft("");
    setMaxPriceDraft("");

    toast.success("Monitoramento adicionado", {
      description:
        skippedPlatforms.length > 0
          ? `Adicionado em ${addedPlatforms.join(", ")} (já existia em ${skippedPlatforms.join(", ")}).`
          : `"${cleanedQuery}" em ${normalizedCidade} - ${normalizedUf} incluído em ${addedPlatforms.join(" e ")}.`,
    });
  };

  const handleToggleItemEnabled = (platformId, itemId) => {
    const currentList = Array.isArray(data?.[platformId]) ? data[platformId] : [];
    const updatedList = currentList.map((item) =>
      item.id === itemId ? { ...item, enabled: !item.enabled } : item
    );
    onChange(buildNextData({ [platformId]: updatedList }));
  };

  const handleRemoveItem = (platformId, itemId) => {
    const currentList = Array.isArray(data?.[platformId]) ? data[platformId] : [];
    onChange(
      buildNextData({
        [platformId]: currentList.filter((item) => item.id !== itemId),
      })
    );
  };

  const combinedRows = useMemo(() => {
    const rows = [];
    const sources = [
      { id: "facebook", items: facebookItems },
      { id: "olx", items: olxItems },
      { id: "mercadolivre", items: mercadolivreItems },
    ];

    for (const src of sources) {
      if (platformTab !== "todos" && platformTab !== src.id) continue;
      const meta = MARKETPLACE_PLATAFORMAS.find((p) => p.id === src.id);
      for (const item of src.items) {
        rows.push({
          platformId: src.id,
          platformMeta: meta,
          item,
        });
      }
    }

    const q = searchFilter.trim().toLocaleLowerCase("pt-BR");
    if (!q) return rows;

    return rows.filter(
      ({ platformMeta, item }) =>
        item.query.toLocaleLowerCase("pt-BR").includes(q) ||
        item.cidade.toLocaleLowerCase("pt-BR").includes(q) ||
        item.uf.toLocaleLowerCase("pt-BR").includes(q) ||
        (platformMeta?.nome || "").toLocaleLowerCase("pt-BR").includes(q)
    );
  }, [facebookItems, olxItems, mercadolivreItems, platformTab, searchFilter]);

  const totalConfigurados =
    facebookItems.length + olxItems.length + mercadolivreItems.length;

  const allAvailableSelected =
    selectedPlatforms.length === PLATAFORMAS_DISPONIVEIS_IDS.length;

  return (
    <div className="space-y-6">
      {/* Card 1: Seleção de Plataformas + Formulário de Nova Busca */}
      <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
        <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                <Store className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Novo Monitoramento em Marketplaces
                </CardTitle>
                <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Selecione as plataformas disponíveis e defina o termo de busca, cidade e faixa de preço opcional.
                </CardDescription>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={handleToggleSelectAllAvailable}
              className="h-7 px-2.5 text-xs text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {allAvailableSelected
                ? "Limpar seleção"
                : "Selecionar disponíveis"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4 md:p-5 space-y-5">
          {/* Passo 1: Seleção de Plataformas */}
          <div className="space-y-2.5">
            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              1. Escolha onde monitorar
            </Label>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {MARKETPLACE_PLATAFORMAS.map((plat) => {
                const PlatIcon = plat.icon || Store;
                const isSelected = selectedPlatforms.includes(plat.id);
                const countByPlat = Array.isArray(data?.[plat.id])
                  ? data[plat.id].length
                  : 0;

                if (!plat.disponivel) {
                  return (
                    <div
                      key={plat.id}
                      aria-disabled="true"
                      className="flex items-start gap-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 p-3.5 text-left dark:border-zinc-800 dark:bg-zinc-900/30 opacity-75 select-none"
                    >
                      <div
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900",
                          plat.idleIconClass || "text-zinc-400 dark:text-zinc-500"
                        )}
                      >
                        <PlatIcon className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                            {plat.nome}
                          </p>
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            <Clock className="h-2.5 w-2.5" />
                            Em breve
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-500 mt-1 leading-snug">
                          {plat.descricao}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={plat.id}
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    disabled={disabled}
                    onClick={() => handleTogglePlatform(plat.id)}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400",
                      disabled && "opacity-60 cursor-not-allowed",
                      isSelected
                        ? plat.activeCardClass
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors",
                        isSelected
                          ? plat.activeIconClass
                          : cn(
                              "border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900",
                              plat.idleIconClass ||
                                "text-zinc-500 dark:text-zinc-400"
                            )
                      )}
                    >
                      <PlatIcon className="h-4 w-4" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-xs leading-snug">
                          {plat.nome}
                        </p>
                        {countByPlat > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-900/10 text-zinc-700 dark:bg-zinc-100/15 dark:text-zinc-200">
                            {countByPlat}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] opacity-80 mt-1 leading-snug">
                        {plat.descricao}
                      </p>
                    </div>

                    <div
                      className={cn(
                        "h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors",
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
          </div>

          {/* Passo 2: Campos da Busca (exibidos quando há plataforma selecionada) */}
          <AnimatePresence initial={false} mode="wait">
            {selectedPlatforms.length === 0 ? (
              <motion.div
                key="empty-selection"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
                className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/30 px-4 py-6 text-center"
              >
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Selecione acima ao menos um monitoramento disponível (
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Facebook Marketplace
                  </span>{" "}
                  e/ou{" "}
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    OLX
                  </span>
                  ) para configurar o que buscar, a cidade e a faixa de preço.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="active-form"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/30 p-4 space-y-4"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* O que buscar */}
                  <div className="lg:col-span-5 space-y-2">
                    <Label
                      htmlFor="marketplace-query-input"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      2. O que buscar *
                    </Label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="marketplace-query-input"
                        value={queryDraft}
                        disabled={disabled}
                        onChange={(e) => setQueryDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddSearch();
                          }
                        }}
                        placeholder="Ex.: iPhone 13, cabo de cobre, bateria estacionária..."
                        className="pl-9 h-10 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                      />
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Informe o nome do produto, modelo ou termo exato do anúncio.
                    </p>
                  </div>

                  {/* UF e Cidade */}
                  <div className="lg:col-span-7">
                    <UfCidadeSelect
                      uf={ufDraft}
                      cidade={cidadeDraft}
                      onUfChange={setUfDraft}
                      onCidadeChange={setCidadeDraft}
                      disabled={disabled}
                      required
                      ufLabel="3. Estado (UF)"
                      cidadeLabel="Cidade da busca"
                    />
                  </div>
                </div>

                {/* Faixa de Preço Opcional + Botão Adicionar */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
                  <div className="md:col-span-4 space-y-1.5">
                    <Label
                      htmlFor="marketplace-min-price"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center justify-between"
                    >
                      <span>Preço mínimo (R$)</span>
                      <span className="text-[10px] font-normal text-zinc-400">
                        Opcional
                      </span>
                    </Label>
                    <div className="relative">
                      <DollarSign className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                      <Input
                        id="marketplace-min-price"
                        type="number"
                        min={0}
                        step="0.01"
                        value={minPriceDraft}
                        disabled={disabled}
                        onChange={(e) => setMinPriceDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddSearch();
                          }
                        }}
                        placeholder="Sem mínimo"
                        className="pl-8 h-10 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-4 space-y-1.5">
                    <Label
                      htmlFor="marketplace-max-price"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center justify-between"
                    >
                      <span>Preço máximo (R$)</span>
                      <span className="text-[10px] font-normal text-zinc-400">
                        Opcional
                      </span>
                    </Label>
                    <div className="relative">
                      <DollarSign className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                      <Input
                        id="marketplace-max-price"
                        type="number"
                        min={0}
                        step="0.01"
                        value={maxPriceDraft}
                        disabled={disabled}
                        onChange={(e) => setMaxPriceDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddSearch();
                          }
                        }}
                        placeholder="Sem máximo"
                        className="pl-8 h-10 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-4">
                    <Button
                      type="button"
                      disabled={
                        disabled ||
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
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Card 2: Lista de Buscas Configuradas por Plataforma */}
      <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 shadow-xs">
        <CardHeader className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                <ShoppingBag className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Buscas Configuradas por Plataforma
                  </CardTitle>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                    {totalConfigurados}
                  </span>
                </div>
                <CardDescription className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Salvo em <code className="font-mono text-[11px]">webmonitoramento.config.marketplace</code> separado por plataforma.
                </CardDescription>
              </div>
            </div>

            {/* Abas de filtro por plataforma */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlatformTab("todos")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer",
                  platformTab === "todos"
                    ? "bg-zinc-900 text-zinc-50 border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100"
                    : "bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                )}
              >
                Todos ({totalConfigurados})
              </button>

              {MARKETPLACE_PLATAFORMAS.map((plat) => {
                const TabIcon = plat.icon || Store;
                const count = Array.isArray(data?.[plat.id])
                  ? data[plat.id].length
                  : 0;
                const isTabActive = platformTab === plat.id;

                if (!plat.disponivel) {
                  return (
                    <span
                      key={plat.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-500 select-none"
                    >
                      <TabIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{plat.nome} (Em breve)</span>
                    </span>
                  );
                }

                return (
                  <button
                    key={plat.id}
                    type="button"
                    onClick={() => setPlatformTab(plat.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer",
                      isTabActive
                        ? plat.activeTabClass
                        : "bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    )}
                  >
                    <TabIcon
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        !isTabActive && plat.idleIconClass
                      )}
                    />
                    <span>
                      {plat.nome} ({count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {totalConfigurados > 4 && (
            <div className="relative max-w-sm">
              <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filtrar por produto, cidade, UF ou plataforma..."
                className="h-8 pl-8 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              />
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          <div className="max-h-[440px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/20">
                  <TableHead className="w-12 text-xs">#</TableHead>
                  <TableHead className="w-48 text-xs">Plataforma</TableHead>
                  <TableHead className="text-xs">O que buscar</TableHead>
                  <TableHead className="w-52 text-xs">Cidade / UF</TableHead>
                  <TableHead className="w-52 text-xs">Faixa de Preço</TableHead>
                  <TableHead className="w-28 text-center text-xs">
                    Status
                  </TableHead>
                  <TableHead className="w-16 text-right text-xs">
                    Ação
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {combinedRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-28 text-center text-xs text-zinc-500 dark:text-zinc-400"
                    >
                      {totalConfigurados === 0
                        ? "Nenhuma busca de marketplace cadastrada ainda."
                        : "Nenhum monitoramento corresponde ao filtro selecionado."}
                    </TableCell>
                  </TableRow>
                ) : (
                  combinedRows.map(({ platformId, platformMeta, item }, idx) => {
                    const RowPlatformIcon = platformMeta?.icon || Store;
                    const priceLabel = formatPriceRangeLabel(
                      item.minPrice,
                      item.maxPrice
                    );
                    const isEnabled = item.enabled !== false;

                    return (
                      <TableRow
                        key={`${platformId}-${item.id}`}
                        className={cn(
                          "border-zinc-100 dark:border-zinc-800/80 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors",
                          !isEnabled && "opacity-60"
                        )}
                      >
                        <TableCell className="font-mono text-xs text-zinc-400">
                          {String(idx + 1).padStart(2, "0")}
                        </TableCell>

                        <TableCell className="text-xs">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border",
                              platformMeta?.badgeClass ||
                                "bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800"
                            )}
                          >
                            <RowPlatformIcon className="h-3 w-3 shrink-0" />
                            <span>{platformMeta?.nome || platformId}</span>
                          </span>
                        </TableCell>

                        <TableCell className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 break-words">
                          {item.query}
                        </TableCell>

                        <TableCell className="text-xs text-zinc-700 dark:text-zinc-300">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            <span>
                              {item.cidade} - {item.uf}
                            </span>
                          </span>
                        </TableCell>

                        <TableCell className="text-xs">
                          {priceLabel ? (
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">
                              {priceLabel}
                            </span>
                          ) : (
                            <span className="italic text-zinc-400 dark:text-zinc-500">
                              Qualquer valor
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              handleToggleItemEnabled(platformId, item.id)
                            }
                            title={
                              isEnabled
                                ? "Clique para pausar esta busca"
                                : "Clique para reativar esta busca"
                            }
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer",
                              isEnabled
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/20"
                                : "bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-800"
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
                            disabled={disabled}
                            onClick={() =>
                              handleRemoveItem(platformId, item.id)
                            }
                            aria-label={`Remover busca ${item.query}`}
                            className="h-7 w-7 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Página Principal
// ============================================================================
export default function WebmonitoramentoConfiguracaoPage() {
  const { apiFetch } = useApiAuth();

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingClienteConfig, setLoadingClienteConfig] = useState(false);
  const [saving, setSaving] = useState(false);

  const [accessDeniedMessage, setAccessDeniedMessage] = useState("");
  const [usuario, setUsuario] = useState(null);
  const [clientesDisponiveis, setClientesDisponiveis] = useState([]);
  const [selectedClienteId, setSelectedClienteId] = useState("");
  const [clienteAtual, setClienteAtual] = useState(null);
  const [selectedModulo, setSelectedModulo] = useState("");

  const [config, setConfig] = useState({});
  const [savedSnapshot, setSavedSnapshot] = useState("{}");
  const [updatedAt, setUpdatedAt] = useState(null);

  const applyClienteConfig = useCallback((data) => {
    const cli = data?.cliente || null;
    const modulosAtivos = Array.isArray(cli?.modulosAtivos)
      ? cli.modulosAtivos
      : [];
    const loadedConfig =
      data?.config && typeof data.config === "object" ? data.config : {};

    setClienteAtual(cli);
    setConfig(loadedConfig);
    setSavedSnapshot(JSON.stringify(loadedConfig));
    setUpdatedAt(data?.updatedAt || null);
    setSelectedModulo((prev) =>
      prev && modulosAtivos.includes(prev) ? prev : modulosAtivos[0] || ""
    );
  }, []);

  const loadInitialContext = useCallback(async () => {
    setLoadingInitial(true);
    setAccessDeniedMessage("");
    try {
      const response = await apiFetch(API_ENDPOINT, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 403) {
        setAccessDeniedMessage(
          data?.error ||
            "Você não tem permissão para acessar a configuração de webmonitoramento."
        );
        return;
      }

      if (!response.ok) {
        toast.error("Erro ao carregar configurações", {
          description:
            data?.error ||
            "Não foi possível carregar os dados do webmonitoramento.",
        });
        return;
      }

      setUsuario(data?.usuario || null);
      if (Array.isArray(data?.clientesDisponiveis)) {
        setClientesDisponiveis(data.clientesDisponiveis);
      }

      if (data?.cliente) {
        setSelectedClienteId(data.cliente.id);
        applyClienteConfig(data);
      } else {
        setClienteAtual(null);
        setConfig({});
        setSavedSnapshot("{}");
        setUpdatedAt(null);
        setSelectedModulo("");
      }
    } catch {
      toast.error("Falha de conexão", {
        description:
          "Não foi possível comunicar com o servidor para carregar o webmonitoramento.",
      });
    } finally {
      setLoadingInitial(false);
    }
  }, [apiFetch, applyClienteConfig]);

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!isMounted) return;

        if (response.status === 403) {
          setAccessDeniedMessage(
            data?.error ||
              "Você não tem permissão para acessar a configuração de webmonitoramento."
          );
          return;
        }

        if (!response.ok) {
          toast.error("Erro ao carregar configurações", {
            description:
              data?.error ||
              "Não foi possível carregar os dados do webmonitoramento.",
          });
          return;
        }

        setUsuario(data?.usuario || null);
        if (Array.isArray(data?.clientesDisponiveis)) {
          setClientesDisponiveis(data.clientesDisponiveis);
        }

        if (data?.cliente) {
          setSelectedClienteId(data.cliente.id);
          applyClienteConfig(data);
        } else {
          setClienteAtual(null);
          setConfig({});
          setSavedSnapshot("{}");
          setUpdatedAt(null);
          setSelectedModulo("");
        }
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description:
              "Não foi possível comunicar com o servidor para carregar o webmonitoramento.",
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
  }, [apiFetch, applyClienteConfig]);

  const fetchClienteConfig = useCallback(
    async (clienteId, { onlyConfig = true } = {}) => {
      if (!clienteId) {
        setClienteAtual(null);
        setConfig({});
        setSavedSnapshot("{}");
        setUpdatedAt(null);
        setSelectedModulo("");
        return;
      }

      setLoadingClienteConfig(true);
      try {
        const params = new URLSearchParams({ clienteId });
        if (onlyConfig) params.set("onlyConfig", "1");

        const response = await apiFetch(`${API_ENDPOINT}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao carregar cliente", {
            description:
              data?.error ||
              "Não foi possível buscar a configuração deste cliente.",
          });
          return;
        }

        if (Array.isArray(data?.clientesDisponiveis)) {
          setClientesDisponiveis(data.clientesDisponiveis);
        }
        applyClienteConfig(data);
      } catch {
        toast.error("Falha de conexão", {
          description: "Erro ao consultar as configurações do cliente.",
        });
      } finally {
        setLoadingClienteConfig(false);
      }
    },
    [apiFetch, applyClienteConfig]
  );

  const hasChanges = useMemo(
    () => JSON.stringify(config) !== savedSnapshot,
    [config, savedSnapshot]
  );

  const handleSelectCliente = (nextClienteId) => {
    if (nextClienteId === selectedClienteId) return;
    if (hasChanges) {
      const confirmed = window.confirm(
        "Existem alterações não salvas para o cliente atual. Deseja descartá-las e trocar de cliente?"
      );
      if (!confirmed) return;
    }
    setSelectedClienteId(nextClienteId);
    fetchClienteConfig(nextClienteId, { onlyConfig: true });
  };

  const handleReload = () => {
    if (usuario?.isInterno) {
      if (selectedClienteId) {
        fetchClienteConfig(selectedClienteId, { onlyConfig: false });
      } else {
        loadInitialContext();
      }
    } else {
      loadInitialContext();
    }
  };

  const modulosAtivos = useMemo(
    () =>
      Array.isArray(clienteAtual?.modulosAtivos)
        ? clienteAtual.modulosAtivos
        : [],
    [clienteAtual]
  );

  const activeModuloId = useMemo(() => {
    if (selectedModulo && modulosAtivos.includes(selectedModulo)) {
      return selectedModulo;
    }
    return modulosAtivos[0] || "";
  }, [selectedModulo, modulosAtivos]);

  const activeModuloMeta = activeModuloId
    ? MODULOS_METADATA[activeModuloId] || null
    : null;

  const activeConfigKey = activeModuloMeta?.configKey || "";

  const activeModuloData = useMemo(() => {
    if (!activeConfigKey) return {};
    return {
      ...getEmptyConfigForKey(activeConfigKey),
      ...(config?.[activeConfigKey] || {}),
    };
  }, [config, activeConfigKey]);

  const totalGeralItens = useMemo(() => {
    return modulosAtivos.reduce((acc, modId) => {
      const meta = MODULOS_METADATA[modId];
      if (!meta) return acc;
      return acc + countItemsInConfig(meta.configKey, config?.[meta.configKey]);
    }, 0);
  }, [config, modulosAtivos]);

  const clienteOptions = useMemo(() => {
    return clientesDisponiveis.map((cli) => {
      const nomesModulos = (cli.modulosAtivos || [])
        .map((m) => MODULOS_METADATA[m]?.nome || m)
        .join(", ");
      return {
        value: cli.id,
        label: cli.nome,
        color: cli.corSistema || "#3b82f6",
        description: `${cli.modulosAtivos.length} módulo(s): ${nomesModulos}`,
      };
    });
  }, [clientesDisponiveis]);

  const moduloOptions = useMemo(() => {
    return modulosAtivos.map((modId) => {
      const meta = MODULOS_METADATA[modId];
      const count = meta
        ? countItemsInConfig(meta.configKey, config?.[meta.configKey])
        : 0;
      return {
        value: modId,
        label: meta?.nomeCompleto || modId,
        description: `${count} ${count === 1 ? "item configurado" : "itens configurados"}`,
        icon: meta?.icon,
      };
    });
  }, [modulosAtivos, config]);

  const handleUpdateActiveModulo = (nextData) => {
    if (!activeConfigKey) return;
    setConfig((prev) => ({
      ...prev,
      [activeConfigKey]: nextData,
    }));
  };

  const handleSave = async () => {
    if (!clienteAtual?.id) return;
    setSaving(true);
    try {
      const response = await apiFetch(API_ENDPOINT, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clienteId: clienteAtual.id,
          config,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Erro ao salvar configurações", {
          description:
            data?.error ||
            "Não foi possível atualizar as configurações do webmonitoramento.",
        });
        return;
      }

      const savedConfig = data?.config || config;
      setConfig(savedConfig);
      setSavedSnapshot(JSON.stringify(savedConfig));
      setUpdatedAt(data?.updatedAt || new Date().toISOString());

      toast.success("Configurações salvas", {
        description: `Parâmetros de webmonitoramento de ${clienteAtual.nome} salvos com sucesso.`,
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Erro ao enviar as configurações para o servidor.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loadingInitial) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-zinc-500 dark:text-zinc-400">
        <Loader2 className="h-7 w-7 animate-spin text-zinc-700 dark:text-zinc-300" />
        <p className="text-sm">Carregando configurações do webmonitoramento...</p>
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
            <code className="text-xs px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 font-mono">
              Permissão necessária: configurar_webmonitoramento
            </code>
          </CardContent>
        </Card>
      </div>
    );
  }

  const ActiveModuloIcon = activeModuloMeta?.icon || Radar;

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1440px] mx-auto">
      {/* Cabeçalho */}
      <motion.div
        data-tour="webmon-config-header"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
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
              Configure os parâmetros de scraping por módulo contratado
              {updatedAt
                ? ` • Atualizado em ${new Date(updatedAt).toLocaleString(
                    "pt-BR",
                    {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )}`
                : ""}
              .
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {clienteAtual && modulosAtivos.length > 0 && (
            <>
              {hasChanges ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 font-medium">
                  Alterações não salvas
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Sincronizado ({totalGeralItens})
                </span>
              )}
            </>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={handleReload}
            disabled={loadingInitial || loadingClienteConfig || saving}
            className="border-zinc-200 dark:border-zinc-800"
          >
            <RefreshCw
              className={cn(
                "h-4 w-4 mr-2",
                loadingClienteConfig && "animate-spin"
              )}
            />
            Recarregar
          </Button>

          <Button
            type="button"
            data-tour="webmon-config-salvar"
            onClick={handleSave}
            disabled={
              loadingInitial ||
              loadingClienteConfig ||
              saving ||
              !clienteAtual ||
              modulosAtivos.length === 0 ||
              !hasChanges
            }
            className="bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 shadow-sm disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Salvar Alterações
              </>
            )}
          </Button>
        </div>
      </motion.div>

      {/* Barra de Seleção: Cliente (apenas interno com permissão) + Módulo */}
      <Card
        data-tour="webmon-config-selecao"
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
                  htmlFor="select-cliente-webmon"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
                >
                  <Building2 className="h-3.5 w-3.5 text-zinc-500" />
                  Cliente
                </Label>
                <SearchableSelect
                  id="select-cliente-webmon"
                  value={selectedClienteId}
                  onValueChange={handleSelectCliente}
                  options={clienteOptions}
                  placeholder="Selecione um cliente para configurar..."
                  searchPlaceholder="Buscar cliente pelo nome..."
                  emptyMessage="Nenhum cliente com webmonitoramento contratado."
                  icon={Building2}
                  disabled={saving}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label
                htmlFor="select-modulo-webmon"
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
              >
                <Layers className="h-3.5 w-3.5 text-zinc-500" />
                Módulo contratado
              </Label>
              <SearchableSelect
                id="select-modulo-webmon"
                value={activeModuloId}
                onValueChange={setSelectedModulo}
                options={moduloOptions}
                placeholder={
                  !clienteAtual
                    ? "Selecione um cliente primeiro..."
                    : modulosAtivos.length === 0
                    ? "Nenhum módulo contratado"
                    : "Selecione o módulo..."
                }
                searchPlaceholder="Buscar módulo..."
                emptyMessage="Nenhum módulo disponível."
                icon={Layers}
                disabled={
                  !clienteAtual ||
                  loadingClienteConfig ||
                  modulosAtivos.length === 0
                }
              />
            </div>
          </div>

          {/* Acesso rápido aos módulos contratados */}
          {clienteAtual && modulosAtivos.length > 0 && !loadingClienteConfig && (
            <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap gap-2">
              {modulosAtivos.map((modId) => {
                const meta = MODULOS_METADATA[modId];
                if (!meta) return null;
                const Icon = meta.icon;
                const isActive = modId === activeModuloId;
                const entry = config?.[meta.configKey] || {};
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
                    onClick={() => setSelectedModulo(modId)}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer",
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
                    <div className="text-xs">
                      <p className="font-semibold leading-tight">{meta.nome}</p>
                      <p
                        className={cn(
                          "text-[11px] leading-tight mt-0.5",
                          isActive
                            ? "text-zinc-300 dark:text-zinc-600"
                            : "text-zinc-500 dark:text-zinc-400"
                        )}
                      >
                        {resumo}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Área Principal */}
      <AnimatePresence mode="wait">
        {loadingClienteConfig ? (
          <motion.div
            key="loading-cliente"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-500 dark:text-zinc-400"
          >
            <Loader2 className="h-6 w-6 animate-spin" />
            <p className="text-sm">Carregando módulos e configurações do cliente...</p>
          </motion.div>
        ) : !clienteAtual ? (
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
                    Selecione um cliente para começar
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Escolha um cliente acima para visualizar os módulos de
                    webmonitoramento contratados e configurar os parâmetros do
                    scraping.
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
                    Nenhum módulo de webmonitoramento contratado
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    O cliente{" "}
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">
                      {clienteAtual.nome}
                    </span>{" "}
                    não possui nenhum dos módulos de webmonitoramento (Cargas,
                    Sentimento, Redes Sociais ou Marketplaces) contratado no
                    momento.
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            key={`${clienteAtual.id}-${activeModuloId}`}
            data-tour="webmon-config-editor"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {/* Cabeçalho do módulo selecionado */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                  <ActiveModuloIcon
                    className={cn(
                      "h-4 w-4",
                      activeModuloMeta?.iconClass || "text-zinc-500"
                    )}
                  />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {activeModuloMeta?.nomeCompleto || activeModuloId}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {activeModuloMeta?.descricao}
                  </p>
                </div>
              </div>
            </div>

            {activeConfigKey === "redesSociais" ? (
              <RedesSociaisEditor
                data={activeModuloData}
                disabled={saving}
                onChange={handleUpdateActiveModulo}
              />
            ) : activeConfigKey === "marketplace" ? (
              <MarketplaceEditor
                data={activeModuloData}
                disabled={saving}
                onChange={handleUpdateActiveModulo}
              />
            ) : (
              <SentimentoCargasEditor
                data={activeModuloData}
                disabled={saving}
                onChange={handleUpdateActiveModulo}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
