"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Navigation,
  Network,
  Receipt,
  User,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { FaturamentoStatusSelect } from "@/components/financeiro/faturamento-status-select";
import { cn } from "@/lib/utils";
import {
  formatDateBrSaoPaulo,
  formatMesLabel,
} from "@/lib/faturamento";
import {
  PAGAMENTO_STATUS_LABELS,
  PAGAMENTO_TIPO_LABELS,
  formatReaisBrl,
  getPagamentoStatusBadgeClass,
} from "@/lib/pagamentos";

function getUenBadgeClass(uenKey) {
  switch (uenKey) {
    case "NS":
      return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300";
    case "NST":
      return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300";
    case "NID":
      return "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300";
    default:
      return "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300";
  }
}

export function FaturamentoDetalheSheet({
  item,
  onClose,
  onStatusChange,
  updatingStatusId = null,
  podeVerDadosSensiveis = false,
}) {
  const [copiedCodigo, setCopiedCodigo] = useState(false);

  const handleCopyCodigo = async () => {
    if (!item?.relatorioCodigo) return;
    try {
      await navigator.clipboard.writeText(item.relatorioCodigo);
      setCopiedCodigo(true);
      toast.success("Código do relatório copiado!");
      setTimeout(() => setCopiedCodigo(false), 1800);
    } catch {
      toast.error("Não foi possível copiar o código.");
    }
  };

  const saldo = item
    ? (Number(item.valorRecebimentoNum) || 0) - (Number(item.valorPagoNum) || 0)
    : 0;
  const isFim = item?.consideracaoFinanceira === "fim";

  const explicacaoMes = !item
    ? ""
    : isFim
    ? item.finalizacaoIso
      ? `Este serviço é faturado pela conclusão. Como foi concluído em ${formatDateBrSaoPaulo(
          item.finalizacaoIso
        )}, entra no mês de ${formatMesLabel(item.mesCompetencia)}.`
      : "Este serviço é faturado pela conclusão e ainda está em aberto. Ele entrará no faturamento do mês em que for concluído."
    : `Este serviço é faturado pela abertura. Como foi aberto em ${formatDateBrSaoPaulo(
        item.recebimentoIso
      )}, entra no mês de ${formatMesLabel(item.mesCompetencia)}.`;

  return (
    <Sheet open={Boolean(item)} onOpenChange={(open) => !open && onClose?.()}>
      <SheetContent
        onClose={onClose}
        className="w-full sm:max-w-2xl lg:w-[min(92vw,48rem)] lg:max-w-3xl overflow-y-auto"
      >
        {item && (
          <>
            <div className="space-y-5">
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    #{item.seqId}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      getUenBadgeClass(item.uenKey)
                    )}
                  >
                    <Network className="h-3 w-3 shrink-0" />
                    {item.uenNome}
                  </span>
                  {item.statusTicketDisplay && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                        item.statusTicketDisplay.className
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          item.statusTicketDisplay.dotClass
                        )}
                      />
                      <span>{item.statusTicketDisplay.label}</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <SheetTitle className="flex items-center gap-2 text-xl font-bold">
                    <Receipt className="h-5 w-5 text-emerald-500 shrink-0" />
                    <span>{item.protocolo}</span>
                  </SheetTitle>

                  <Button size="sm" asChild className="shrink-0">
                    <Link
                      href={`/tickets/interno/tratativas/${encodeURIComponent(
                        item.ticketId
                      )}`}
                    >
                      Abrir Ticket
                      <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                </div>

                <SheetDescription className="inline-flex flex-wrap items-center gap-1.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: item.clienteCor || "#3b82f6" }}
                  />
                  <span>{item.cliente}</span>
                  <span aria-hidden="true">&bull;</span>
                  <span>{item.servico}</span>
                </SheetDescription>
              </SheetHeader>

              {/* Valores principais */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300 block">
                    A Receber
                  </span>
                  <span className="mt-1 block text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {formatReaisBrl(item.valorRecebimentoNum)}
                  </span>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
                    Total Pago ({item.quantidadePagamentos}{" "}
                    {item.quantidadePagamentos === 1 ? "pag." : "pags."})
                  </span>
                  <span className="mt-1 block text-xl font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                    {formatReaisBrl(item.valorPagoNum)}
                  </span>
                  {item.valorExtraTotalNum > 0 && (
                    <span className="mt-0.5 block text-[11px] font-medium text-purple-700 dark:text-purple-300">
                      + {formatReaisBrl(item.valorExtraTotalNum)} em extras
                    </span>
                  )}
                </div>

                <div
                  className={cn(
                    "rounded-xl border p-3.5",
                    saldo >= 0
                      ? "border-blue-500/30 bg-blue-500/10"
                      : "border-rose-500/30 bg-rose-500/10"
                  )}
                >
                  <span
                    className={cn(
                      "text-xs font-medium block",
                      saldo >= 0
                        ? "text-blue-700 dark:text-blue-300"
                        : "text-rose-700 dark:text-rose-300"
                    )}
                  >
                    Saldo
                  </span>
                  <span
                    className={cn(
                      "mt-1 block text-xl font-bold tabular-nums",
                      saldo >= 0
                        ? "text-blue-700 dark:text-blue-300"
                        : "text-rose-700 dark:text-rose-300"
                    )}
                  >
                    {formatReaisBrl(saldo)}
                  </span>
                </div>
              </div>

              {/* Status Financeiro + Por que está neste mês? */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-4 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-zinc-100 pb-3.5 dark:border-zinc-800/80">
                  <div>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                      Status Financeiro
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Atualize o estágio de faturamento desta solicitação.
                    </span>
                  </div>
                  <div className="shrink-0 sm:w-44">
                    <FaturamentoStatusSelect
                      value={item.status}
                      disabled={updatingStatusId === item.ticketId}
                      onChange={(nextStatus) => onStatusChange?.(item, nextStatus)}
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Por que está neste mês?
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        isFim
                          ? "border-purple-500/35 bg-purple-500/10 text-purple-700 dark:text-purple-300"
                          : "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                      )}
                    >
                      {isFim ? "Pela conclusão" : "Pela abertura"}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {explicacaoMes}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                        Abertura
                      </span>
                      <span className="mt-0.5 block font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {formatDateBrSaoPaulo(item.recebimentoIso, true)}
                      </span>
                    </div>

                    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                        Conclusão
                      </span>
                      <span className="mt-0.5 block font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {item.finalizacaoIso
                          ? formatDateBrSaoPaulo(item.finalizacaoIso, true)
                          : "Em aberto"}
                      </span>
                    </div>

                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5">
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">
                        Mês considerado
                      </span>
                      <span className="mt-0.5 block font-semibold text-emerald-700 dark:text-emerald-300">
                        {item.mesCompetencia
                          ? formatMesLabel(item.mesCompetencia)
                          : "Aguardando"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Título (quando houver) */}
              {item.titulo && (
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-900/40">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    Título da solicitação
                  </span>
                  <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {item.titulo}
                  </p>
                </div>
              )}

              {/* Código do Relatório */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 block mb-0.5">
                    Código do Relatório
                  </span>
                  <p className="break-all font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {item.relatorioCodigo}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyCodigo}
                  className="shrink-0"
                >
                  {copiedCodigo ? (
                    <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  {copiedCodigo ? "Copiado" : "Copiar"}
                </Button>
              </div>

              {/* Pagamentos vinculados */}
              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  <Wallet className="h-4 w-4 text-emerald-500" />
                  Pagamentos vinculados ({item.pagamentos?.length || 0})
                </h3>

                {!item.pagamentos || item.pagamentos.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 p-6 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Nenhum pagamento registrado para esta solicitação.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {item.pagamentos.map((pag) => {
                      const hasAdicionais =
                        (pag.horaAdicional && pag.horaAdicionalQtd > 0) ||
                        (pag.kmAdicional && pag.kmAdicionalQtd > 0) ||
                        (pag.valorExtra && pag.valorExtraQtd > 0);

                      return (
                        <div
                          key={pag.id}
                          className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3 dark:border-zinc-800 dark:bg-zinc-950"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-2.5 dark:border-zinc-800/80">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                Pagamento #{pag.ordem}
                              </span>
                              <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                                {pag.dataPagamentoStr}
                              </span>
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                  getPagamentoStatusBadgeClass(pag.status)
                                )}
                              >
                                {PAGAMENTO_STATUS_LABELS[pag.status] ||
                                  pag.status ||
                                  "Pendente"}
                              </span>
                              {pag.tipo && (
                                <span className="inline-flex items-center rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                                  {PAGAMENTO_TIPO_LABELS[pag.tipo] || pag.tipo}
                                </span>
                              )}
                            </div>

                            <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {formatReaisBrl(pag.valor)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                              <span className="mb-0.5 flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <User className="h-3 w-3" /> Apoio / Agente
                              </span>
                              <span className="break-words font-semibold text-zinc-900 dark:text-zinc-100 block">
                                {pag.apoioNome}
                              </span>
                              {pag.apoioGrupo && (
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                                  {pag.apoioGrupo}
                                </span>
                              )}
                              {podeVerDadosSensiveis && pag.apoioIdSci2 && (
                                <span className="font-mono text-[10px] text-zinc-400 block">
                                  SCi2 #{pag.apoioIdSci2}
                                </span>
                              )}
                            </div>

                            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                              <span className="mb-0.5 flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <User className="h-3 w-3" /> Solicitado por
                              </span>
                              <span
                                className="block truncate font-semibold text-zinc-900 dark:text-zinc-100"
                                title={pag.criadoPorEmail || pag.criadoPorNome}
                              >
                                {pag.criadoPorNome || pag.criadoPorEmail || "—"}
                              </span>
                              {(pag.inicio || pag.fim) && (
                                <span className="mt-0.5 block text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  {formatDateBrSaoPaulo(pag.inicio)} →{" "}
                                  {formatDateBrSaoPaulo(pag.fim)}
                                </span>
                              )}
                            </div>
                          </div>

                          {(hasAdicionais || pag.notaFiscalUrl) && (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {pag.horaAdicional && pag.horaAdicionalQtd > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                                    <Clock className="h-3 w-3" />+
                                    {pag.horaAdicionalQtd}h
                                  </span>
                                )}
                                {pag.kmAdicional && pag.kmAdicionalQtd > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                                    <Navigation className="h-3 w-3" />+
                                    {pag.kmAdicionalQtd} km
                                  </span>
                                )}
                                {pag.valorExtra && pag.valorExtraQtd > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                                    <Receipt className="h-3 w-3" />
                                    Extra: {formatReaisBrl(pag.valorExtraQtd)}
                                  </span>
                                )}
                              </div>

                              {pag.notaFiscalUrl && (
                                <a
                                  href={pag.notaFiscalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                                >
                                  <FileText className="h-3 w-3" />
                                  Nota Fiscal
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          )}

                          {(pag.objetivo || pag.observacao) && (
                            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-3 space-y-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/40">
                              {pag.objetivo && (
                                <div>
                                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                                    Objetivo
                                  </span>
                                  <p className="mt-0.5 text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                                    {pag.objetivo}
                                  </p>
                                </div>
                              )}
                              {pag.observacao && (
                                <div
                                  className={
                                    pag.objetivo
                                      ? "border-t border-zinc-200/70 pt-2 dark:border-zinc-800/80"
                                      : ""
                                  }
                                >
                                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                                    Observações
                                  </span>
                                  <p className="mt-0.5 text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                                    {pag.observacao}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <SheetFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Fechar
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
