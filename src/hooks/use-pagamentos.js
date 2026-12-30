"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  NF_MAX_SIZE_BYTES,
  createInitialPagamentoDraft,
  validatePagamentoDraft,
} from "@/lib/pagamentos";

// Cache compartilhado em memória para a lista de apoios (agentes_campo)
let apoiosCache = null;
let apoiosCacheAt = 0;
const APOIOS_CACHE_TTL_MS = 2 * 60 * 1000;

function getDraftStorageKey(origem, referenciaId) {
  if (!origem || !referenciaId) return "";
  return `aesir:pagamento-draft:${origem}:${referenciaId}`;
}

function readStoredDraft(storageKey) {
  if (!storageKey || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredDraft(storageKey, draft) {
  if (!storageKey || typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // Ignora falhas de quota ou modo privado
  }
}

function removeStoredDraft(storageKey) {
  if (!storageKey || typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Ignora falhas de storage
  }
}

/**
 * Hook reutilizável de pagamentos para Sindicâncias, Tickets e Relatórios de Manutenção.
 *
 * Responsabilidades:
 * - Carregar pagamentos existentes, regras de controle/liberação e contexto da origem
 * - Carregar lista de apoios ativos (agentes_campo) sob demanda com cache
 * - Gerenciar rascunho de pagamento, validação, upload de Nota Fiscal e envio do payload
 * - Controlar liberação/revogação excepcional (1 uso) por gestores com 'pode_liberar_pagamentos'
 */
export function usePagamentos({
  origem,
  referenciaId,
  enabled = true,
  statusKey = "",
  defaultApoioId = "",
  autoLoadApoios = false,
  onCreated,
  onLiberacaoChanged,
} = {}) {
  const { apiFetch } = useApiAuth();

  const [pagamentos, setPagamentos] = useState([]);
  const [controle, setControle] = useState(null);
  const [contexto, setContexto] = useState(null);
  const [ratingConfig, setRatingConfig] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [apoios, setApoios] = useState(() =>
    Array.isArray(apoiosCache) ? apoiosCache : []
  );
  const [loadingApoios, setLoadingApoios] = useState(false);
  const [apoiosError, setApoiosError] = useState("");

  const draftStorageKey = getDraftStorageKey(origem, referenciaId);

  const [draft, setDraft] = useState(() => {
    const stored = readStoredDraft(draftStorageKey);
    return createInitialPagamentoDraft({
      apoioId: defaultApoioId || "",
      ...(stored || {}),
    });
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [uploadingNf, setUploadingNf] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [updatingLiberacao, setUpdatingLiberacao] = useState(false);
  const [reloadCounter, setReloadCounter] = useState(0);

  const onCreatedRef = useRef(onCreated);
  const onLiberacaoChangedRef = useRef(onLiberacaoChanged);
  const prevStorageKeyRef = useRef(draftStorageKey);
  const skipNextWriteRef = useRef(false);
  useEffect(() => {
    onCreatedRef.current = onCreated;
    onLiberacaoChangedRef.current = onLiberacaoChanged;
  }, [onCreated, onLiberacaoChanged]);

  // Recarrega rascunho salvo caso a referência (origem/id) mude sem desmontar o hook
  useEffect(() => {
    if (prevStorageKeyRef.current === draftStorageKey) return;
    prevStorageKeyRef.current = draftStorageKey;
    skipNextWriteRef.current = true;
    const stored = readStoredDraft(draftStorageKey);
    setDraft(
      createInitialPagamentoDraft({
        apoioId: defaultApoioId || "",
        ...(stored || {}),
      })
    );
    setFieldErrors({});
  }, [draftStorageKey, defaultApoioId]);

  // Persiste o rascunho em sessionStorage para não perder dados ao fechar/clicar fora do modal
  useEffect(() => {
    if (!draftStorageKey) return;
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    writeStoredDraft(draftStorageKey, draft);
  }, [draftStorageKey, draft]);

  const loadApoios = useCallback(
    async ({ force = false } = {}) => {
      if (!force && Array.isArray(apoiosCache)) {
        const isFresh = Date.now() - apoiosCacheAt < APOIOS_CACHE_TTL_MS;
        if (isFresh) {
          setApoios(apoiosCache);
          return apoiosCache;
        }
      }

      setLoadingApoios(true);
      setApoiosError("");
      try {
        const qs = new URLSearchParams({ scope: "apoios" });
        if (origem) qs.set("origem", origem);

        const res = await apiFetch(`/api/pagamentos?${qs.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = data?.error || "Não foi possível carregar os apoios.";
          setApoiosError(msg);
          return [];
        }

        const list = Array.isArray(data?.apoios) ? data.apoios : [];
        apoiosCache = list;
        apoiosCacheAt = Date.now();
        setApoios(list);
        return list;
      } catch {
        setApoiosError("Falha de conexão ao carregar a lista de apoios.");
        return [];
      } finally {
        setLoadingApoios(false);
      }
    },
    [apiFetch, origem]
  );

  // Carrega pagamentos + controle + contexto quando origem/referenciaId/statusKey mudarem
  useEffect(() => {
    if (!enabled || !origem || !referenciaId) {
      return;
    }

    let cancelled = false;

    async function fetchPagamentos() {
      setLoading(true);
      setError("");
      try {
        const qs = new URLSearchParams({
          origem,
          referenciaId,
        });
        const res = await apiFetch(`/api/pagamentos?${qs.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok) {
          setError(data?.error || "Não foi possível carregar os pagamentos.");
          return;
        }

        setPagamentos(Array.isArray(data?.pagamentos) ? data.pagamentos : []);
        setControle(data?.controle || null);
        setContexto(data?.contexto || null);
        setRatingConfig(data?.ratingConfig || null);

        // Pré-preenche apoio padrão (ex.: agente vinculado à sindicância) se o campo estiver vazio
        const suggestedApoioId =
          defaultApoioId || data?.contexto?.defaultApoioId || "";
        if (suggestedApoioId) {
          setDraft((prev) =>
            prev.apoioId ? prev : { ...prev, apoioId: suggestedApoioId }
          );
        }
      } catch {
        if (!cancelled) {
          setError("Falha de conexão ao consultar pagamentos.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchPagamentos();

    return () => {
      cancelled = true;
    };
  }, [apiFetch, enabled, origem, referenciaId, statusKey, defaultApoioId, reloadCounter]);

  // Carregamento automático dos apoios quando solicitado (ex.: formulário embutido na finalização)
  useEffect(() => {
    if (!enabled || !autoLoadApoios) return;
    if (
      Array.isArray(apoiosCache) &&
      Date.now() - apoiosCacheAt < APOIOS_CACHE_TTL_MS
    ) {
      return;
    }

    let cancelled = false;

    async function fetchInitialApoios() {
      setLoadingApoios(true);
      setApoiosError("");
      try {
        const qs = new URLSearchParams({ scope: "apoios" });
        if (origem) qs.set("origem", origem);

        const res = await apiFetch(`/api/pagamentos?${qs.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok) {
          setApoiosError(data?.error || "Não foi possível carregar os apoios.");
          return;
        }

        const list = Array.isArray(data?.apoios) ? data.apoios : [];
        apoiosCache = list;
        apoiosCacheAt = Date.now();
        setApoios(list);
      } catch {
        if (!cancelled) {
          setApoiosError("Falha de conexão ao carregar a lista de apoios.");
        }
      } finally {
        if (!cancelled) {
          setLoadingApoios(false);
        }
      }
    }

    fetchInitialApoios();

    return () => {
      cancelled = true;
    };
  }, [apiFetch, enabled, autoLoadApoios, origem]);

  const reload = useCallback(() => {
    setReloadCounter((prev) => prev + 1);
  }, []);

  const selectedApoio = useMemo(() => {
    if (!draft.apoioId) return null;
    return apoios.find((a) => a.id === draft.apoioId) || null;
  }, [apoios, draft.apoioId]);

  const setField = useCallback((field, value) => {
    setDraft((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "horaAdicional" && !value) {
        next.horaAdicionalQtd = "";
      }
      if (field === "kmAdicional" && !value) {
        next.kmAdicionalQtd = "";
      }
      if (field === "valorExtra" && !value) {
        next.valorExtraQtd = "";
      }
      return next;
    });
    setFieldErrors((prev) => {
      const errorKey =
        field === "inicioData" || field === "inicioHora"
          ? "inicio"
          : field === "fimData" || field === "fimHora"
          ? "fim"
          : field;
      if (!prev[errorKey] && !prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      delete copy[errorKey];
      return copy;
    });
  }, []);

  const setAvaliacaoNota = useCallback((slotId, nota) => {
    setDraft((prev) => ({
      ...prev,
      avaliacao: {
        ...(prev.avaliacao || {}),
        [slotId]: nota,
      },
    }));
    setFieldErrors((prev) => {
      if (!prev.avaliacao) return prev;
      const copy = { ...prev };
      delete copy.avaliacao;
      return copy;
    });
  }, []);

  const resetDraft = useCallback(
    (overrides = {}) => {
      skipNextWriteRef.current = true;
      removeStoredDraft(draftStorageKey);
      const fallbackApoio =
        defaultApoioId || contexto?.defaultApoioId || "";
      setDraft(
        createInitialPagamentoDraft({
          apoioId: fallbackApoio,
          ...overrides,
        })
      );
      setFieldErrors({});
    },
    [draftStorageKey, defaultApoioId, contexto]
  );

  const uploadNotaFiscal = useCallback(
    async (file) => {
      if (!file) return { ok: false, error: "Nenhum arquivo selecionado." };
      if (!origem || !referenciaId) {
        const msg = "Contexto de referência inválido para upload da Nota Fiscal.";
        toast.error(msg);
        return { ok: false, error: msg };
      }

      if (file.size > NF_MAX_SIZE_BYTES) {
        const msg = "A Nota Fiscal excede o limite máximo de 15 MB.";
        setFieldErrors((prev) => ({ ...prev, notaFiscalUrl: msg }));
        toast.error("Arquivo muito grande", { description: msg });
        return { ok: false, error: msg };
      }

      setUploadingNf(true);
      setFieldErrors((prev) => {
        if (!prev.notaFiscalUrl) return prev;
        const copy = { ...prev };
        delete copy.notaFiscalUrl;
        return copy;
      });

      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("origem", origem);
        formData.append("referenciaId", referenciaId);

        const res = await apiFetch("/api/pagamentos/upload-nf", {
          method: "POST",
          body: formData,
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          const msg =
            data?.error || "Não foi possível enviar a Nota Fiscal.";
          setFieldErrors((prev) => ({ ...prev, notaFiscalUrl: msg }));
          toast.error("Falha no upload da NF", { description: msg });
          return { ok: false, error: msg };
        }

        const nf = data?.notaFiscal || {};
        setDraft((prev) => ({
          ...prev,
          notaFiscalUrl: nf.url || "",
          notaFiscalNome: nf.nome || file.name || "Nota Fiscal",
        }));
        toast.success("Nota Fiscal enviada com sucesso!");
        return { ok: true, notaFiscal: nf };
      } catch {
        const msg = "Falha de conexão ao enviar a Nota Fiscal.";
        setFieldErrors((prev) => ({ ...prev, notaFiscalUrl: msg }));
        toast.error(msg);
        return { ok: false, error: msg };
      } finally {
        setUploadingNf(false);
      }
    },
    [apiFetch, origem, referenciaId]
  );

  const clearNotaFiscal = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      notaFiscalUrl: "",
      notaFiscalNome: "",
    }));
    setFieldErrors((prev) => {
      if (!prev.notaFiscalUrl) return prev;
      const copy = { ...prev };
      delete copy.notaFiscalUrl;
      return copy;
    });
  }, []);

  const validateAndBuildPayload = useCallback(() => {
    const result = validatePagamentoDraft(draft, {
      origem,
      selectedApoio,
      ratingConfig,
    });
    if (!result.ok) {
      setFieldErrors(result.errors);
      return result;
    }
    setFieldErrors({});
    return result;
  }, [draft, origem, selectedApoio, ratingConfig]);

  const submitPagamento = useCallback(async () => {
    if (uploadingNf) {
      toast.error("Aguarde o upload da Nota Fiscal finalizar.");
      return { ok: false, error: "Upload da Nota Fiscal em andamento." };
    }

    const validation = validateAndBuildPayload();
    if (!validation.ok) {
      toast.error("Verifique os campos obrigatórios", {
        description: validation.firstError,
      });
      return { ok: false, error: validation.firstError };
    }

    setSubmitting(true);
    try {
      const res = await apiFetch("/api/pagamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origem,
          referenciaId,
          ...validation.payload,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data?.field) {
          setFieldErrors((prev) => ({
            ...prev,
            [data.field]: data.error || "Campo inválido.",
          }));
        }
        toast.error("Erro ao solicitar pagamento", {
          description:
            data?.error || "Não foi possível registrar o pagamento.",
        });
        return { ok: false, error: data?.error || "Erro ao solicitar pagamento." };
      }

      if (data?.pagamento) {
        setPagamentos((prev) => [data.pagamento, ...prev]);
      }
      if (data?.controle) {
        setControle(data.controle);
      }

      resetDraft();

      toast.success("Pagamento solicitado com sucesso!", {
        description: data?.liberacaoConsumida
          ? "A liberação excepcional de 1 uso foi consumida e o registro foi bloqueado novamente."
          : "A solicitação foi registrada com status pendente.",
      });

      onCreatedRef.current?.(data.pagamento, {
        liberacaoConsumida: Boolean(data?.liberacaoConsumida),
        controle: data?.controle || null,
      });

      return { ok: true, pagamento: data.pagamento, controle: data.controle };
    } catch {
      const msg = "Falha de conexão ao enviar a solicitação de pagamento.";
      toast.error(msg);
      return { ok: false, error: msg };
    } finally {
      setSubmitting(false);
    }
  }, [
    apiFetch,
    origem,
    referenciaId,
    resetDraft,
    uploadingNf,
    validateAndBuildPayload,
  ]);

  const alterarLiberacao = useCallback(
    async (liberar) => {
      if (!origem || !referenciaId) return { ok: false };
      setUpdatingLiberacao(true);
      try {
        const res = await apiFetch("/api/pagamentos/liberar", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origem,
            referenciaId,
            liberar: Boolean(liberar),
          }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          toast.error("Não foi possível alterar a liberação", {
            description: data?.error || "Erro ao atualizar liberação.",
          });
          return { ok: false, error: data?.error };
        }

        if (data?.controle) {
          setControle(data.controle);
        }

        toast.success(
          liberar
            ? "Pagamento liberado (1 uso)!"
            : "Liberação de pagamento revogada.",
          {
            description: liberar
              ? "O registro encerrado está liberado para receber 1 solicitação de pagamento."
              : "O envio de pagamentos foi bloqueado novamente para este registro.",
          }
        );

        onLiberacaoChangedRef.current?.({
          pagamentoLiberado: Boolean(liberar),
          pagamentoLiberadoPorNome: data?.pagamentoLiberadoPorNome || "",
          pagamentoLiberadoEm: data?.pagamentoLiberadoEm || null,
          controle: data?.controle || null,
        });

        return { ok: true, controle: data?.controle || null };
      } catch {
        toast.error("Falha de conexão ao atualizar liberação de pagamento.");
        return { ok: false };
      } finally {
        setUpdatingLiberacao(false);
      }
    },
    [apiFetch, origem, referenciaId]
  );

  const totalValor = useMemo(() => {
    const sum = pagamentos.reduce(
      (acc, p) => acc + (typeof p.valor === "number" ? p.valor : 0),
      0
    );
    return Math.round(sum * 100) / 100;
  }, [pagamentos]);

  return {
    pagamentos,
    totalValor,
    controle,
    contexto,
    ratingConfig,
    loading,
    error,
    reload,

    apoios,
    loadingApoios,
    apoiosError,
    loadApoios,
    selectedApoio,

    draft,
    setField,
    setAvaliacaoNota,
    resetDraft,
    fieldErrors,
    setFieldErrors,

    uploadingNf,
    uploadNotaFiscal,
    clearNotaFiscal,

    submitting,
    validateAndBuildPayload,
    submitPagamento,

    updatingLiberacao,
    alterarLiberacao,
  };
}
