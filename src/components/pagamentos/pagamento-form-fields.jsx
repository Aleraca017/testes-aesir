"use client";

import React, { useMemo, useRef } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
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
  Receipt,
  RefreshCw,
  Star,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { DateTimeCalendarPicker } from "@/components/ui/datetime-calendar-picker";
import { cn } from "@/lib/utils";
import {
  NF_ACCEPT_ATTR,
  PAGAMENTO_ORIGENS,
  PAGAMENTO_TIPO_FIXO_POR_ORIGEM,
  PAGAMENTO_TIPO_LABELS,
  PAGAMENTO_TIPOS_TICKET,
  formatReaisBrl,
  formatTelefoneBr,
  isNotaFiscalObrigatoria,
  isPagamentoTecnicoOrigem,
  parseDecimalReais,
} from "@/lib/pagamentos";
import {
  RATING_PERGUNTA_SLOTS,
  RATING_PERGUNTAS_COUNT,
  formatRatingMedia,
  roundRatingToHalfStar,
} from "@/lib/agente-rating";
import {
  RatingStarsDisplay,
  RatingStarsInput,
} from "@/components/rating/rating-stars";

/**
 * Campos reutilizáveis do formulário de solicitação de pagamento.
 * Não possui tag <form> própria para permitir uso tanto em PagamentosPanel
 * quanto embutido em formulários existentes (como a finalização de Relatórios de Manutenção).
 */
