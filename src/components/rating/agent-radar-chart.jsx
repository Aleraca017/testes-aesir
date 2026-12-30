"use client";

import React, { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  RATING_MAX_SCORE,
  formatRatingMedia,
  getRadarAxisLabel,
} from "@/lib/agente-rating";
import { RatingStarsDisplay } from "./rating-stars";

function computePentagonPoint(cx, cy, radius, index, total = 5) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
  return {
    x: cx + radius * Math.cos(angle),
    y: cy + radius * Math.sin(angle),
    cos: Math.cos(angle),
    sin: Math.sin(angle),
  };
}

function buildPolygonPoints(points) {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

/**
 * Gráfico de Radar SVG de 5 eixos (escala 1 a 5) para avaliação de agentes por UEN.
 * Aceita `porUen` (lista vinda de `agente.rating.porUen`) ou `eixos` diretos (ex.: preview).
 */
export function AgentRadarChart({
  porUen = [],
  eixos = null,
  size = 260,
  showUenTabs = true,
  className = "",
}) {
  const safeList = useMemo(
    () => (Array.isArray(porUen) ? porUen.filter((u) => u && u.quantidade > 0) : []),
    [porUen]
  );

  const [selectedKey, setSelectedKey] = useState("");

  const activeUen = useMemo(() => {
    if (safeList.length === 0) return null;
    if (selectedKey) {
      const found = safeList.find((u) => u.uenKey === selectedKey);
      if (found) return found;
    }
    return safeList[0];
  }, [safeList, selectedKey]);

  const activeEixos = useMemo(() => {
    if (Array.isArray(eixos) && eixos.length === 5) {
      return eixos.map((item, idx) => ({
        id: item?.id || `p${idx + 1}`,
        label: item?.label || getRadarAxisLabel(item, idx),
        pergunta: item?.pergunta || "",
        media: Math.max(0, Math.min(RATING_MAX_SCORE, Number(item?.media) || 0)),
      }));
    }
    if (activeUen && Array.isArray(activeUen.eixos) && activeUen.eixos.length === 5) {
      return activeUen.eixos.map((item, idx) => ({
        id: item?.id || `p${idx + 1}`,
        label: item?.label || getRadarAxisLabel(item, idx),
        pergunta: item?.pergunta || "",
        media: Math.max(0, Math.min(RATING_MAX_SCORE, Number(item?.media) || 0)),
      }));
    }
    return null;
  }, [eixos, activeUen]);

  if (!activeEixos) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 px-4 py-8 text-center text-zinc-500 dark:text-zinc-400",
          className
        )}
      >
        <Star className="h-6 w-6 mb-1.5 text-zinc-300 dark:text-zinc-700" />
        <p className="text-xs font-medium">
          Nenhuma avaliação registrada ainda
        </p>
        <p className="text-[11px] opacity-80 mt-0.5">
          O gráfico de radar será exibido após o primeiro pagamento avaliado.
        </p>
      </div>
    );
  }

  // Dimensões do viewBox com margem generosa para os rótulos não serem cortados
  const vbWidth = 340;
  const vbHeight = 264;
  const cx = vbWidth / 2;
  const cy = vbHeight / 2 + 4;
  const maxRadius = 82;
  const rings = [1, 2, 3, 4, 5];

  const outerPoints = [0, 1, 2, 3, 4].map((i) =>
    computePentagonPoint(cx, cy, maxRadius, i, 5)
  );
  const valuePoints = activeEixos.map((item, i) => {
    const r = (Math.max(0, Math.min(5, item.media)) / RATING_MAX_SCORE) * maxRadius;
    return computePentagonPoint(cx, cy, r, i, 5);
  });

  return (
    <div className={cn("space-y-3", className)}>
      {showUenTabs && safeList.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {safeList.map((uenItem) => {
            const isActive = activeUen?.uenKey === uenItem.uenKey;
            return (
              <button
                key={uenItem.uenKey}
                type="button"
                onClick={() => setSelectedKey(uenItem.uenKey)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                  isActive
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                )}
              >
                <span>{uenItem.uenNome}</span>
                <span className="font-mono opacity-80">
                  {formatRatingMedia(uenItem.media, 1)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {activeUen && !eixos && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white/70 dark:bg-zinc-950/60 px-3 py-1.5">
          <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
            UEN:{" "}
            <strong className="text-zinc-900 dark:text-zinc-100">
              {activeUen.uenNome}
            </strong>
          </span>
          <RatingStarsDisplay
            estrelas={activeUen.estrelas}
            media={activeUen.media}
            quantidade={activeUen.quantidade}
            size="xs"
          />
        </div>
      )}

      <div className="flex items-center justify-center">
        <svg
          viewBox={`0 0 ${vbWidth} ${vbHeight}`}
          style={{ width: "100%", maxWidth: size + 80, height: "auto" }}
          role="img"
          aria-label="Gráfico de radar de avaliação do agente"
          className="overflow-visible select-none"
        >
          {/* Anéis concêntricos (1..5) */}
          {rings.map((ring) => {
            const r = (ring / RATING_MAX_SCORE) * maxRadius;
            const pts = [0, 1, 2, 3, 4].map((i) =>
              computePentagonPoint(cx, cy, r, i, 5)
            );
            return (
              <polygon
                key={ring}
                points={buildPolygonPoints(pts)}
                fill={ring === 5 ? "rgba(245, 158, 11, 0.03)" : "none"}
                stroke="currentColor"
                strokeWidth={ring === 5 ? "1.1" : "0.75"}
                strokeDasharray={ring < 5 ? "2 2" : undefined}
                className="text-zinc-300 dark:text-zinc-700"
              />
            );
          })}

          {/* Linhas radiais dos 5 eixos */}
          {outerPoints.map((pt, i) => (
            <line
              key={`axis-${i}`}
              x1={cx}
              y1={cy}
              x2={pt.x}
              y2={pt.y}
              stroke="currentColor"
              strokeWidth="0.75"
              className="text-zinc-300 dark:text-zinc-700"
            />
          ))}

          {/* Escala numérica sutil no eixo superior */}
          {[1, 2, 3, 4, 5].map((ring) => {
            const y = cy - (ring / RATING_MAX_SCORE) * maxRadius;
            return (
              <text
                key={`scale-${ring}`}
                x={cx + 4}
                y={y + 3}
                fontSize="8.5"
                fill="currentColor"
                className="text-zinc-400 dark:text-zinc-500 font-mono"
              >
                {ring}
              </text>
            );
          })}

          {/* Área preenchida da avaliação */}
          <polygon
            points={buildPolygonPoints(valuePoints)}
            fill="rgba(245, 158, 11, 0.28)"
            stroke="#f59e0b"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Vértices */}
          {valuePoints.map((pt, i) => (
            <circle
              key={`dot-${i}`}
              cx={pt.x}
              cy={pt.y}
              r="3.8"
              fill="#f59e0b"
              stroke="#ffffff"
              strokeWidth="1.4"
            >
              <title>
                {`${activeEixos[i].label}: ${formatRatingMedia(
                  activeEixos[i].media,
                  2
                )} / 5`}
              </title>
            </circle>
          ))}

          {/* Rótulos dos 5 eixos + nota */}
          {outerPoints.map((pt, i) => {
            const item = activeEixos[i];
            const labelDist = maxRadius + 20;
            const lp = computePentagonPoint(cx, cy, labelDist, i, 5);

            let textAnchor = "middle";
            if (lp.cos > 0.25) textAnchor = "start";
            else if (lp.cos < -0.25) textAnchor = "end";

            let dy = 0;
            if (i === 0) dy = -4;
            else if (i === 2 || i === 3) dy = 6;

            return (
              <g key={`label-${i}`}>
                <title>{item.pergunta || item.label}</title>
                <text
                  x={lp.x}
                  y={lp.y + dy}
                  textAnchor={textAnchor}
                  fontSize="10.5"
                  fontWeight="600"
                  fill="currentColor"
                  className="text-zinc-700 dark:text-zinc-300"
                >
                  {item.label}
                </text>
                <text
                  x={lp.x}
                  y={lp.y + dy + 12}
                  textAnchor={textAnchor}
                  fontSize="10"
                  fontWeight="700"
                  fill="#d97706"
                  className="dark:fill-amber-400 font-mono"
                >
                  {formatRatingMedia(item.media, 1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
