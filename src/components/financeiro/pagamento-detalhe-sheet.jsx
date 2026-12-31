"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Building2,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  FileSearch,
  FileText,
  Hash,
  Loader2,
  Mail,
  MapPin,
  Navigation,
  Receipt,
  Send,
  Star,
  Ticket,
  User,
  UserCheck,
  Users,
  Wrench,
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
import { cn } from "@/lib/utils";
import {
  PAGAMENTO_ORIGEM_LABELS,
  PAGAMENTO_ORIGENS,
  PAGAMENTO_STATUS_LABELS,
  PAGAMENTO_TIPO_LABELS,
  formatReaisBrl,
  formatTelefoneBr,
  getPagamentoStatusBadgeClass,
} from "@/lib/pagamentos";
import { RatingStarsDisplay } from "@/components/rating/rating-stars";

const UEN_META = {
  NS: {
    label: "Sindicância",
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  },
  NST: {
    label: "Telecom",
    badgeClass:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  NID: {
    label: "Investigações Diversas",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
};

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

function isLikelyImageUrl(url) {
  if (typeof url !== "string") return false;
  return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url);
}

function InfoField({ label, value, mono = false, className = "" }) {
  return (
    <div className={cn("min-w-0", className)}>
      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
        {label}
      </span>
      <span
        className={cn(
          "text-xs font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 block break-words",
          mono && "font-mono"
        )}
      >
        {value !== null && value !== undefined && value !== "" ? value : "—"}
      </span>
    </div>
  );
}

export function PagamentoDetalheSheet({
  pagamento,
  onClose,
  podeVerDadosSensiveis = false,
  podeLancarSoft = false,
  podeLancarSci2 = false,
  onLancarSoft,
  onLancarSci2,
  lancandoId = null,
}) {
  const [copiedId, setCopiedId] = useState(false);

  const handleCopy = async (text, label = "ID") => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(String(text));
      setCopiedId(true);
      toast.success(`${label} copiado!`);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      toast.error("Não foi possível copiar para a área de transferência.");
    }
  };

  const uenKey = String(pagamento?.uenNome || "").trim().toUpperCase();
  const uenMeta = UEN_META[uenKey] || {
    label: uenKey || "UEN",
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300",
  };
  const statusLabel =
    PAGAMENTO_STATUS_LABELS[pagamento?.status] ||
    pagamento?.status ||
    "Pendente";
  const origemLabel =
    PAGAMENTO_ORIGEM_LABELS[pagamento?.origem] ||
    pagamento?.origem ||
    "Pagamento";

  const isTicket =
    pagamento?.origem === PAGAMENTO_ORIGENS.TICKET ||
    Boolean(pagamento?.ticketId);
  const isSindicancia =
    pagamento?.origem === PAGAMENTO_ORIGENS.SINDICANCIA ||
    Boolean(pagamento?.sindicanciaId);
  const isRelatorio =
    pagamento?.origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO ||
    Boolean(pagamento?.relatorioId);
  const isTecnico = pagamento?.apoioTipo === "tecnico" || isRelatorio;
  const isLancado = String(pagamento?.status || "").toLowerCase() === "lancado";
  const isPendente =
    !pagamento?.status ||
    String(pagamento.status).toLowerCase() === "pendente";
  const hasLancamentoInfo =
    isLancado || Boolean(pagamento?.lancadoEm || pagamento?.lancadoPor);
  const isLaunchingThis = Boolean(pagamento?.id && lancandoId === pagamento.id);
  const showLancarSoft = !isLancado && podeLancarSoft && Boolean(onLancarSoft);
  const showLancarSci2 = !isLancado && podeLancarSci2 && Boolean(onLancarSci2);
  const showLaunchActions = showLancarSoft || showLancarSci2;

  return (
    <Sheet open={Boolean(pagamento)} onOpenChange={(open) => !open && onClose?.()}>
      <SheetContent
        onClose={onClose}
        className="w-full sm:max-w-2xl lg:w-[min(92vw,48rem)] lg:max-w-3xl overflow-y-auto"
      >
        {pagamento && (
          <>
            <div className="space-y-5">
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      getPagamentoStatusBadgeClass(pagamento.status)
                    )}
                  >
                    {isLancado && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                    {isPendente && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    )}
                    {statusLabel}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      uenMeta.badgeClass
                    )}
                  >
                    {uenMeta.label} ({uenKey || "—"})
                  </span>
                  <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                    {origemLabel}
                  </span>
                  {pagamento.tipo && (
                    <span className="inline-flex items-center rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      {PAGAMENTO_TIPO_LABELS[pagamento.tipo] || pagamento.tipo}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-3 pt-1">
                  <SheetTitle className="flex items-center gap-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                    <Coins className="h-5 w-5 shrink-0" />
                    {formatReaisBrl(pagamento.valor)}
                  </SheetTitle>

                  {podeVerDadosSensiveis && (
                    <button
                      type="button"
                      onClick={() => handleCopy(pagamento.id, "ID do pagamento")}
                      className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Copiar ID do pagamento"
                    >
                      <Hash className="h-3 w-3" />
                      {pagamento.id}
                      {copiedId ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>

                <SheetDescription>
                  Solicitado em {formatDateTimeBr(pagamento.criadoEm)} por{" "}
                  <strong>
                    {pagamento.criadoPorNome || pagamento.criadoPorEmail || "—"}
                  </strong>
                </SheetDescription>
              </SheetHeader>

              {/* Dados do Lançamento Financeiro */}
              {hasLancamentoInfo && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      Lançamento Financeiro
                    </h3>
                    {pagamento.lancamentoTipo && (
                      <span className="inline-flex items-center rounded-full border border-emerald-600 bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white">
                        {pagamento.lancamentoTipo === "sci2"
                          ? "Lançamento Oficial (SCi2)"
                          : "Lançamento Soft"}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <InfoField
                      label="Lançado por"
                      value={pagamento.lancadoPor}
                    />
                    <InfoField
                      label="Lançado em"
                      value={formatDateTimeBr(pagamento.lancadoEm)}
                    />
                    {podeVerDadosSensiveis && pagamento.lancadoPorEmail && (
                      <InfoField
                        label="E-mail do Responsável"
                        value={pagamento.lancadoPorEmail}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Atalho direto para o registro de origem */}
              {isTicket && pagamento.ticketId && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Ticket className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        Ticket
                        {pagamento.ticketProtocolo
                          ? ` ${pagamento.ticketProtocolo}`
                          : podeVerDadosSensiveis
                          ? ` #${pagamento.ticketId}`
                          : ""}
                      </p>
                      <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 truncate">
                        {pagamento.ticketTipoNome || "Solicitação"}
                        {podeVerDadosSensiveis && (
                          <>
                            {" "}
                            • ID:{" "}
                            <span className="font-mono">
                              {pagamento.ticketId}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    asChild
                    className="bg-amber-600 text-white hover:bg-amber-700 shrink-0"
                  >
                    <Link
                      href={`/tickets/interno/tratativas/${encodeURIComponent(
                        pagamento.ticketId
                      )}`}
                    >
                      Abrir Ticket
                      <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                </div>
              )}

              {isRelatorio && pagamento.relatorioId && (
                <div className="rounded-xl border border-blue-500/35 bg-blue-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Wrench className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-blue-900 dark:text-blue-200 truncate">
                        Relatório —{" "}
                        {pagamento.relatorioSiteNome ||
                          (podeVerDadosSensiveis
                            ? pagamento.relatorioId
                            : "Manutenção")}
                      </p>
                      {podeVerDadosSensiveis && (
                        <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80 font-mono truncate">
                          ID: {pagamento.relatorioId}
                        </p>
                      )}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    asChild
                    className="bg-blue-600 text-white hover:bg-blue-700 shrink-0"
                  >
                    <Link
                      href={`/inteligencia/telecom/manutencao/relatorios/${encodeURIComponent(
                        pagamento.relatorioId
                      )}`}
                    >
                      Abrir Relatório
                      <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                </div>
              )}

              {/* Valores e Adicionais */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4 space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5 text-emerald-500" />
                  Valores e Adicionais
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">
                      Valor Principal
                    </span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {formatReaisBrl(pagamento.valor)}
                    </span>
                  </div>

                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2.5">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                      <Clock className="h-3 w-3 text-blue-500" />
                      Hora Adicional
                    </span>
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                      {pagamento.horaAdicional
                        ? `Sim (${pagamento.horaAdicionalQtd}h)`
                        : "Não"}
                    </span>
                  </div>

                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2.5">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                      <Navigation className="h-3 w-3 text-blue-500" />
                      KM Adicional
                    </span>
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                      {pagamento.kmAdicional
                        ? `Sim (${pagamento.kmAdicionalQtd} km)`
                        : "Não"}
                    </span>
                  </div>

                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2.5">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                      <Receipt className="h-3 w-3 text-purple-500" />
                      Valor Extra
                    </span>
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                      {pagamento.valorExtra
                        ? formatReaisBrl(pagamento.valorExtraQtd)
                        : "Não"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dados do Beneficiário (Técnico ou Apoio) */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-blue-500" />
                  {isTecnico ? "Técnico" : "Apoio (Agente de Campo)"}
                </h3>
                {isTecnico ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <InfoField
                      label="Nome do Técnico"
                      value={pagamento.apoioNome}
                    />
                    <InfoField
                      label="Documento"
                      value={pagamento.apoioDocumento}
                      mono
                    />
                    <InfoField
                      label="Chave PIX"
                      value={pagamento.apoioChavePix}
                      mono
                    />
                    <InfoField
                      label="Telefone"
                      value={formatTelefoneBr(pagamento.apoioTelefone)}
                    />
                    {podeVerDadosSensiveis && (
                      <InfoField
                        label="ID do Técnico"
                        value={pagamento.apoioId}
                        mono
                        className="sm:col-span-2"
                      />
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <InfoField
                      label="Nome do Apoio"
                      value={pagamento.apoioNome}
                    />
                    <InfoField
                      label="Grupo (nomeGrupo)"
                      value={pagamento.apoioGrupo}
                    />
                    {podeVerDadosSensiveis && (
                      <InfoField
                        label="ID SCi2"
                        value={
                          pagamento.apoioIdSci2 !== null &&
                          pagamento.apoioIdSci2 !== undefined
                            ? `#${pagamento.apoioIdSci2}`
                            : "—"
                        }
                        mono
                      />
                    )}
                    <InfoField
                      label="Telefone"
                      value={formatTelefoneBr(pagamento.apoioTelefone)}
                    />
                    {pagamento.apoioChavePix && (
                      <InfoField
                        label="Chave PIX"
                        value={pagamento.apoioChavePix}
                        mono
                      />
                    )}
                    {podeVerDadosSensiveis && (
                      <InfoField
                        label="ID do Apoio"
                        value={pagamento.apoioId}
                        mono
                        className="sm:col-span-2"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Cliente, Diretoria e Operação */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-amber-500" />
                  Operação, Cliente e Diretoria
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InfoField label="Cliente" value={pagamento.clienteNome} />
                  {podeVerDadosSensiveis && (
                    <InfoField
                      label="ID do Cliente"
                      value={pagamento.clienteId}
                      mono
                    />
                  )}
                  <InfoField label="Diretoria" value={pagamento.diretoriaNome} />
                  <InfoField
                    label="UEN"
                    value={`${uenMeta.label} (${uenKey || "—"})`}
                  />
                  <InfoField
                    label="Tipo de Operação"
                    value={
                      pagamento.tipo
                        ? `${PAGAMENTO_TIPO_LABELS[pagamento.tipo] || pagamento.tipo}`
                        : "—"
                    }
                  />
                  <InfoField
                    label="Início da Operação"
                    value={formatDateTimeBr(pagamento.inicio)}
                  />
                  <InfoField
                    label="Fim da Operação"
                    value={formatDateTimeBr(pagamento.fim)}
                  />
                </div>

                <div className="space-y-2 border-t border-zinc-100 dark:border-zinc-800/80 pt-3">
                  <div>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                      Objetivo da Operação
                    </span>
                    <p className="mt-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-2.5 text-xs text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap">
                      {pagamento.objetivo || "—"}
                    </p>
                  </div>

                  {pagamento.observacao && (
                    <div>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                        Observação
                      </span>
                      <p className="mt-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">
                        {pagamento.observacao}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Dados Específicos da Origem */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  {isTicket ? (
                    <Ticket className="h-3.5 w-3.5 text-amber-500" />
                  ) : isSindicancia ? (
                    <FileSearch className="h-3.5 w-3.5 text-red-500" />
                  ) : (
                    <Wrench className="h-3.5 w-3.5 text-blue-500" />
                  )}
                  Dados de {origemLabel}
                </h3>

                {isSindicancia && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <InfoField
                      label="Nº Sindicância"
                      value={
                        pagamento.sindicanciaNumero !== null &&
                        pagamento.sindicanciaNumero !== undefined
                          ? `#${pagamento.sindicanciaNumero}`
                          : "—"
                      }
                      mono
                    />
                    <div className="min-w-0">
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                        <Car className="h-3 w-3" /> Placa
                      </span>
                      <span className="mt-0.5 inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2 py-0.5 font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {pagamento.sindicanciaPlaca || "—"}
                      </span>
                    </div>
                    {podeVerDadosSensiveis && (
                      <InfoField
                        label="ID do Documento"
                        value={pagamento.sindicanciaId}
                        mono
                      />
                    )}
                  </div>
                )}

                {isTicket && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <InfoField
                      label="Protocolo"
                      value={pagamento.ticketProtocolo}
                      mono
                    />
                    {podeVerDadosSensiveis && (
                      <div className="min-w-0">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                          ID do Ticket (clique para abrir)
                        </span>
                        {pagamento.ticketId ? (
                          <Link
                            href={`/tickets/interno/tratativas/${encodeURIComponent(
                              pagamento.ticketId
                            )}`}
                            className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400 break-all"
                          >
                            {pagamento.ticketId}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </Link>
                        ) : (
                          <span className="text-xs text-zinc-500">—</span>
                        )}
                      </div>
                    )}
                    <InfoField
                      label="Tipo de Solicitação"
                      value={pagamento.ticketTipoNome}
                    />
                    {podeVerDadosSensiveis && (
                      <InfoField
                        label="ID do Tipo de Solicitação"
                        value={pagamento.ticketTipoId}
                        mono
                      />
                    )}
                  </div>
                )}

                {isRelatorio && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> Site
                      </span>
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                        {pagamento.relatorioSiteNome || "—"}
                      </span>
                    </div>
                    {podeVerDadosSensiveis && (
                      <InfoField
                        label="ID do Site"
                        value={pagamento.relatorioSiteId}
                        mono
                      />
                    )}
                    <InfoField
                      label="Criador do Relatório"
                      value={pagamento.relatorioCriador}
                    />
                    {podeVerDadosSensiveis && (
                      <InfoField
                        label="ID do Relatório"
                        value={pagamento.relatorioId}
                        mono
                      />
                    )}
                    <InfoField
                      label="Abertura do Relatório"
                      value={formatDateTimeBr(pagamento.relatorioDataAbertura)}
                    />
                    <InfoField
                      label="Finalização do Relatório"
                      value={formatDateTimeBr(pagamento.relatorioDataFinal)}
                    />
                  </div>
                )}
              </div>

              {/* Avaliação do Técnico ou Agente */}
              {pagamento.avaliacaoAgente && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.04] dark:bg-amber-950/10 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      <Star className="h-3.5 w-3.5 text-amber-500" />
                      {isTecnico
                        ? "Avaliação do Técnico"
                        : "Avaliação do Agente"}
                      {pagamento.avaliacaoAgente.uenNome
                        ? ` • ${pagamento.avaliacaoAgente.uenNome}`
                        : ""}
                    </h3>
                    <RatingStarsDisplay
                      estrelas={pagamento.avaliacaoAgente.estrelas}
                      media={pagamento.avaliacaoAgente.media}
                      quantidade={0}
                      showCount={false}
                      size="sm"
                    />
                  </div>
                  {Array.isArray(pagamento.avaliacaoAgente.perguntas) &&
                    pagamento.avaliacaoAgente.perguntas.length > 0 && (
                      <div className="space-y-1.5">
                        {pagamento.avaliacaoAgente.perguntas.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
                          >
                            <span className="text-zinc-700 dark:text-zinc-300 min-w-0 flex-1">
                              <strong className="text-amber-600 dark:text-amber-400 mr-1">
                                {idx + 1}.
                              </strong>
                              {item.pergunta || item.rotuloCurto}
                            </span>
                            <RatingStarsDisplay
                              estrelas={item.nota}
                              media={item.nota}
                              quantidade={0}
                              showCount={false}
                              size="xs"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              )}

              {/* Nota Fiscal */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-emerald-500" />
                  Nota Fiscal
                </h3>

                {pagamento.notaFiscalUrl ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5">
                      <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0" />
                        Arquivo de Nota Fiscal anexado
                      </span>
                      <Button size="sm" variant="outline" asChild>
                        <a
                          href={pagamento.notaFiscalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Abrir Nota Fiscal
                          <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                        </a>
                      </Button>
                    </div>
                    {isLikelyImageUrl(pagamento.notaFiscalUrl) && (
                      <a
                        href={pagamento.notaFiscalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={pagamento.notaFiscalUrl}
                          alt="Prévia da Nota Fiscal"
                          className="max-h-64 w-full object-contain"
                        />
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Nenhuma Nota Fiscal anexada para este pagamento.
                  </p>
                )}
              </div>

              {/* Auditoria do Solicitante */}
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-zinc-900/30 p-4 space-y-2.5">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-zinc-500" />
                  Solicitante e Registro
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                    <Users className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                    <span className="truncate font-medium">
                      {pagamento.criadoPorNome || "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                    <Mail className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                    <span className="truncate">
                      {pagamento.criadoPorEmail || "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                    <Calendar className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                    <span>{formatDateTimeBr(pagamento.criadoEm)}</span>
                  </div>
                  {podeVerDadosSensiveis && (
                    <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-500 font-mono text-[11px]">
                      <Hash className="h-3 w-3 text-zinc-400 shrink-0" />
                      <span className="truncate">
                        UID: {pagamento.criadoPorId || "—"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <SheetFooter
              className={cn(
                "flex-wrap gap-2",
                showLaunchActions && "sm:justify-between"
              )}
            >
              {showLaunchActions && (
                <div className="flex flex-wrap items-center gap-2">
                  {showLancarSoft && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isLaunchingThis}
                      onClick={() => onLancarSoft(pagamento)}
                      title="Alterar status para Lançado (Soft)"
                      className="border-emerald-500 bg-zinc-950 text-emerald-400 hover:bg-emerald-950/60 hover:text-emerald-300 hover:border-emerald-400 dark:border-emerald-500/80 dark:bg-zinc-950 dark:text-emerald-400 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300"
                    >
                      {isLaunchingThis ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      Lançar Soft
                    </Button>
                  )}
                  {showLancarSci2 && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isLaunchingThis}
                      onClick={() => onLancarSci2(pagamento)}
                      title="Lançamento oficial no SCi2"
                      className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Send className="h-3.5 w-3.5 mr-1.5" />
                      Lançar SCi2
                    </Button>
                  )}
                </div>
              )}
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
