"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  Flame,
  GripVertical,
  History,
  LayoutGrid,
  Loader2,
  MapPin,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Siren,
  SquareKanban,
  Table as TableIcon,
  User,
  UserPlus,
  X,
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
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip } from "@/components/ui/tooltip";
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import {
  APOIO_STATUS_LIST,
  APOIO_STATUS_MAP,
  APOIO_SUBSTATUS_BY_STATUS,
  APOIO_SUBSTATUS_MAP,
  CATEGORIAS_RECRUTAMENTO,
  CATEGORIAS_RECRUTAMENTO_MAP,
  CRITICIDADES_MAP,
  CRITICIDADES_RECRUTAMENTO,
  TODOS_APOIO_SUBSTATUS,
} from "@/constants/recrutamento";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const APOIO_ENDPOINT = "/api/recrutamento/recrutamento-agentes/apoio";
const APOIO_TABLE_PAGE_SIZE = 20;

function formatDataHora(isoString) {
  if (!isoString) return "—";
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("pt-BR", {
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

function getGoogleMapsUrl(loc) {
  if (
    !loc ||
    typeof loc.latitude !== "number" ||
    typeof loc.longitude !== "number"
  ) {
    return null;
  }
  return `https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`;
}

function ApoioDetailSheetBody({
  solicitacao,
  initialTargetStatus,
  podeEditar,
  podeCadastrarPreCadastro,
  onClose,
  onSaveStatus,
  onAddTratativa,
  onCopyText,
  onCriarPreCadastro,
}) {
  const startStatus = initialTargetStatus || solicitacao.status || "solicitado";
  const allowedSubs = APOIO_SUBSTATUS_BY_STATUS[startStatus] || [];
  const startSubstatus = allowedSubs.some(
    (s) => s.id === solicitacao.substatus
  )
    ? solicitacao.substatus
    : "";

  const [draftStatus, setDraftStatus] = useState(startStatus);
  const [draftSubstatus, setDraftSubstatus] = useState(startSubstatus);
  const [statusObs, setStatusObs] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);

  const [tratativaTexto, setTratativaTexto] = useState("");
  const [addingTratativa, setAddingTratativa] = useState(false);

  const substatusOptions = APOIO_SUBSTATUS_BY_STATUS[draftStatus] || [];
  const requiresSubstatus = substatusOptions.length > 0;
  const statusMeta = APOIO_STATUS_MAP[solicitacao.status];
  const subMeta = solicitacao.substatus
    ? APOIO_SUBSTATUS_MAP[solicitacao.substatus]
    : null;
  const critMeta = CRITICIDADES_MAP[solicitacao.criticidade];
  const mapsUrl = getGoogleMapsUrl(solicitacao.localizacao);

  const handleSelectDraftStatus = (nextStatus) => {
    setDraftStatus(nextStatus);
    const nextSubs = APOIO_SUBSTATUS_BY_STATUS[nextStatus] || [];
    if (!nextSubs.some((s) => s.id === draftSubstatus)) {
      setDraftSubstatus("");
    }
  };

  const handleSubmitStatus = async (e) => {
    e.preventDefault();
    if (!podeEditar) return;

    if (requiresSubstatus && !draftSubstatus) {
      toast.warning("Selecione o substatus", {
        description: `Para o status "${APOIO_STATUS_MAP[draftStatus]?.label}", informe o substatus correspondente.`,
      });
      return;
    }

    setSavingStatus(true);
    try {
      const ok = await onSaveStatus(solicitacao.id, {
        status: draftStatus,
        substatus: requiresSubstatus ? draftSubstatus : null,
        observacaoTratativa: statusObs.trim(),
      });
      if (ok) {
        setStatusObs("");
      }
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSubmitTratativa = async (e) => {
    e.preventDefault();
    if (!podeEditar) return;

    const texto = tratativaTexto.trim();
    if (!texto) {
      toast.warning("Informe a tratativa antes de registrar.");
      return;
    }

    setAddingTratativa(true);
    try {
      const ok = await onAddTratativa(solicitacao.id, texto);
      if (ok) {
        setTratativaTexto("");
      }
    } finally {
      setAddingTratativa(false);
    }
  };

  return (
    <>
      <div className="space-y-6">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
              <Siren className="h-3.5 w-3.5" />
              {solicitacao.protocolo || solicitacao.id}
            </span>

            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                statusMeta?.badgeClass
              )}
            >
              {statusMeta?.label || solicitacao.status}
            </span>

            {subMeta && (
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  subMeta.badgeClass
                )}
              >
                {subMeta.label}
              </span>
            )}

            {critMeta && (
              <span
                className={cn(
                  "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                  critMeta.badgeClass
                )}
              >
                {critMeta.label}
              </span>
            )}
          </div>

          <SheetTitle>
            {[solicitacao.cidade, solicitacao.uf].filter(Boolean).join(" / ") ||
              "Localidade por Coordenadas"}
          </SheetTitle>

          <SheetDescription>
            Solicitado por {solicitacao.solicitadoPorNome} em{" "}
            {formatDataHora(solicitacao.criadoEm)}
          </SheetDescription>
        </SheetHeader>

        {/* Controle de Status e Substatus pelo Analista */}
        <form
          onSubmit={handleSubmitStatus}
          className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              Controle de Status da Solicitação
            </Label>
            {!podeEditar && (
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Somente leitura
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {APOIO_STATUS_LIST.map((st) => {
              const active = draftStatus === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={!podeEditar || savingStatus}
                  onClick={() => handleSelectDraftStatus(st.id)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
                    active
                      ? st.badgeClass
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                  )}
                >
                  <span
                    className={cn("h-2 w-2 rounded-full shrink-0", st.dotClass)}
                  />
                  {st.label}
                </button>
              );
            })}
          </div>

          {requiresSubstatus && (
            <div className="space-y-2 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
              <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Substatus obrigatório ({APOIO_STATUS_MAP[draftStatus]?.label}) *
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {substatusOptions.map((sub) => {
                  const selected = draftSubstatus === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      disabled={!podeEditar || savingStatus}
                      onClick={() => setDraftSubstatus(sub.id)}
                      className={cn(
                        "flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
                        selected
                          ? sub.badgeClass
                          : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300"
                      )}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        {selected && <Check className="h-3.5 w-3.5" />}
                        <span>{sub.label}</span>
                      </div>
                      <span className="mt-0.5 text-[10px] opacity-80">
                        {sub.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {podeEditar && (
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                type="text"
                value={statusObs}
                onChange={(e) => setStatusObs(e.target.value)}
                placeholder="Observação opcional da mudança de status..."
                className="h-9 text-xs bg-white dark:bg-zinc-950 flex-1"
              />
              <Button
                type="submit"
                size="sm"
                disabled={savingStatus || (requiresSubstatus && !draftSubstatus)}
                className="h-9 text-xs shrink-0"
              >
                {savingStatus ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Atualizar Status
                  </>
                )}
              </Button>
            </div>
          )}
        </form>

        {/* Atalho para abrir Pré-Cadastro quando recrutado */}
        {solicitacao.status === "recrutado" && podeCadastrarPreCadastro && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                Agente recrutado para esta solicitação
              </p>
              <p className="text-[11px] text-emerald-700/85 dark:text-emerald-400/85">
                Deseja iniciar o pré-cadastro do agente já com localidade e
                categorias preenchidas?
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => onCriarPreCadastro?.(solicitacao)}
              className="shrink-0 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Criar Pré-Cadastro
            </Button>
          </div>
        )}

        {/* Dados da Localidade e Contexto */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <MapPin className="h-3.5 w-3.5" />
                Localidade e Coordenadas
              </span>
              {mapsUrl && (
                <div className="flex items-center gap-1.5">
                  <Tooltip content="Copiar coordenadas" className="inline-flex">
                    <button
                      type="button"
                      onClick={() =>
                        onCopyText(
                          "Coordenadas",
                          `${solicitacao.localizacao.latitude}, ${solicitacao.localizacao.longitude}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      Copiar
                    </button>
                  </Tooltip>
                  <Tooltip
                    content="Abrir local no Google Maps"
                    className="inline-flex"
                  >
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Mapa
                    </a>
                  </Tooltip>
                </div>
              )}
            </div>

            {solicitacao.enderecoReferencia && (
              <p className="text-zinc-800 dark:text-zinc-200">
                {solicitacao.enderecoReferencia}
              </p>
            )}

            {solicitacao.referenciaItem && (
              <p className="text-[11px] text-blue-600 dark:text-blue-400">
                Referência SGR: {solicitacao.referenciaItem}
              </p>
            )}

            {solicitacao.localizacao && (
              <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {solicitacao.localizacao.latitude.toFixed(6)},{" "}
                {solicitacao.localizacao.longitude.toFixed(6)}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
              Categorias
            </span>
            <div className="flex flex-wrap gap-1">
              {(solicitacao.categorias || []).map((catId) => (
                <span
                  key={catId}
                  className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium dark:border-zinc-700 dark:bg-zinc-950"
                >
                  {CATEGORIAS_RECRUTAMENTO_MAP[catId]?.label || catId}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
              Prazo Desejado
            </span>
            <p className="font-medium text-zinc-900 dark:text-zinc-100">
              {solicitacao.prazoDesejado || "Não especificado"}
            </p>
          </div>

          {solicitacao.observacoes && (
            <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Observações da Solicitação
              </span>
              <p className="text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                {solicitacao.observacoes}
              </p>
            </div>
          )}
        </div>

        {/* Histórico e Tratativas */}
        <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <History className="h-3.5 w-3.5" />
            Histórico e Tratativas ({solicitacao.historico?.length || 0})
          </div>

          {podeEditar && (
            <form onSubmit={handleSubmitTratativa} className="flex gap-2">
              <Input
                type="text"
                value={tratativaTexto}
                onChange={(e) => setTratativaTexto(e.target.value)}
                placeholder="Registrar tratativa ou avanço das buscas..."
                className="h-9 text-xs flex-1"
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={addingTratativa}
                className="h-9 text-xs shrink-0"
              >
                {addingTratativa ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                )}
                Registrar
              </Button>
            </form>
          )}

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {(solicitacao.historico || []).map((h) => (
              <div
                key={h.id}
                className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/40"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {h.autorNome}
                  </span>
                  <span>{formatDataHora(h.criadoEm)}</span>
                </div>
                <p className="mt-1 text-zinc-700 dark:text-zinc-300">
                  {h.descricao}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <SheetFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </SheetFooter>
    </>
  );
}

export function SolicitacoesApoioTab({
  podeEditar,
  podeCadastrarPreCadastro,
  onCriarPreCadastroFromApoio,
}) {
  const { apiFetch } = useApiAuth();

  const [solicitacoes, setSolicitacoes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState("kanban"); // "kanban" | "tabela"
  const [tablePage, setTablePage] = useState(1);
  const [queryLimit, setQueryLimit] = useState(40);

  // Filtros de consulta (enviados como query para o backend)
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [substatusFilter, setSubstatusFilter] = useState("");
  const [ufFilter, setUfFilter] = useState("");
  const [criticidadeFilter, setCriticidadeFilter] = useState("");
  const [categoriaFilter, setCategoriaFilter] = useState("");

  // Drag & Drop no Kanban
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  // Sheet de detalhes / escolha de substatus
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedSolicitacao, setSelectedSolicitacao] = useState(null);
  const [targetStatusOnOpen, setTargetStatusOnOpen] = useState(null);

  const reqIdRef = useRef(0);

  const runServerQuery = useCallback(
    async (filtersOverride = null, { isRefresh = false } = {}) => {
      const f = filtersOverride || {
        q: searchInput,
        status: statusFilter,
        substatus: substatusFilter,
        uf: ufFilter,
        criticidade: criticidadeFilter,
        categoria: categoriaFilter,
      };

      const reqId = ++reqIdRef.current;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams();
        if (f.q?.trim()) params.set("q", f.q.trim());
        if (f.status) params.set("status", f.status);
        if (f.substatus) params.set("substatus", f.substatus);
        if (f.uf) params.set("uf", f.uf);
        if (f.criticidade) params.set("criticidade", f.criticidade);
        if (f.categoria) params.set("categoria", f.categoria);

        const qs = params.toString();
        const response = await apiFetch(
          qs ? `${APOIO_ENDPOINT}?${qs}` : APOIO_ENDPOINT,
          { method: "GET", cache: "no-store" }
        );
        const data = await response.json().catch(() => ({}));

        if (reqId !== reqIdRef.current) return;

        if (!response.ok) {
          toast.error("Erro ao consultar solicitações", {
            description:
              data?.error || "Não foi possível carregar as solicitações.",
          });
          return;
        }

        setSolicitacoes(
          Array.isArray(data.solicitacoes) ? data.solicitacoes : []
        );
        setTablePage(1);
        if (typeof data.limite === "number") {
          setQueryLimit(data.limite);
        }
      } catch {
        if (reqId === reqIdRef.current) {
          toast.error("Falha de comunicação ao consultar solicitações.");
        }
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      apiFetch,
      searchInput,
      statusFilter,
      substatusFilter,
      ufFilter,
      criticidadeFilter,
      categoriaFilter,
    ]
  );

  // Carregamento inicial ao abrir a aba
  useEffect(() => {
    let cancelado = false;

    apiFetch(APOIO_ENDPOINT, { method: "GET", cache: "no-store" })
      .then((res) =>
        res.json().catch(() => ({})).then((data) => ({ ok: res.ok, data }))
      )
      .then(({ ok, data }) => {
        if (cancelado) return;
        if (!ok) {
          toast.error("Erro ao carregar solicitações de apoio", {
            description: data?.error || "Falha ao consultar o servidor.",
          });
          return;
        }
        setSolicitacoes(
          Array.isArray(data.solicitacoes) ? data.solicitacoes : []
        );
        setTablePage(1);
        if (typeof data.limite === "number") {
          setQueryLimit(data.limite);
        }
      })
      .catch(() => {
        if (!cancelado) {
          toast.error("Erro ao carregar solicitações de apoio.");
        }
      })
      .finally(() => {
        if (!cancelado) setLoading(false);
      });

    return () => {
      cancelado = true;
    };
  }, [apiFetch]);

  const syncSolicitacao = useCallback((updated) => {
    if (!updated) return;
    setSolicitacoes((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setSelectedSolicitacao((prev) =>
      prev?.id === updated.id ? updated : prev
    );
  }, []);

  const handleSaveStatus = useCallback(
    async (id, { status, substatus, observacaoTratativa = "" }) => {
      try {
        const response = await apiFetch(APOIO_ENDPOINT, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            action: "alterar_status",
            status,
            substatus,
            observacaoTratativa,
          }),
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao atualizar status", {
            description: data?.error || "Não foi possível salvar a alteração.",
          });
          return false;
        }

        syncSolicitacao(data.solicitacao);
        const stLabel = APOIO_STATUS_MAP[status]?.label || status;
        const subLabel = substatus ? APOIO_SUBSTATUS_MAP[substatus]?.label : "";
        toast.success("Status atualizado", {
          description: subLabel ? `${stLabel} • ${subLabel}` : stLabel,
        });
        return true;
      } catch {
        toast.error("Erro de comunicação ao atualizar status.");
        return false;
      }
    },
    [apiFetch, syncSolicitacao]
  );

  const handleAddTratativa = useCallback(
    async (id, descricao) => {
      try {
        const response = await apiFetch(APOIO_ENDPOINT, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            action: "adicionar_tratativa",
            descricao,
          }),
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao registrar tratativa", {
            description: data?.error || "Tente novamente.",
          });
          return false;
        }

        syncSolicitacao(data.solicitacao);
        toast.success("Tratativa registrada.");
        return true;
      } catch {
        toast.error("Erro de comunicação.");
        return false;
      }
    },
    [apiFetch, syncSolicitacao]
  );

  const handleCopyText = useCallback(async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} copiado`, { description: String(value) });
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }, []);

  const handleOpenDetail = (item, presetStatus = null) => {
    setSelectedSolicitacao(item);
    setTargetStatusOnOpen(presetStatus);
    setSheetOpen(true);
  };

  const handleDropOnColumn = async (targetStatus) => {
    const id = draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    if (!id || !podeEditar) return;

    const item = solicitacoes.find((s) => s.id === id);
    if (!item || item.status === targetStatus) return;

    // Se o destino exige substatus ('recrutado' ou 'insucesso'), abre a ficha para o analista escolher
    if (APOIO_STATUS_MAP[targetStatus]?.requiresSubstatus) {
      handleOpenDetail(item, targetStatus);
      toast.info("Selecione o substatus", {
        description: `Escolha o substatus obrigatório para concluir como "${APOIO_STATUS_MAP[targetStatus]?.label}".`,
      });
      return;
    }

    await handleSaveStatus(item.id, {
      status: targetStatus,
      substatus: null,
    });
  };

  const handleApplyFilterChange = (patch) => {
    const next = {
      q: searchInput,
      status: statusFilter,
      substatus: substatusFilter,
      uf: ufFilter,
      criticidade: criticidadeFilter,
      categoria: categoriaFilter,
      ...patch,
    };

    if (patch.status !== undefined) setStatusFilter(patch.status);
    if (patch.substatus !== undefined) setSubstatusFilter(patch.substatus);
    if (patch.uf !== undefined) setUfFilter(patch.uf);
    if (patch.criticidade !== undefined) setCriticidadeFilter(patch.criticidade);
    if (patch.categoria !== undefined) setCategoriaFilter(patch.categoria);

    runServerQuery(next);
  };

  const handleClearFilters = () => {
    setSearchInput("");
    setStatusFilter("");
    setSubstatusFilter("");
    setUfFilter("");
    setCriticidadeFilter("");
    setCategoriaFilter("");
    runServerQuery({
      q: "",
      status: "",
      substatus: "",
      uf: "",
      criticidade: "",
      categoria: "",
    });
  };

  const hasActiveFilters = Boolean(
    searchInput ||
      statusFilter ||
      substatusFilter ||
      ufFilter ||
      criticidadeFilter ||
      categoriaFilter
  );

  const ufOptions = useMemo(
    () => BRASIL_UFS.map((u) => ({ value: u.value, label: u.label })),
    []
  );

  const statusOptions = useMemo(
    () => APOIO_STATUS_LIST.map((s) => ({ value: s.id, label: s.label })),
    []
  );

  const substatusFilterOptions = useMemo(() => {
    const list =
      statusFilter && APOIO_SUBSTATUS_BY_STATUS[statusFilter]
        ? APOIO_SUBSTATUS_BY_STATUS[statusFilter]
        : TODOS_APOIO_SUBSTATUS;
    return list.map((s) => ({ value: s.id, label: s.label }));
  }, [statusFilter]);

  const criticidadeOptions = useMemo(
    () =>
      CRITICIDADES_RECRUTAMENTO.map((c) => ({ value: c.id, label: c.label })),
    []
  );

  const categoriaOptions = useMemo(
    () =>
      CATEGORIAS_RECRUTAMENTO.map((c) => ({ value: c.id, label: c.label })),
    []
  );

  const groupedByStatus = useMemo(() => {
    const groups = {
      solicitado: [],
      em_buscas: [],
      recrutado: [],
      insucesso: [],
    };
    for (const item of solicitacoes) {
      if (groups[item.status]) {
        groups[item.status].push(item);
      } else {
        groups.solicitado.push(item);
      }
    }
    return groups;
  }, [solicitacoes]);

  const totalTablePages = Math.max(
    1,
    Math.ceil(solicitacoes.length / APOIO_TABLE_PAGE_SIZE)
  );
  const currentTablePage = Math.min(tablePage, totalTablePages);
  const paginatedSolicitacoes = useMemo(() => {
    const start = (currentTablePage - 1) * APOIO_TABLE_PAGE_SIZE;
    return solicitacoes.slice(start, start + APOIO_TABLE_PAGE_SIZE);
  }, [solicitacoes, currentTablePage]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-4"
    >
      {/* Card de Filtros (Queries com limite de 40 documentos) */}
      <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
        <CardHeader className="pb-4 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runServerQuery();
              }}
              className="flex items-center gap-2 w-full lg:max-w-md"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Buscar protocolo, cidade, endereço ou solicitante..."
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Button type="submit" size="sm" variant="outline" className="h-9 text-xs">
                <Filter className="h-3.5 w-3.5" />
                Consultar
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2 justify-between lg:justify-end">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                <span>
                  Retornados:{" "}
                  <strong className="text-zinc-950 dark:text-zinc-50">
                    {solicitacoes.length}
                  </strong>
                </span>
                <span className="text-zinc-400">•</span>
                <span>Limite máx.: {queryLimit}</span>
              </span>

              {/* Alternador Kanban / Tabela */}
              <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                <Tooltip content="Visualização em quadro Kanban" className="inline-flex">
                  <button
                    type="button"
                    onClick={() => setViewMode("kanban")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      viewMode === "kanban"
                        ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                    )}
                  >
                    <SquareKanban className="h-3.5 w-3.5" />
                    Kanban
                  </button>
                </Tooltip>

                <Tooltip content="Visualização em tabela" className="inline-flex">
                  <button
                    type="button"
                    onClick={() => setViewMode("tabela")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      viewMode === "tabela"
                        ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                    )}
                  >
                    <TableIcon className="h-3.5 w-3.5" />
                    Tabela
                  </button>
                </Tooltip>
              </div>

              <Tooltip content="Recarregar consulta (máx. 40)" className="inline-flex">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loading || refreshing}
                  onClick={() => runServerQuery(null, { isRefresh: true })}
                  className="h-9 text-xs"
                >
                  <RefreshCw
                    className={cn(
                      "h-3.5 w-3.5",
                      (loading || refreshing) && "animate-spin"
                    )}
                  />
                  Atualizar
                </Button>
              </Tooltip>
            </div>
          </div>

          {/* Queries de filtro */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 border-t border-zinc-200/70 pt-3 dark:border-zinc-800/70">
            <div className="space-y-1">
              <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                Status
              </Label>
              <SearchableSelect
                value={statusFilter}
                onValueChange={(val) => {
                  const nextSub =
                    val &&
                    APOIO_SUBSTATUS_BY_STATUS[val] &&
                    !APOIO_SUBSTATUS_BY_STATUS[val].some(
                      (s) => s.id === substatusFilter
                    )
                      ? ""
                      : substatusFilter;
                  handleApplyFilterChange({
                    status: val || "",
                    substatus: val === "solicitado" || val === "em_buscas" ? "" : nextSub,
                  });
                }}
                options={statusOptions}
                placeholder="Todos os status"
                searchPlaceholder="Filtrar status..."
                allowClear
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                Substatus
              </Label>
              <SearchableSelect
                value={substatusFilter}
                onValueChange={(val) =>
                  handleApplyFilterChange({ substatus: val || "" })
                }
                options={substatusFilterOptions}
                placeholder="Todos os substatus"
                searchPlaceholder="Filtrar substatus..."
                allowClear
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                UF
              </Label>
              <SearchableSelect
                value={ufFilter}
                onValueChange={(val) =>
                  handleApplyFilterChange({ uf: val || "" })
                }
                options={ufOptions}
                placeholder="Todas as UFs"
                searchPlaceholder="Buscar UF..."
                allowClear
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                Criticidade
              </Label>
              <SearchableSelect
                value={criticidadeFilter}
                onValueChange={(val) =>
                  handleApplyFilterChange({ criticidade: val || "" })
                }
                options={criticidadeOptions}
                placeholder="Todas"
                searchPlaceholder="Filtrar criticidade..."
                allowClear
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Categoria
                </Label>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    Limpar
                  </button>
                )}
              </div>
              <SearchableSelect
                value={categoriaFilter}
                onValueChange={(val) =>
                  handleApplyFilterChange({ categoria: val || "" })
                }
                options={categoriaOptions}
                placeholder="Todas"
                searchPlaceholder="Filtrar categoria..."
                allowClear
                className="h-9 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span className="text-xs">
                Consultando solicitações de apoio...
              </span>
            </div>
          ) : solicitacoes.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
              <Siren className="h-8 w-8 text-zinc-400 mb-2" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Nenhuma solicitação de apoio encontrada
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {hasActiveFilters
                  ? "Ajuste os filtros da consulta para visualizar outros registros."
                  : "As solicitações enviadas com botão direito no mapa do SGR aparecerão aqui."}
              </p>
            </div>
          ) : viewMode === "kanban" ? (
            /* MODO KANBAN */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {APOIO_STATUS_LIST.map((col) => {
                const colItems = groupedByStatus[col.id] || [];
                const isDropTarget = dragOverCol === col.id;

                return (
                  <div
                    key={col.id}
                    onDragOver={(e) => {
                      if (!podeEditar || !draggingId) return;
                      e.preventDefault();
                      if (dragOverCol !== col.id) setDragOverCol(col.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverCol === col.id) setDragOverCol(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnColumn(col.id);
                    }}
                    className={cn(
                      "flex flex-col rounded-xl border border-zinc-200/80 border-t-4 bg-zinc-50/70 p-3 dark:border-zinc-800/80 dark:bg-zinc-900/40 min-h-[360px] transition-colors",
                      col.headerBorderClass,
                      isDropTarget && col.dropHighlightClass
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200/70 dark:border-zinc-800/70">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "h-2.5 w-2.5 rounded-full shrink-0",
                              col.dotClass
                            )}
                          />
                          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100 truncate">
                            {col.label}
                          </h3>
                        </div>
                        <Tooltip
                          content={col.subtitulo}
                          onlyWhenTruncated
                          hideFromScreenReader
                          className="min-w-0"
                        >
                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {col.subtitulo}
                          </p>
                        </Tooltip>
                      </div>
                      <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 shrink-0">
                        {colItems.length}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2.5 flex-1">
                      {colItems.length === 0 ? (
                        <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-zinc-200/80 text-[11px] text-zinc-400 dark:border-zinc-800">
                          Sem solicitações
                        </div>
                      ) : (
                        colItems.map((item) => {
                          const critMeta = CRITICIDADES_MAP[item.criticidade];
                          const subMeta = item.substatus
                            ? APOIO_SUBSTATUS_MAP[item.substatus]
                            : null;
                          const mapsUrl = getGoogleMapsUrl(item.localizacao);
                          const localTitle =
                            [item.cidade, item.uf]
                              .filter(Boolean)
                              .join(" / ") || "Localidade por coordenadas";

                          return (
                            <div
                              key={item.id}
                              draggable={podeEditar}
                              onDragStart={() => setDraggingId(item.id)}
                              onDragEnd={() => {
                                setDraggingId(null);
                                setDragOverCol(null);
                              }}
                              onClick={() => handleOpenDetail(item)}
                              className={cn(
                                "group rounded-xl border border-zinc-200 bg-white p-3 shadow-2xs transition-all hover:border-zinc-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700 cursor-pointer space-y-2",
                                draggingId === item.id && "opacity-50"
                              )}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {podeEditar && (
                                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-300 dark:text-zinc-700" />
                                  )}
                                  <span className="font-mono text-[11px] font-bold text-zinc-700 dark:text-zinc-300 truncate">
                                    {item.protocolo || item.id.slice(0, 8)}
                                  </span>
                                </div>
                                {critMeta && (
                                  <span
                                    className={cn(
                                      "shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
                                      critMeta.badgeClass
                                    )}
                                  >
                                    {critMeta.label}
                                  </span>
                                )}
                              </div>

                              <div>
                                <Tooltip
                                  content={localTitle}
                                  onlyWhenTruncated
                                  hideFromScreenReader
                                  className="min-w-0"
                                >
                                  <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                                    {localTitle}
                                  </p>
                                </Tooltip>

                                {(item.enderecoReferencia ||
                                  item.referenciaItem) && (
                                  <Tooltip
                                    content={
                                      item.enderecoReferencia ||
                                      item.referenciaItem
                                    }
                                    onlyWhenTruncated
                                    hideFromScreenReader
                                    className="min-w-0"
                                  >
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                      {item.enderecoReferencia ||
                                        item.referenciaItem}
                                    </p>
                                  </Tooltip>
                                )}
                              </div>

                              {subMeta && (
                                <div>
                                  <span
                                    className={cn(
                                      "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                                      subMeta.badgeClass
                                    )}
                                  >
                                    {subMeta.label}
                                  </span>
                                </div>
                              )}

                              <div className="flex flex-wrap gap-1">
                                {(item.categorias || []).map((catId) => (
                                  <span
                                    key={catId}
                                    className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                                  >
                                    {CATEGORIAS_RECRUTAMENTO_MAP[catId]?.label ||
                                      catId}
                                  </span>
                                ))}
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2 text-[10px] text-zinc-500 dark:border-zinc-900 dark:text-zinc-400">
                                <Tooltip
                                  content={`${item.solicitadoPorNome} • ${formatDataHora(
                                    item.criadoEm
                                  )}`}
                                  onlyWhenTruncated
                                  hideFromScreenReader
                                  className="min-w-0 flex-1"
                                >
                                  <span className="flex items-center gap-1 truncate">
                                    <User className="h-3 w-3 shrink-0" />
                                    <span className="truncate">
                                      {item.solicitadoPorNome}
                                    </span>
                                  </span>
                                </Tooltip>

                                {mapsUrl && (
                                  <Tooltip
                                    content="Abrir localização no Google Maps"
                                    className="inline-flex shrink-0"
                                  >
                                    <a
                                      href={mapsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-medium text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
                                    >
                                      <MapPin className="h-3 w-3" />
                                      Mapa
                                    </a>
                                  </Tooltip>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* MODO TABELA (paginada com 20 itens por página) */
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Protocolo</TableHead>
                      <TableHead>Localidade</TableHead>
                      <TableHead>Referência / Observações</TableHead>
                      <TableHead>Categorias</TableHead>
                      <TableHead>Criticidade</TableHead>
                      <TableHead>Status / Substatus</TableHead>
                      <TableHead>Solicitante / Data</TableHead>
                      <TableHead className="w-10 text-right" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedSolicitacoes.map((item) => {
                      const statusMeta = APOIO_STATUS_MAP[item.status];
                      const subMeta = item.substatus
                        ? APOIO_SUBSTATUS_MAP[item.substatus]
                        : null;
                      const critMeta = CRITICIDADES_MAP[item.criticidade];
                      const mapsUrl = getGoogleMapsUrl(item.localizacao);

                      return (
                        <TableRow
                          key={item.id}
                          onClick={() => handleOpenDetail(item)}
                          tabIndex={0}
                          role="button"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleOpenDetail(item);
                            }
                          }}
                          className="group cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-100 dark:focus-visible:bg-zinc-900/70"
                        >
                          <TableCell className="font-mono text-xs font-bold whitespace-nowrap">
                            {item.protocolo || item.id.slice(0, 8)}
                          </TableCell>

                          <TableCell className="text-xs">
                            <div className="space-y-0.5">
                              <p className="font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                {[item.cidade, item.uf]
                                  .filter(Boolean)
                                  .join(" / ") || "Sem cidade/UF"}
                              </p>
                              {item.localizacao && (
                                <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-500">
                                  <span>
                                    {item.localizacao.latitude.toFixed(4)},{" "}
                                    {item.localizacao.longitude.toFixed(4)}
                                  </span>
                                  {mapsUrl && (
                                    <Tooltip
                                      content="Abrir no Google Maps"
                                      className="inline-flex"
                                    >
                                      <a
                                        href={mapsUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="text-blue-600 hover:underline dark:text-blue-400"
                                      >
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    </Tooltip>
                                  )}
                                </div>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="max-w-xs text-xs">
                            <Tooltip
                              content={
                                item.enderecoReferencia ||
                                item.observacoes ||
                                item.referenciaItem ||
                                "—"
                              }
                              onlyWhenTruncated
                              hideFromScreenReader
                              className="min-w-0"
                            >
                              <p className="truncate text-zinc-700 dark:text-zinc-300">
                                {item.enderecoReferencia ||
                                  item.observacoes ||
                                  item.referenciaItem ||
                                  "—"}
                              </p>
                            </Tooltip>
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-wrap gap-1 max-w-44">
                              {(item.categorias || []).map((catId) => (
                                <span
                                  key={catId}
                                  className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                                >
                                  {CATEGORIAS_RECRUTAMENTO_MAP[catId]?.label ||
                                    catId}
                                </span>
                              ))}
                            </div>
                          </TableCell>

                          <TableCell>
                            {critMeta && (
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                                  critMeta.badgeClass
                                )}
                              >
                                {critMeta.label}
                              </span>
                            )}
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                                  statusMeta?.badgeClass
                                )}
                              >
                                {statusMeta?.label || item.status}
                              </span>
                              {subMeta && (
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap",
                                    subMeta.badgeClass
                                  )}
                                >
                                  {subMeta.label}
                                </span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="text-xs whitespace-nowrap">
                            <div className="space-y-0.5">
                              <p className="font-medium text-zinc-800 dark:text-zinc-200">
                                {item.solicitadoPorNome}
                              </p>
                              <p className="text-[10px] text-zinc-500">
                                {formatDataHora(item.criadoEm)}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell className="text-right">
                            <ChevronRight className="ml-auto h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-700 dark:group-hover:text-zinc-200" />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-zinc-200/70 pt-3 dark:border-zinc-800/70 text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  Mostrando{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {(currentTablePage - 1) * APOIO_TABLE_PAGE_SIZE + 1}
                  </strong>
                  –
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {Math.min(
                      currentTablePage * APOIO_TABLE_PAGE_SIZE,
                      solicitacoes.length
                    )}
                  </strong>{" "}
                  de{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {solicitacoes.length}
                  </strong>{" "}
                  solicitação(ões) (20 por página)
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentTablePage <= 1}
                    onClick={() =>
                      setTablePage((prev) => Math.max(1, prev - 1))
                    }
                    className="h-8 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                  </Button>

                  <span className="px-2 font-medium text-zinc-700 dark:text-zinc-300">
                    Página <strong>{currentTablePage}</strong> de{" "}
                    <strong>{totalTablePages}</strong>
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentTablePage >= totalTablePages}
                    onClick={() =>
                      setTablePage((prev) =>
                        Math.min(totalTablePages, prev + 1)
                      )
                    }
                    className="h-8 text-xs"
                  >
                    Próxima
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sheet de Detalhes e Controle de Status */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          {selectedSolicitacao && (
            <ApoioDetailSheetBody
              key={`${selectedSolicitacao.id}-${
                targetStatusOnOpen || selectedSolicitacao.status
              }-${selectedSolicitacao.atualizadoEm || ""}`}
              solicitacao={selectedSolicitacao}
              initialTargetStatus={targetStatusOnOpen}
              podeEditar={podeEditar}
              podeCadastrarPreCadastro={podeCadastrarPreCadastro}
              onClose={() => setSheetOpen(false)}
              onSaveStatus={handleSaveStatus}
              onAddTratativa={handleAddTratativa}
              onCopyText={handleCopyText}
              onCriarPreCadastro={(sol) => {
                setSheetOpen(false);
                onCriarPreCadastroFromApoio?.(sol);
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </motion.div>
  );
}
