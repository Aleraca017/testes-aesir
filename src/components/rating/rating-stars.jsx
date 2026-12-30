"use client";

import React, { useId, useState } from "react";
import { cn } from "@/lib/utils";
import {
  RATING_MAX_SCORE,
  RATING_MIN_SCORE,
  RATING_SCORE_LABELS,
  formatRatingMedia,
  roundRatingToHalfStar,
} from "@/lib/agente-rating";

const STAR_PATH =
  "M12 2.2l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.1l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.2z";

const DISPLAY_SIZE_MAP = {
  xs: { star: 13, gap: "gap-0.5", text: "text-[11px]" },
  sm: { star: 15, gap: "gap-0.5", text: "text-xs" },
  md: { star: 19, gap: "gap-1", text: "text-sm" },
  lg: { star: 24, gap: "gap-1", text: "text-base" },
};

function StarGlyph({ fill = "empty", size = 16, clipId }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      {fill === "half" && (
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y="0" width="12" height="24" />
          </clipPath>
        </defs>
      )}
      <path
        d={STAR_PATH}
        fill="currentColor"
        className="text-zinc-200 dark:text-zinc-800"
      />
      {fill === "full" && (
        <path
          d={STAR_PATH}
          fill="#f59e0b"
          stroke="#d97706"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
      )}
      {fill === "half" && (
        <path
          d={STAR_PATH}
          fill="#f59e0b"
          stroke="#d97706"
          strokeWidth="0.6"
          strokeLinejoin="round"
          clipPath={`url(#${clipId})`}
        />
      )}
      {fill === "empty" && (
        <path
          d={STAR_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
          className="text-zinc-300 dark:text-zinc-700"
        />
      )}
    </svg>
  );
}

/**
 * Exibição de estrelas (arredondadas em incrementos de 0,5 estrela) + média e quantidade.
 */
export function RatingStarsDisplay({
  estrelas,
  media = null,
  quantidade = 0,
  size = "sm",
  showMedia = true,
  showCount = true,
  compactCount = false,
  emptyLabel = "Sem avaliações",
  className = "",
}) {
  const uid = useId().replace(/:/g, "");
  const cfg = DISPLAY_SIZE_MAP[size] || DISPLAY_SIZE_MAP.sm;

  const qty = Number(quantidade) || 0;
  const resolvedMedia =
    media !== null && media !== undefined && Number.isFinite(Number(media))
      ? Number(media)
      : null;
  const resolvedEstrelas =
    estrelas !== undefined && estrelas !== null && Number.isFinite(Number(estrelas))
      ? Math.max(0, Math.min(RATING_MAX_SCORE, Number(estrelas)))
      : roundRatingToHalfStar(resolvedMedia);

  if (qty <= 0 && resolvedEstrelas <= 0 && resolvedMedia === null) {
    return (
      <span
        className={cn(
          "inline-flex items-center text-zinc-400 dark:text-zinc-500 italic",
          cfg.text,
          className
        )}
      >
        {emptyLabel}
      </span>
    );
  }

  return (
    <div
      className={cn("inline-flex items-center gap-1.5", className)}
      title={
        resolvedMedia !== null
          ? `Média ${formatRatingMedia(resolvedMedia, 2)} / 5 (${qty} ${
              qty === 1 ? "avaliação" : "avaliações"
            })`
          : undefined
      }
    >
      <div className={cn("inline-flex items-center", cfg.gap)}>
        {[1, 2, 3, 4, 5].map((index) => {
          let fill = "empty";
          if (resolvedEstrelas >= index) fill = "full";
          else if (resolvedEstrelas >= index - 0.5) fill = "half";
          return (
            <StarGlyph
              key={index}
              fill={fill}
              size={cfg.star}
              clipId={`star-half-${uid}-${index}`}
            />
          );
        })}
      </div>

      {showMedia && resolvedMedia !== null && (
        <span
          className={cn(
            "font-bold tabular-nums text-zinc-900 dark:text-zinc-100",
            cfg.text
          )}
        >
          {formatRatingMedia(resolvedMedia, 1)}
        </span>
      )}

      {showCount && qty > 0 && (
        <span
          className={cn(
            "tabular-nums text-zinc-500 dark:text-zinc-400",
            size === "lg" ? "text-xs" : "text-[11px]"
          )}
        >
          {compactCount
            ? `(${qty})`
            : `(${qty} ${qty === 1 ? "avaliação" : "avaliações"})`}
        </span>
      )}
    </div>
  );
}

/**
 * Seletor interativo de 1 a 5 estrelas para avaliação nas perguntas da UEN.
 */
export function RatingStarsInput({
  value = 0,
  onChange,
  disabled = false,
  size = "md",
  id,
  showLabel = true,
  className = "",
}) {
  const [hoverValue, setHoverValue] = useState(0);
  const current = Number(value) || 0;
  const visual = hoverValue > 0 ? hoverValue : current;
  const starSize = size === "sm" ? 18 : size === "lg" ? 26 : 22;

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label="Avaliação de 1 a 5 estrelas"
      className={cn("inline-flex flex-wrap items-center gap-2", className)}
      onMouseLeave={() => setHoverValue(0)}
    >
      <div className="inline-flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((starVal) => {
          const active = visual >= starVal;
          const selected = current === starVal;
          return (
            <button
              key={starVal}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${starVal} ${starVal === 1 ? "estrela" : "estrelas"} - ${
                RATING_SCORE_LABELS[starVal] || ""
              }`}
              disabled={disabled}
              onMouseEnter={() => !disabled && setHoverValue(starVal)}
              onFocus={() => !disabled && setHoverValue(starVal)}
              onBlur={() => setHoverValue(0)}
              onClick={() => {
                if (disabled) return;
                const clamped = Math.max(
                  RATING_MIN_SCORE,
                  Math.min(RATING_MAX_SCORE, starVal)
                );
                onChange?.(clamped);
              }}
              className={cn(
                "rounded-md p-0.5 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500",
                disabled
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer hover:scale-110"
              )}
            >
              <svg
                width={starSize}
                height={starSize}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  d={STAR_PATH}
                  fill={active ? "#f59e0b" : "transparent"}
                  stroke={active ? "#d97706" : "currentColor"}
                  strokeWidth={active ? "1" : "1.5"}
                  strokeLinejoin="round"
                  className={cn(
                    !active && "text-zinc-300 dark:text-zinc-700"
                  )}
                />
              </svg>
            </button>
          );
        })}
      </div>

      {showLabel && (
        <span
          className={cn(
            "text-xs font-medium min-w-[78px]",
            visual > 0
              ? "text-amber-700 dark:text-amber-400"
              : "text-zinc-400 dark:text-zinc-500"
          )}
        >
          {visual > 0 ? `${visual}/5 • ${RATING_SCORE_LABELS[visual]}` : "Sem nota"}
        </span>
      )}
    </div>
  );
}
