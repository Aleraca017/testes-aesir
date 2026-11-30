"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe,
  Clock,
  MapPin,
  Layers,
  ExternalLink,
  BookOpen,
  Sparkles,
  Tag,
  Pencil,
  Check,
  Loader2,
  ShoppingBag,
  TrendingDown,
} from "lucide-react";
import { FaFacebook } from "react-icons/fa";
import { SiMercadopago } from "react-icons/si";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SENTIMENTO_STYLES = {
  POSITIVO: {
    label: "Positivo",
    badge:
      "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    beam: "conic-gradient(from 0deg, transparent 0deg, transparent 250deg, #10b981 310deg, #6ee7b7 345deg, #10b981 360deg)",
    glow: "shadow-[0_0_26px_-6px_rgba(16,185,129,0.45)]",
  },
  NEGATIVO: {
    label: "Negativo",
    badge:
      "bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/30",
    beam: "conic-gradient(from 0deg, transparent 0deg, transparent 250deg, #ef4444 310deg, #fca5a5 345deg, #ef4444 360deg)",
    glow: "shadow-[0_0_26px_-6px_rgba(239,68,68,0.45)]",
  },
  NEUTRO: {
    label: "Neutro",
    badge:
      "bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700",
    beam: "conic-gradient(from 0deg, transparent 0deg, transparent 250deg, #3b82f6 310deg, #93c5fd 345deg, #3b82f6 360deg)",
    glow: "shadow-[0_0_26px_-6px_rgba(59,130,246,0.42)]",
  },
};

function formatRelativeTime(ts) {
  if (!ts) return "";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return "agora mesmo";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "ontem";
  if (diffDays < 30) return `há ${diffDays} dias`;
  return "";
}

const SENTIMENTO_OPCOES = [
  { value: "POSITIVO", label: "Positivo", dot: "bg-emerald-500" },
  { value: "NEUTRO", label: "Neutro", dot: "bg-zinc-400" },
  { value: "NEGATIVO", label: "Negativo", dot: "bg-red-500" },
];

function formatCurrencyValue(price, currency = "BRL") {
  if (typeof price !== "number" || !Number.isFinite(price)) return null;
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currency || "BRL",
    }).format(price);
  } catch {
    return `R$ ${price.toFixed(2)}`;
  }
}

function getFonteVisual(fonte) {
  const lower = String(fonte || "").toLowerCase();
  if (lower.includes("facebook")) {
    return {
      Icon: FaFacebook,
      iconClass: "text-blue-600 dark:text-blue-400",
    };
  }
  if (lower === "olx" || lower.includes("olx")) {
    return {
      Icon: ShoppingBag,
      iconClass: "text-purple-600 dark:text-purple-400",
    };
  }
  if (lower.includes("mercado livre") || lower.includes("mercadolivre")) {
    return {
      Icon: SiMercadopago,
      iconClass: "text-amber-600 dark:text-amber-400",
    };
  }
  return {
    Icon: Globe,
    iconClass: "text-zinc-400",
  };
}

