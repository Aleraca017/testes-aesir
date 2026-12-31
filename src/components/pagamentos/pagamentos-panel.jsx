"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Clock,
  Coins,
  ExternalLink,
  FileText,
  IdCard,
  KeyRound,
  Loader2,
  Lock,
  Navigation,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  User,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePagamentos } from "@/hooks/use-pagamentos";
import { PagamentoFormFields } from "@/components/pagamentos/pagamento-form-fields";
import {
  PAGAMENTO_ORIGENS,
  PAGAMENTO_STATUS_LABELS,
  PAGAMENTO_TIPO_LABELS,
  formatReaisBrl,
  formatTelefoneBr,
  getPagamentoStatusBadgeClass,
} from "@/lib/pagamentos";
import { RatingStarsDisplay } from "@/components/rating/rating-stars";

function formatDateTimeBr(iso) {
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

/**
 * Painel reutilizável de Pagamentos para Sindicâncias, Tickets e visualização em Relatórios concluídos.
 * Controla listagem, criação, trava por status encerrado e liberação excepcional (1 uso) por gestores.
 */
export function PagamentosPanel({
  origem,
  referenciaId,
  statusKey = "",
  defaultApoioId = "",
  readOnly = false,
  title = "Pagamentos",
  className = "",
  onPaymentCreated,
  onLiberacaoChanged,
  onCountChange,
}) {
  const formOpenStorageKey =
    origem && referenciaId
      ? `aesir:pagamento-form-open:${origem}:${referenciaId}`
      : "";

  const [formOpen, setFormOpen] = useState(() => {
    if (!formOpenStorageKey || typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem(formOpenStorageKey) === "1";
    } catch {
      return false;
    }
  });

  React.useEffect(() => {
    if (!formOpenStorageKey || typeof window === "undefined") return;
    try {
      if (formOpen) {
        window.sessionStorage.setItem(formOpenStorageKey, "1");
      } else {
        window.sessionStorage.removeItem(formOpenStorageKey);
      }
    } catch {
      // Ignora falhas de storage
    }
  }, [formOpenStorageKey, formOpen]);

  const {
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
    uploadingNf,
    uploadNotaFiscal,
    clearNotaFiscal,
    submitting,
    submitPagamento,
    updatingLiberacao,
    alterarLiberacao,
  } = usePagamentos({
    origem,
    referenciaId,
    statusKey,
    defaultApoioId,
    onCreated: (pag, meta) => {
      setFormOpen(false);
      onPaymentCreated?.(pag, meta);
    },
    onLiberacaoChanged: (info) => {
      if (!info?.pagamentoLiberado) {
        setFormOpen(false);
      }
      onLiberacaoChanged?.(info);
    },
  });

  // Notifica contagem quando solicitado pelo componente pai
  React.useEffect(() => {
    onCountChange?.(pagamentos.length);
  }, [pagamentos.length, onCountChange]);

  // Garante carregamento dos apoios caso o formulário seja restaurado aberto
  React.useEffect(() => {
    if (formOpen && apoios.length === 0) {
      loadApoios();
    }
  }, [formOpen, apoios.length, loadApoios]);

  const canCreate = Boolean(!readOnly && controle?.canCreate);
  const isClosed = Boolean(controle?.isClosed);
  const pagamentoLiberado = Boolean(controle?.pagamentoLiberado);
  const podeLiberar = Boolean(!readOnly && controle?.podeLiberarPagamentos);

  const handleToggleForm = () => {
    if (!canCreate) return;
    setFormOpen((prev) => {
      const next = !prev;
      if (next && apoios.length === 0) {
        loadApoios();
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await submitPagamento();
  };

  return (
    <div
      className={cn(
        "rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/30 p-3.5 sm:p-4 space-y-3.5",
        className
      )}
    >
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
            <Coins className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
                {title}
              </h3>
              <span className="inline-flex items-center rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                {pagamentos.length}
              </span>
              {pagamentos.length > 0 && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  {formatReaisBrl(totalValor)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={loading}
            onClick={reload}
            className="h-7 w-7 p-0 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            title="Recarregar pagamentos"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>

          {canCreate && (
            <Button
              type="button"
              size="sm"
              onClick={handleToggleForm}
              className={cn(
                "h-7 px-2.5 text-xs font-semibold",
                formOpen
                  ? "bg-zinc-200 text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  : "bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              {formOpen ? (
                <>
                  <X className="h-3.5 w-3.5 mr-1" />
                  Cancelar
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Solicitar Pagamento
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Erro de carregamento */}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Banner de Controle de Registro Fechado + Liberação pelo Gestor (pode_liberar_pagamentos) */}
      {!readOnly && controle && isClosed && (
        <div
          className={cn(
            "rounded-xl border p-3 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5",
            pagamentoLiberado
              ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
              : "border-zinc-300 bg-zinc-100/80 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-300"
          )}
        >
          <div className="flex items-start gap-2 min-w-0">
            {pagamentoLiberado ? (
              <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Lock className="h-4 w-4 text-zinc-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 min-w-0">
              {pagamentoLiberado ? (
                <>
                  <p className="font-semibold">
                    Liberação excepcional ativa (1 pagamento restante)
                  </p>
                  <p className="text-[11px] opacity-85">
                    Liberado por{" "}
                    <strong>{controle.pagamentoLiberadoPorNome || "Gestor"}</strong>
                    {controle.pagamentoLiberadoEm
                      ? ` em ${formatDateTimeBr(controle.pagamentoLiberadoEm)}`
                      : ""}
                    . Após o envio, o registro será bloqueado automaticamente.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">
                    Pagamentos bloqueados — registro encerrado
                  </p>
                  <p className="text-[11px] opacity-85">
                    {controle.motivoBloqueio}
                  </p>
                </>
              )}
            </div>
          </div>

          {podeLiberar && (
            <div className="shrink-0">
              {pagamentoLiberado ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={updatingLiberacao}
                  onClick={() => alterarLiberacao(false)}
                  className="h-7 px-2.5 text-[11px] border-amber-500/50 text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
                >
                  {updatingLiberacao ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 mr-1" />
                  )}
                  Revogar liberação
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={updatingLiberacao}
                  onClick={() => alterarLiberacao(true)}
                  className="h-7 px-2.5 text-[11px] bg-amber-600 text-white hover:bg-amber-700"
                >
                  {updatingLiberacao ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5 mr-1" />
                  )}
                  Liberar 1 pagamento
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Formulário retrátil de nova solicitação */}
      <AnimatePresence initial={false}>
        {formOpen && canCreate && (
          <motion.form
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            onSubmit={handleSubmit}
            className="rounded-xl border border-emerald-500/30 bg-white dark:bg-zinc-950 p-4 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800 pb-2.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                  Nova Solicitação de Pagamento
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetDraft();
                  setFormOpen(false);
                }}
                className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <PagamentoFormFields
              origem={origem}
              draft={draft}
              setField={setField}
              fieldErrors={fieldErrors}
              apoios={apoios}
              loadingApoios={loadingApoios}
              apoiosError={apoiosError}
              onLoadApoios={loadApoios}
              selectedApoio={selectedApoio}
              uploadingNf={uploadingNf}
              onUploadNf={uploadNotaFiscal}
              onClearNf={clearNotaFiscal}
              contexto={contexto}
              ratingConfig={ratingConfig}
              loadingContexto={loading}
              onSetAvaliacaoNota={setAvaliacaoNota}
              disabled={submitting}
              idPrefix={`pag-${origem}`}
            />

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200/80 dark:border-zinc-800 pt-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitting || uploadingNf}
                onClick={() => {
                  resetDraft();
                  setFormOpen(false);
                }}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={
                  submitting ||
                  uploadingNf ||
                  Boolean(
                    ratingConfig &&
                      ratingConfig.required !== false &&
                      !ratingConfig.configured
                  )
                }
                title={
                  ratingConfig &&
                  ratingConfig.required !== false &&
                  !ratingConfig.configured
                    ? "Configure as 5 perguntas desta UEN em Recrutamento > Rating para liberar o envio."
                    : undefined
                }
                className="bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Enviando...
                  </>
                ) : (
                  <>
                    <Coins className="h-3.5 w-3.5 mr-1.5" />
                    Confirmar Solicitação
                  </>
                )}
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Lista de pagamentos já solicitados */}
      {loading && pagamentos.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
          Carregando pagamentos...
        </div>
      ) : pagamentos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-950/40 px-4 py-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
          Nenhum pagamento solicitado para este registro até o momento.
        </div>
      ) : (
        <div className="space-y-2.5">
          {pagamentos.map((pag) => {
            const statusLabel =
              PAGAMENTO_STATUS_LABELS[pag.status] || pag.status || "Pendente";
            const isTecnico =
              pag.apoioTipo === "tecnico" ||
              pag.origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO;
            return (
              <div
                key={pag.id}
                className="rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">
                        {pag.apoioNome}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          getPagamentoStatusBadgeClass(pag.status)
                        )}
                      >
                        {statusLabel}
                      </span>
                      {pag.uenNome && (
                        <span className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-1.5 py-0.5 text-[10px] font-mono text-zinc-600 dark:text-zinc-400">
                          {pag.uenNome}
                        </span>
                      )}
                      {pag.tipo && (
                        <span className="inline-flex items-center rounded-md border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                          {PAGAMENTO_TIPO_LABELS[pag.tipo] || pag.tipo}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {isTecnico ? (
                        <>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <IdCard className="h-3 w-3" />
                            Doc: {pag.apoioDocumento || "—"}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <KeyRound className="h-3 w-3" />
                            PIX: {pag.apoioChavePix || "—"}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {pag.apoioGrupo || "—"}
                          </span>
                          <span className="font-mono">
                            SCi2 #{pag.apoioIdSci2 ?? "—"}
                          </span>
                        </>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {formatTelefoneBr(pag.apoioTelefone)}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {formatReaisBrl(pag.valor)}
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      {formatDateTimeBr(pag.criadoEm)}
                    </p>
                  </div>
                </div>

                {/* Adicionais badges */}
                {(pag.horaAdicional || pag.kmAdicional || pag.valorExtra) && (
                  <div className="flex flex-wrap gap-1.5">
                    {pag.horaAdicional && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                        <Clock className="h-3 w-3" />+{pag.horaAdicionalQtd}h
                        adicional
                      </span>
                    )}
                    {pag.kmAdicional && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                        <Navigation className="h-3 w-3" />+{pag.kmAdicionalQtd}{" "}
                        km adicional
                      </span>
                    )}
                    {pag.valorExtra && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                        <Receipt className="h-3 w-3" />
                        Extra: {formatReaisBrl(pag.valorExtraQtd)}
                      </span>
                    )}
                  </div>
                )}

                {/* Período (Início -> Fim) */}
                {(pag.inicio || pag.fim) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-emerald-500" />
                      Início:{" "}
                      <strong className="text-zinc-800 dark:text-zinc-200">
                        {formatDateTimeBr(pag.inicio)}
                      </strong>
                    </span>
                    <span>
                      Fim:{" "}
                      <strong className="text-zinc-800 dark:text-zinc-200">
                        {formatDateTimeBr(pag.fim)}
                      </strong>
                    </span>
                  </div>
                )}

                {/* Objetivo e Observação */}
                <div className="space-y-1 text-[11px]">
                  <p className="text-zinc-800 dark:text-zinc-200">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Objetivo:
                    </span>{" "}
                    {pag.objetivo}
                  </p>
                  {pag.observacao && (
                    <p className="text-zinc-600 dark:text-zinc-400">
                      <span className="text-zinc-500">Obs.:</span>{" "}
                      {pag.observacao}
                    </p>
                  )}
                </div>

                {/* Rodapé: Criador + Avaliação + Link NF */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800/80 pt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3 w-3" />
                      Solicitado por{" "}
                      <strong className="text-zinc-700 dark:text-zinc-300">
                        {pag.criadoPorNome || pag.criadoPorEmail}
                      </strong>
                    </span>
                    {pag.avaliacaoAgente && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5">
                        <RatingStarsDisplay
                          estrelas={pag.avaliacaoAgente.estrelas}
                          media={pag.avaliacaoAgente.media}
                          quantidade={0}
                          showCount={false}
                          size="xs"
                        />
                      </span>
                    )}
                  </div>

                  {pag.notaFiscalUrl && (
                    <a
                      href={pag.notaFiscalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <FileText className="h-3 w-3" />
                      Abrir Nota Fiscal
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