export function PagamentoFormFields({
  origem,
  draft,
  setField,
  fieldErrors = {},
  apoios = [],
  loadingApoios = false,
  apoiosError = "",
  onLoadApoios,
  selectedApoio = null,
  uploadingNf = false,
  onUploadNf,
  onClearNf,
  contexto = null,
  ratingConfig = null,
  loadingContexto = false,
  onSetAvaliacaoNota,
  disabled = false,
  idPrefix = "pag",
}) {
  const fileInputRef = useRef(null);
  const nfObrigatoria = isNotaFiscalObrigatoria(origem);
  const isTicketOrigem = origem === PAGAMENTO_ORIGENS.TICKET;
  const isTecnicoOrigem = isPagamentoTecnicoOrigem(origem);
  const tipoFixo = PAGAMENTO_TIPO_FIXO_POR_ORIGEM[origem] || "";

  const apoioOptions = useMemo(() => {
    return apoios.map((a) => {
      const parts = [];
      if (isTecnicoOrigem) {
        if (a.documento) parts.push(`Doc: ${a.documento}`);
        if (a.telefone) parts.push(formatTelefoneBr(a.telefone));
        if (a.chavePix) parts.push(`PIX: ${a.chavePix}`);
      } else {
        if (a.nomeGrupo) parts.push(`Grupo: ${a.nomeGrupo}`);
        if (a.sci2Id !== null && a.sci2Id !== undefined) {
          parts.push(`SCi2 #${a.sci2Id}`);
        }
        if (a.telefone) parts.push(formatTelefoneBr(a.telefone));
        if (a.cidade || a.uf) {
          parts.push([a.cidade, a.uf].filter(Boolean).join("/"));
        }
      }
      if (!a.cadastroCompleto) {
        parts.push(`⚠ Faltam: ${(a.camposFaltantes || []).join(", ")}`);
      }
      return {
        value: a.id,
        label: a.nome,
        description: parts.join(" • "),
      };
    });
  }, [apoios, isTecnicoOrigem]);

  const valorNumericoPreview = useMemo(() => {
    const parsed = parseDecimalReais(draft.valor);
    return parsed !== null && parsed > 0 ? formatReaisBrl(parsed) : null;
  }, [draft.valor]);

  const valorExtraPreview = useMemo(() => {
    const parsed = parseDecimalReais(draft.valorExtraQtd);
    return parsed !== null && parsed > 0 ? formatReaisBrl(parsed) : null;
  }, [draft.valorExtraQtd]);

  const avaliacaoPreview = useMemo(() => {
    const res = draft.avaliacao || {};
    const vals = RATING_PERGUNTA_SLOTS.map((slot) => Number(res[slot]) || 0);
    const respondidas = vals.filter((v) => v >= 1 && v <= 5).length;
    if (respondidas === 0) {
      return { respondidas: 0, completa: false, media: null, estrelas: 0 };
    }
    const soma = vals.reduce((acc, v) => acc + v, 0);
    const media = Math.round((soma / respondidas) * 100) / 100;
    return {
      respondidas,
      completa: respondidas === RATING_PERGUNTAS_COUNT,
      media,
      estrelas: roundRatingToHalfStar(media),
    };
  }, [draft.avaliacao]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onUploadNf) return;
    await onUploadNf(file);
  };

  return (
    <div className="space-y-4">
      {/* Resumo automático do contexto que irá no payload */}
      {contexto && (
        <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/40">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-zinc-600 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-blue-500 shrink-0" />
              Cliente:{" "}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {contexto.clienteNome || "Não identificado"}
              </strong>
            </span>
            <span>
              Diretoria:{" "}
              <strong
                className={cn(
                  contexto.diretoriaNome
                    ? "text-zinc-900 dark:text-zinc-100"
                    : "text-amber-600 dark:text-amber-400"
                )}
              >
                {contexto.diretoriaNome || "Não vinculada"}
              </strong>
            </span>
            {contexto.uenNome && (
              <span className="inline-flex items-center rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                UEN: {contexto.uenNome}
              </span>
            )}
            {tipoFixo && (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Tag className="h-3 w-3" />
                Tipo: {PAGAMENTO_TIPO_LABELS[tipoFixo] || tipoFixo}
              </span>
            )}
          </div>
          {(!contexto.diretoriaId || !contexto.diretoriaNome) && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Diretoria não encontrada automaticamente para esta UEN/cliente.
              Verifique o vínculo em Gerência &gt; Equipes ou Clientes antes de
              enviar.
            </p>
          )}
        </div>
      )}

      {/* Beneficiário (Técnico Interno ou Agente de Campo) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`${idPrefix}-apoio`} className="text-xs font-semibold">
            {isTecnicoOrigem ? "Técnico" : "Apoio (Agente de Campo)"}{" "}
            <span className="text-red-500">*</span>
          </Label>
          {onLoadApoios && (
            <button
              type="button"
              disabled={disabled || loadingApoios}
              onClick={() => onLoadApoios({ force: true })}
              className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer disabled:opacity-50"
              title={
                isTecnicoOrigem
                  ? "Atualizar lista de técnicos"
                  : "Atualizar lista de apoios"
              }
            >
              <RefreshCw
                className={cn("h-3 w-3", loadingApoios && "animate-spin")}
              />
              {isTecnicoOrigem ? "Atualizar técnicos" : "Atualizar apoios"}
            </button>
          )}
        </div>

        <SearchableSelect
          id={`${idPrefix}-apoio`}
          value={draft.apoioId}
          onValueChange={(val) => setField("apoioId", val)}
          onOpenChange={(isOpen) => {
            if (isOpen && apoios.length === 0 && onLoadApoios) {
              onLoadApoios();
            }
          }}
          options={apoioOptions}
          loading={loadingApoios}
          disabled={disabled}
          icon={UserCheck}
          placeholder={
            isTecnicoOrigem
              ? "Selecione o técnico..."
              : "Selecione o apoio..."
          }
          searchPlaceholder={
            isTecnicoOrigem
              ? "Buscar por nome, documento, telefone ou PIX..."
              : "Buscar por nome, grupo, SCi2 ou telefone..."
          }
          emptyMessage={
            apoiosError ||
            (isTecnicoOrigem
              ? "Nenhum técnico ativo encontrado."
              : "Nenhum apoio ativo encontrado.")
          }
          allowClear
          aria-invalid={Boolean(fieldErrors.apoioId)}
          className={cn(
            fieldErrors.apoioId &&
              "border-red-500 focus-visible:ring-red-500"
          )}
        />

        {fieldErrors.apoioId && (
          <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
            {fieldErrors.apoioId}
          </p>
        )}

        {/* Prévia dos dados do beneficiário que serão enviados no payload */}
        {selectedApoio && (
          <div
            className={cn(
              "rounded-lg border p-2.5 text-[11px] space-y-1.5",
              selectedApoio.cadastroCompleto
                ? "border-emerald-500/25 bg-emerald-500/5 text-zinc-700 dark:text-zinc-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            )}
          >
            {isTecnicoOrigem ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <IdCard className="h-3 w-3 shrink-0 opacity-75" />
                  Documento:{" "}
                  <strong className="font-mono">
                    {selectedApoio.documento || "Não informado"}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <KeyRound className="h-3 w-3 shrink-0 opacity-75" />
                  Chave PIX:{" "}
                  <strong className="font-mono">
                    {selectedApoio.chavePix || "Não informada"}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3 shrink-0 opacity-75" />
                  <strong>{formatTelefoneBr(selectedApoio.telefone)}</strong>
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3 shrink-0 opacity-75" />
                  Grupo:{" "}
                  <strong>{selectedApoio.nomeGrupo || "Não informado"}</strong>
                </span>
                <span>
                  SCi2 ID:{" "}
                  <strong className="font-mono">
                    {selectedApoio.sci2Id ?? "Não informado"}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3 shrink-0 opacity-75" />
                  <strong>{formatTelefoneBr(selectedApoio.telefone)}</strong>
                </span>
              </div>
            )}
            {!selectedApoio.cadastroCompleto && (
              <p className="flex items-center gap-1 font-medium">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {isTecnicoOrigem ? (
                  <>
                    Campos obrigatórios ausentes no cadastro deste técnico:{" "}
                    {(selectedApoio.camposFaltantes || []).join(", ")}. Complete
                    em Telecom &gt; Manutenção &gt; Técnicos.
                  </>
                ) : (
                  <>
                    Campos obrigatórios ausentes no cadastro deste apoio:{" "}
                    {(selectedApoio.camposFaltantes || []).join(", ")}. Complete
                    em Recrutamento &gt; Agentes.
                  </>
                )}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Tipo de Pagamento (seletor obrigatório para Tickets) */}
      {isTicketOrigem && (
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-tipo`} className="text-xs font-semibold">
            Tipo de Operação <span className="text-red-500">*</span>
          </Label>
          <SearchableSelect
            id={`${idPrefix}-tipo`}
            value={draft.tipo}
            onValueChange={(val) => setField("tipo", val)}
            options={PAGAMENTO_TIPOS_TICKET}
            disabled={disabled}
            icon={Tag}
            placeholder="Selecione o tipo (Pronta Resposta, Guincho, Investigação...)"
            searchPlaceholder="Buscar tipo..."
            emptyMessage="Nenhum tipo encontrado."
            allowClear
            aria-invalid={Boolean(fieldErrors.tipo)}
            className={cn(
              fieldErrors.tipo && "border-red-500 focus-visible:ring-red-500"
            )}
          />
          {fieldErrors.tipo && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
              {fieldErrors.tipo}
            </p>
          )}
        </div>
      )}

      {/* Início e Fim da Operação (Calendário + Hora personalizados juntos) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-inicio`} className="text-xs font-semibold">
            Início (Data e Hora) <span className="text-red-500">*</span>
          </Label>
          <DateTimeCalendarPicker
            id={`${idPrefix}-inicio`}
            title="Data de início"
            placeholder="Selecionar início..."
            dateValue={draft.inicioData}
            timeValue={draft.inicioHora}
            onChangeDate={(val) => setField("inicioData", val)}
            onChangeTime={(val) => setField("inicioHora", val)}
            disabled={disabled}
            invalid={Boolean(fieldErrors.inicio)}
            align="left"
          />
          {fieldErrors.inicio && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
              {fieldErrors.inicio}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-fim`} className="text-xs font-semibold">
            Fim (Data e Hora) <span className="text-red-500">*</span>
          </Label>
          <DateTimeCalendarPicker
            id={`${idPrefix}-fim`}
            title="Data de término"
            placeholder="Selecionar fim..."
            dateValue={draft.fimData}
            timeValue={draft.fimHora}
            onChangeDate={(val) => setField("fimData", val)}
            onChangeTime={(val) => setField("fimHora", val)}
            disabled={disabled}
            invalid={Boolean(fieldErrors.fim)}
            align="right"
          />
          {fieldErrors.fim && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
              {fieldErrors.fim}
            </p>
          )}
        </div>
      </div>

      {/* Valor e Objetivo */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor={`${idPrefix}-valor`}
              className="text-xs font-semibold"
            >
              Valor do Pagamento (R$) <span className="text-red-500">*</span>
            </Label>
            {valorNumericoPreview && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {valorNumericoPreview}
              </span>
            )}
          </div>
          <div className="relative">
            <Coins className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <Input
              id={`${idPrefix}-valor`}
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={draft.valor}
              onChange={(e) => setField("valor", e.target.value)}
              placeholder="Ex.: 250,00"
              className={cn(
                "pl-9",
                fieldErrors.valor && "border-red-500 focus-visible:ring-red-500"
              )}
            />
          </div>
          {fieldErrors.valor && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
              {fieldErrors.valor}
            </p>
          )}
        </div>

        <div className="sm:col-span-7 space-y-1.5">
          <Label
            htmlFor={`${idPrefix}-objetivo`}
            className="text-xs font-semibold"
          >
            Objetivo da Operação <span className="text-red-500">*</span>
          </Label>
          <Input
            id={`${idPrefix}-objetivo`}
            type="text"
            disabled={disabled}
            value={draft.objetivo}
            onChange={(e) => setField("objetivo", e.target.value)}
            placeholder="Ex.: Acionamento de pronta resposta / Vistoria em campo..."
            className={cn(
              fieldErrors.objetivo &&
                "border-red-500 focus-visible:ring-red-500"
            )}
          />
          {fieldErrors.objetivo && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
              {fieldErrors.objetivo}
            </p>
          )}
        </div>
      </div>

      {/* Adicionais: Hora Adicional, KM Adicional, Valor Extra */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">
          Adicionais da Operação <span className="text-red-500">*</span>
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* Hora Adicional */}
          <div
            className={cn(
              "rounded-xl border p-3 space-y-2.5 transition-colors",
              draft.horaAdicional
                ? "border-blue-500/40 bg-blue-500/5"
                : "border-zinc-200 bg-zinc-50/40 dark:border-zinc-800 dark:bg-zinc-900/30"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Clock className="h-3.5 w-3.5 text-blue-500" />
                Hora adicional
              </span>
              <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden text-[11px] font-semibold">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setField("horaAdicional", false)}
                  className={cn(
                    "px-2 py-0.5 transition-colors cursor-pointer",
                    !draft.horaAdicional
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "bg-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  Não
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setField("horaAdicional", true)}
                  className={cn(
                    "px-2 py-0.5 transition-colors cursor-pointer",
                    draft.horaAdicional
                      ? "bg-blue-600 text-white"
                      : "bg-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  Sim
                </button>
              </div>
            </div>

            {draft.horaAdicional && (
              <div className="space-y-1">
                <Label
                  htmlFor={`${idPrefix}-hora-qtd`}
                  className="text-[11px] text-zinc-600 dark:text-zinc-400"
                >
                  Qtd. de horas *
                </Label>
                <Input
                  id={`${idPrefix}-hora-qtd`}
                  type="number"
                  min={1}
                  step={1}
                  disabled={disabled}
                  value={draft.horaAdicionalQtd}
                  onChange={(e) => setField("horaAdicionalQtd", e.target.value)}
                  placeholder="Ex.: 2"
                  className={cn(
                    "h-8 text-xs",
                    fieldErrors.horaAdicionalQtd && "border-red-500"
                  )}
                />
                {fieldErrors.horaAdicionalQtd && (
                  <p className="text-[10px] font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.horaAdicionalQtd}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* KM Adicional */}
          <div
            className={cn(
              "rounded-xl border p-3 space-y-2.5 transition-colors",
              draft.kmAdicional
                ? "border-blue-500/40 bg-blue-500/5"
                : "border-zinc-200 bg-zinc-50/40 dark:border-zinc-800 dark:bg-zinc-900/30"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Navigation className="h-3.5 w-3.5 text-blue-500" />
                KM adicional
              </span>
              <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden text-[11px] font-semibold">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setField("kmAdicional", false)}
                  className={cn(
                    "px-2 py-0.5 transition-colors cursor-pointer",
                    !draft.kmAdicional
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "bg-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  Não
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setField("kmAdicional", true)}
                  className={cn(
                    "px-2 py-0.5 transition-colors cursor-pointer",
                    draft.kmAdicional
                      ? "bg-blue-600 text-white"
                      : "bg-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  Sim
                </button>
              </div>
            </div>

            {draft.kmAdicional && (
              <div className="space-y-1">
                <Label
                  htmlFor={`${idPrefix}-km-qtd`}
                  className="text-[11px] text-zinc-600 dark:text-zinc-400"
                >
                  Qtd. de KM *
                </Label>
                <Input
                  id={`${idPrefix}-km-qtd`}
                  type="number"
                  min={1}
                  step={1}
                  disabled={disabled}
                  value={draft.kmAdicionalQtd}
                  onChange={(e) => setField("kmAdicionalQtd", e.target.value)}
                  placeholder="Ex.: 45"
                  className={cn(
                    "h-8 text-xs",
                    fieldErrors.kmAdicionalQtd && "border-red-500"
                  )}
                />
                {fieldErrors.kmAdicionalQtd && (
                  <p className="text-[10px] font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.kmAdicionalQtd}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Valor Extra */}
          <div
            className={cn(
              "rounded-xl border p-3 space-y-2.5 transition-colors",
              draft.valorExtra
                ? "border-blue-500/40 bg-blue-500/5"
                : "border-zinc-200 bg-zinc-50/40 dark:border-zinc-800 dark:bg-zinc-900/30"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Receipt className="h-3.5 w-3.5 text-blue-500" />
                Valor extra
              </span>
              <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden text-[11px] font-semibold">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setField("valorExtra", false)}
                  className={cn(
                    "px-2 py-0.5 transition-colors cursor-pointer",
                    !draft.valorExtra
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "bg-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  Não
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setField("valorExtra", true)}
                  className={cn(
                    "px-2 py-0.5 transition-colors cursor-pointer",
                    draft.valorExtra
                      ? "bg-blue-600 text-white"
                      : "bg-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  Sim
                </button>
              </div>
            </div>

            {draft.valorExtra && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor={`${idPrefix}-extra-qtd`}
                    className="text-[11px] text-zinc-600 dark:text-zinc-400"
                  >
                    Valor extra (R$) *
                  </Label>
                  {valorExtraPreview && (
                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {valorExtraPreview}
                    </span>
                  )}
                </div>
                <Input
                  id={`${idPrefix}-extra-qtd`}
                  type="text"
                  inputMode="decimal"
                  disabled={disabled}
                  value={draft.valorExtraQtd}
                  onChange={(e) => setField("valorExtraQtd", e.target.value)}
                  placeholder="Pedágio, embalagem..."
                  className={cn(
                    "h-8 text-xs",
                    fieldErrors.valorExtraQtd && "border-red-500"
                  )}
                />
                {fieldErrors.valorExtraQtd && (
                  <p className="text-[10px] font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.valorExtraQtd}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Nota Fiscal (Upload -> URL) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs font-semibold flex items-center gap-1.5">
            Nota Fiscal
            {nfObrigatoria ? (
              <span className="inline-flex items-center rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                Obrigatória *
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                Opcional
              </span>
            )}
          </Label>
          <span className="text-[10px] text-zinc-400">
            PDF, imagem ou XML (máx. 15 MB)
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={NF_ACCEPT_ATTR}
          disabled={disabled || uploadingNf}
          onChange={handleFileChange}
          className="hidden"
        />

        {draft.notaFiscalUrl ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {draft.notaFiscalNome || "Nota Fiscal anexada"}
                </p>
                <a
                  href={draft.notaFiscalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Visualizar arquivo
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled || uploadingNf}
                onClick={() => fileInputRef.current?.click()}
                className="h-7 px-2.5 text-[11px]"
              >
                {uploadingNf ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Upload className="h-3 w-3" />
                )}
                Trocar
              </Button>
              {onClearNf && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled || uploadingNf}
                  onClick={onClearNf}
                  className="h-7 px-2 text-[11px] text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400"
                  title="Remover Nota Fiscal"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled || uploadingNf}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              "w-full flex items-center justify-center gap-2.5 rounded-xl border border-dashed px-4 py-4 text-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
              fieldErrors.notaFiscalUrl
                ? "border-red-500/70 bg-red-500/5 text-red-600 dark:text-red-400"
                : "border-zinc-300 bg-zinc-50/50 text-zinc-600 hover:border-blue-500/50 hover:bg-blue-500/5 hover:text-blue-600 dark:border-zinc-700 dark:bg-zinc-900/40 dark:text-zinc-400 dark:hover:border-blue-500/50 dark:hover:text-blue-400"
            )}
          >
            {uploadingNf ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                <span className="font-medium">Enviando Nota Fiscal...</span>
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" />
                <span className="font-medium">
                  Clique para carregar a Nota Fiscal
                </span>
              </>
            )}
          </button>
        )}

        {fieldErrors.notaFiscalUrl && (
          <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
            {fieldErrors.notaFiscalUrl}
          </p>
        )}
      </div>

      {/* Observação opcional */}
      <div className="space-y-1.5">
        <Label
          htmlFor={`${idPrefix}-observacao`}
          className="text-xs font-semibold"
        >
          Observação{" "}
          <span className="font-normal text-zinc-400">(opcional)</span>
        </Label>
        <textarea
          id={`${idPrefix}-observacao`}
          rows={2}
          disabled={disabled}
          value={draft.observacao}
          onChange={(e) => setField("observacao", e.target.value)}
          placeholder="Informações adicionais sobre pedágios, justificativas ou detalhes do pagamento..."
          className="w-full rounded-md border border-zinc-200 bg-transparent px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-100 dark:focus-visible:ring-zinc-300"
        />
      </div>

      {/* Avaliação Obrigatória do Agente por UEN (apenas Diretoria de Inteligência / DIPS) */}
      {(!ratingConfig || ratingConfig.required !== false) && (
      <div
        className={cn(
          "rounded-xl border p-3.5 space-y-3",
          fieldErrors.avaliacao
            ? "border-red-500/60 bg-red-500/5"
            : ratingConfig && !ratingConfig.configured
            ? "border-amber-500/50 bg-amber-500/10"
            : "border-amber-500/30 bg-amber-500/[0.03] dark:bg-amber-950/10"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
          <div className="flex items-center gap-2">
            <Star className="h-4 w-4 text-amber-500 shrink-0" />
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                {isTecnicoOrigem
                  ? "Avaliação do Técnico"
                  : "Avaliação do Agente"}{" "}
                <span className="text-red-500">*</span>
              </h4>
              <p className="text-[10.5px] text-zinc-500 dark:text-zinc-400">
                UEN:{" "}
                <strong>
                  {contexto?.uenNome || ratingConfig?.uenNome || "—"}
                </strong>{" "}
                • 5 perguntas obrigatórias (1 a 5 estrelas)
              </p>
            </div>
          </div>

          {ratingConfig?.configured && avaliacaoPreview.respondidas > 0 && (
            <div className="flex flex-col items-end">
              <RatingStarsDisplay
                estrelas={avaliacaoPreview.estrelas}
                media={avaliacaoPreview.media}
                quantidade={0}
                showCount={false}
                size="xs"
              />
              <span className="text-[10px] text-zinc-500 font-mono">
                {avaliacaoPreview.completa
                  ? `Média: ${formatRatingMedia(avaliacaoPreview.media, 2)}/5`
                  : `${avaliacaoPreview.respondidas}/${RATING_PERGUNTAS_COUNT} respondidas`}
              </span>
            </div>
          )}
        </div>

        {loadingContexto && !ratingConfig ? (
          <div className="flex items-center gap-2 py-3 text-xs text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
            Carregando perguntas de avaliação da UEN...
          </div>
        ) : !ratingConfig?.configured ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-800 dark:text-red-200">
            <div className="flex items-start gap-2 min-w-0">
              <Lock className="h-4 w-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  Envio de pagamento bloqueado para esta UEN
                </p>
                <p className="text-[11px] opacity-90">
                  A UEN{" "}
                  <strong>
                    {contexto?.uenNome || ratingConfig?.uenNome || "não identificada"}
                  </strong>{" "}
                  ainda não possui as 5 perguntas de avaliação configuradas.
                  Configure-as em <strong>Recrutamento &gt; Rating</strong> para
                  liberar o envio.
                </p>
              </div>
            </div>
            <Link
              href="/recrutamento/rating"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-500/40 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 dark:bg-zinc-950 dark:text-red-300 dark:hover:bg-red-950/40"
            >
              Abrir Rating
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {ratingConfig.perguntas.map((p, idx) => {
              const slotId = RATING_PERGUNTA_SLOTS[idx];
              const valorAtual = Number(draft?.avaliacao?.[slotId]) || 0;
              return (
                <div
                  key={slotId}
                  className="rounded-lg border border-zinc-200/80 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Label
                      htmlFor={`${idPrefix}-rating-${slotId}`}
                      className="text-xs font-medium text-zinc-800 dark:text-zinc-200 leading-snug"
                    >
                      <span className="font-bold text-amber-600 dark:text-amber-400 mr-1">
                        {idx + 1}.
                      </span>
                      {p.pergunta}
                    </Label>
                    {p.rotuloCurto && (
                      <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                        {p.rotuloCurto}
                      </span>
                    )}
                  </div>
                  <RatingStarsInput
                    id={`${idPrefix}-rating-${slotId}`}
                    value={valorAtual}
                    disabled={disabled}
                    size="sm"
                    onChange={(nota) => onSetAvaliacaoNota?.(slotId, nota)}
                  />
                </div>
              );
            })}
          </div>
        )}

        {fieldErrors.avaliacao && (
          <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
            {fieldErrors.avaliacao}
          </p>
        )}
      </div>
      )}
    </div>
  );
}