export function FeedItemCard({
  item,
  isNew = false,
  isMarketplace = false,
  canEditSentimento = false,
  onEditSentimento,
  onOpenReader,
  onMarkSeen,
  onQuickFilter,
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [savingSentimento, setSavingSentimento] = useState(false);
  const [failedImageUrl, setFailedImageUrl] = useState(null);
  const editMenuRef = useRef(null);

  useEffect(() => {
    if (!editOpen) return;
    const handleOutside = (e) => {
      if (editMenuRef.current && !editMenuRef.current.contains(e.target)) {
        setEditOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [editOpen]);

  const handleSelectSentimento = async (novoSentimento) => {
    if (!onEditSentimento || savingSentimento) return;
    if (novoSentimento === item.sentimento) {
      setEditOpen(false);
      return;
    }
    setSavingSentimento(true);
    try {
      await onEditSentimento(item, novoSentimento);
      setEditOpen(false);
    } finally {
      setSavingSentimento(false);
    }
  };
  const sentStyle =
    SENTIMENTO_STYLES[item.sentimento] || SENTIMENTO_STYLES.NEUTRO;

  const formattedDate = item.ts
    ? new Date(item.ts).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  const relTime = formatRelativeTime(item.ts);

  const localParts = [
    item.bairro,
    item.cidadeUf || item.cidade || item.uf,
  ].filter(Boolean);
  if (
    item.marketplaceLocation &&
    !localParts.some(
      (p) => p.toLocaleLowerCase("pt-BR") === item.marketplaceLocation.toLocaleLowerCase("pt-BR")
    )
  ) {
    localParts.unshift(item.marketplaceLocation);
  }
  const localText = localParts.join(" • ");

  const priceFormatted = formatCurrencyValue(item.price, item.currency);
  const prevPriceFormatted = formatCurrencyValue(
    item.previousPrice,
    item.currency
  );
  const showThumbnail =
    Boolean(item.imageUrl) && failedImageUrl !== item.imageUrl;
  const { Icon: FonteIcon, iconClass: fonteIconClass } = getFonteVisual(
    item.fonte
  );

  const cardInner = (
    <div
      onClick={() => {
        if (isNew) onMarkSeen?.(item.id);
      }}
      className={cn(
        "relative rounded-[15px] bg-white dark:bg-zinc-950 p-4 sm:p-5 transition-colors",
        !isNew &&
          "border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
      )}
    >
      {/* Topo: Badges e Metadados */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {isNew && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
              <Sparkles className="h-3 w-3 animate-pulse" />
              Nova publicação
            </span>
          )}

          <div ref={editMenuRef} className="relative inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickFilter?.("sentimento", item.sentimento);
              }}
              title="Filtrar por este sentimento"
              className={cn(
                "px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-opacity hover:opacity-85 cursor-pointer",
                sentStyle.badge
              )}
            >
              {sentStyle.label}
            </button>

            {item.sentimentoEditado && (
              <span
                title="Sentimento editado"
                className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400"
              >
                <Pencil className="h-2.5 w-2.5" />
                <span>editado</span>
              </span>
            )}

            {canEditSentimento && (
              <button
                type="button"
                disabled={savingSentimento}
                onClick={(e) => {
                  e.stopPropagation();
                  setEditOpen((prev) => !prev);
                }}
                title="Alterar sentimento"
                aria-label="Alterar sentimento"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 hover:border-zinc-300 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:border-zinc-600 transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingSentimento ? (
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                ) : (
                  <Pencil className="h-2.5 w-2.5" />
                )}
              </button>
            )}

            <AnimatePresence>
              {editOpen && canEditSentimento && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-0 top-full z-40 mt-1.5 w-40 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1 shadow-xl"
                >
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Alterar sentimento
                  </p>
                  {SENTIMENTO_OPCOES.map((opt) => {
                    const selected = item.sentimento === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={savingSentimento}
                        onClick={() => handleSelectSentimento(opt.value)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors cursor-pointer",
                          selected
                            ? "bg-zinc-100 dark:bg-zinc-900 font-semibold text-zinc-950 dark:text-zinc-50"
                            : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60"
                        )}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span className={cn("h-2 w-2 rounded-full", opt.dot)} />
                          <span>{opt.label}</span>
                        </span>
                        {selected && <Check className="h-3 w-3" />}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {item.classificacao && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickFilter?.("classificacao", item.classificacao);
              }}
              title={
                isMarketplace
                  ? "Filtrar por esta busca"
                  : "Filtrar por esta categoria"
              }
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Layers className="h-3 w-3 text-zinc-400" />
              {item.classificacao}
            </button>
          )}

          {priceFormatted && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/30">
              {priceFormatted}
            </span>
          )}

          {item.priceDropped && prevPriceFormatted && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <TrendingDown className="h-3 w-3" />
              era {prevPriceFormatted}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isMarketplace && item.fonte) {
                onQuickFilter?.("fonte", item.fonte);
              }
            }}
            title={
              isMarketplace ? `Filtrar por ${item.fonte}` : item.fonte
            }
            className={cn(
              "inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300",
              isMarketplace && "cursor-pointer hover:underline"
            )}
          >
            <FonteIcon className={cn("h-3.5 w-3.5 shrink-0", fonteIconClass)} />
            <span>{item.fonte}</span>
          </button>

          {formattedDate && (
            <span
              title={formattedDate}
              className="inline-flex items-center gap-1"
            >
              <Clock className="h-3.5 w-3.5 text-zinc-400" />
              <span>{formattedDate}</span>
              {relTime && (
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                  ({relTime})
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Título, Miniatura (Marketplace) e Resumo */}
      <div className="flex items-start gap-3.5">
        {showThumbnail && (
          <button
            type="button"
            onClick={() => {
              if (isNew) onMarkSeen?.(item.id);
              onOpenReader?.(item);
            }}
            className="h-20 w-20 sm:h-24 sm:w-24 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 overflow-hidden shrink-0 cursor-pointer group"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.imageUrl}
              alt={item.titulo}
              loading="lazy"
              onError={() => setFailedImageUrl(item.imageUrl)}
              className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
          </button>
        )}

        <div className="space-y-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              if (isNew) onMarkSeen?.(item.id);
              onOpenReader?.(item);
            }}
            className="text-left group cursor-pointer"
          >
            <h3 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-50 leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              {item.titulo}
            </h3>
          </button>

          {item.resumo && (
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
              {item.resumo}
            </p>
          )}
        </div>
      </div>

      {/* Rodapé: Localidade, Tags e Ações */}
      <div className="mt-3.5 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {localText && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (item.uf) onQuickFilter?.("uf", item.uf);
              }}
              title={item.uf ? `Filtrar pelo estado ${item.uf}` : localText}
              className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-800",
                item.uf && "cursor-pointer hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
              )}
            >
              <MapPin className="h-3 w-3 text-zinc-400 shrink-0" />
              <span className="truncate max-w-[220px]">{localText}</span>
            </button>
          )}

          {(item.marcas || []).map((marca) => (
            <span
              key={`marca-${marca}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20"
            >
              <Tag className="h-2.5 w-2.5" />
              {marca}
            </span>
          ))}

          {(item.perfis || []).map((perfil) => (
            <span
              key={`perfil-${perfil}`}
              className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-sky-500/10 text-sky-700 dark:text-sky-300"
            >
              @{perfil}
            </span>
          ))}

          {(item.hashtags || []).slice(0, 4).map((ht) => (
            <span
              key={`ht-${ht}`}
              className="px-2 py-0.5 rounded-md text-[11px] bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400"
            >
              {ht}
            </span>
          ))}

          {(item.palavrasChave || []).slice(0, 5).map((kw) => (
            <span
              key={`kw-${kw}`}
              className="px-2 py-0.5 rounded-md text-[11px] bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400"
            >
              {kw}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              if (isNew) onMarkSeen?.(item.id);
              onOpenReader?.(item);
            }}
            className="h-8 px-2.5 text-xs text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5 mr-1.5" />
            {isMarketplace ? "Ver detalhes" : "Ler conteúdo"}
          </Button>

          {item.urlNoticia && (
            <a
              href={item.urlNoticia}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                if (isNew) onMarkSeen?.(item.id);
              }}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-md text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 transition-colors"
            >
              {isMarketplace ? "Ver anúncio" : "Abrir original"}
              <ExternalLink className="h-3 w-3 ml-0.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );

  // Feixe luminoso percorrendo as bordas quando a notícia chegou em tempo real via SSE
  if (isNew) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: -14, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.32, ease: "easeOut" }}
        className={cn(
          "relative rounded-2xl p-[1.5px] overflow-hidden",
          sentStyle.glow
        )}
      >
        <motion.div
          aria-hidden="true"
          animate={{ rotate: 360 }}
          transition={{ duration: 3.4, repeat: Infinity, ease: "linear" }}
          style={{ background: sentStyle.beam }}
          className="pointer-events-none absolute -inset-[120%]"
        />
        {cardInner}
      </motion.div>
    );
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
    >
      {cardInner}
    </motion.div>
  );
}
