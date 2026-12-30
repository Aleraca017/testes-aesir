"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Loader2,
  Move,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AVATAR_OUTPUT_SIZE } from "@/lib/conta";
import { cn } from "@/lib/utils";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.05;

function computeCropMetrics({ naturalSize, viewportSize, rotation, zoom }) {
  const w = naturalSize.width;
  const h = naturalSize.height;
  if (!w || !h || !viewportSize) return null;

  const swapped = rotation % 180 !== 0;
  const effW = swapped ? h : w;
  const effH = swapped ? w : h;

  const baseScale = Math.max(viewportSize / effW, viewportSize / effH);
  const scale = baseScale * zoom;
  const dispW = effW * scale;
  const dispH = effH * scale;
  const maxOffsetX = Math.max(0, (dispW - viewportSize) / 2);
  const maxOffsetY = Math.max(0, (dispH - viewportSize) / 2);

  return {
    w,
    h,
    effW,
    effH,
    baseScale,
    scale,
    dispW,
    dispH,
    maxOffsetX,
    maxOffsetY,
  };
}

function clampOffset(offset, metrics) {
  if (!metrics) return { x: 0, y: 0 };
  return {
    x: Math.min(metrics.maxOffsetX, Math.max(-metrics.maxOffsetX, offset.x)),
    y: Math.min(metrics.maxOffsetY, Math.max(-metrics.maxOffsetY, offset.y)),
  };
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

export function AvatarCropDialog({
  open,
  imageSrc,
  fileName,
  saving = false,
  confirmLabel = "Salvar avatar",
  savingLabel = "Salvando avatar...",
  onClose,
  onConfirm,
}) {
  const cropBoxRef = useRef(null);
  const imgRef = useRef(null);
  const dragStateRef = useRef(null);

  const [viewportSize, setViewportSize] = useState(280);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [imgError, setImgError] = useState(false);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Mede o viewport quadrado de recorte com precisão para manter preview 1:1 com o canvas
  useEffect(() => {
    const el = cropBoxRef.current;
    if (!el || !open) return undefined;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setViewportSize(Math.round(rect.width));
      }
    };

    updateSize();
    if (typeof ResizeObserver === "undefined") return undefined;

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);

  // Fecha com ESC quando não estiver salvando
  useEscapeToClose(Boolean(open), () => onClose?.(), {
    enabled: !saving && !exporting,
  });

  const metrics = useMemo(
    () =>
      computeCropMetrics({
        naturalSize,
        viewportSize,
        rotation,
        zoom,
      }),
    [naturalSize, viewportSize, rotation, zoom]
  );

  const clampedOffset = useMemo(
    () => clampOffset(offset, metrics),
    [offset, metrics]
  );

  const imgReady = naturalSize.width > 0 && naturalSize.height > 0 && !imgError;

  const applyZoom = useCallback(
    (nextZoomRaw) => {
      const nextZoom = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, Number(nextZoomRaw.toFixed(2)))
      );
      setZoom((prevZoom) => {
        if (nextZoom === prevZoom) return prevZoom;
        const nextMetrics = computeCropMetrics({
          naturalSize,
          viewportSize,
          rotation,
          zoom: nextZoom,
        });
        const ratio = nextZoom / prevZoom;
        setOffset((prevOffset) =>
          clampOffset(
            { x: prevOffset.x * ratio, y: prevOffset.y * ratio },
            nextMetrics
          )
        );
        return nextZoom;
      });
    },
    [naturalSize, viewportSize, rotation]
  );

  const handleRotate = () => {
    const nextRotation = (rotation + 90) % 360;
    const nextMetrics = computeCropMetrics({
      naturalSize,
      viewportSize,
      rotation: nextRotation,
      zoom,
    });
    setRotation(nextRotation);
    setOffset((prev) =>
      clampOffset({ x: -prev.y, y: prev.x }, nextMetrics)
    );
  };

  const handleReset = () => {
    setZoom(MIN_ZOOM);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e) => {
    if (!imgReady || saving || exporting) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") {
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffset: clampedOffset,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset(
      clampOffset(
        {
          x: drag.startOffset.x + dx,
          y: drag.startOffset.y + dy,
        },
        metrics
      )
    );
  };

  const handlePointerEnd = (e) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setIsDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handleWheel = (e) => {
    if (!imgReady || saving || exporting) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    applyZoom(zoom + delta);
  };

  const handleViewportKeyDown = (e) => {
    if (!imgReady || saving || exporting) return;
    const step = 10;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setOffset((prev) => clampOffset({ x: prev.x - step, y: prev.y }, metrics));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setOffset((prev) => clampOffset({ x: prev.x + step, y: prev.y }, metrics));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOffset((prev) => clampOffset({ x: prev.x, y: prev.y - step }, metrics));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOffset((prev) => clampOffset({ x: prev.x, y: prev.y + step }, metrics));
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      applyZoom(zoom + ZOOM_STEP * 2);
    } else if (e.key === "-") {
      e.preventDefault();
      applyZoom(zoom - ZOOM_STEP * 2);
    }
  };

  const handleConfirm = async () => {
    if (!imgReady || !metrics || !imgRef.current || saving || exporting) return;
    setExporting(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_OUTPUT_SIZE;
      canvas.height = AVATAR_OUTPUT_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("CONTEXT_UNAVAILABLE");
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const ratio = AVATAR_OUTPUT_SIZE / viewportSize;
      ctx.save();
      ctx.translate(
        AVATAR_OUTPUT_SIZE / 2 + clampedOffset.x * ratio,
        AVATAR_OUTPUT_SIZE / 2 + clampedOffset.y * ratio
      );
      ctx.rotate((rotation * Math.PI) / 180);
      const drawW = metrics.w * metrics.scale * ratio;
      const drawH = metrics.h * metrics.scale * ratio;
      ctx.drawImage(imgRef.current, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      let blob = await canvasToBlob(canvas, "image/webp", 0.9);
      if (!blob || blob.type !== "image/webp") {
        blob = await canvasToBlob(canvas, "image/png");
      }
      if (!blob) {
        throw new Error("EXPORT_FAILED");
      }

      await onConfirm?.(blob);
    } finally {
      setExporting(false);
    }
  };

  const busy = saving || exporting;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (!busy) onClose?.();
            }}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-crop-dialog-title"
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
          >
            {/* Cabeçalho */}
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200/80 px-6 py-4 dark:border-zinc-800/80">
              <div>
                <h2
                  id="avatar-crop-dialog-title"
                  className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
                >
                  Ajustar foto do avatar
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-[340px]">
                  {fileName
                    ? `Enquadre "${fileName}" antes de salvar.`
                    : "Arraste e aplique zoom para enquadrar sua foto."}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => onClose?.()}
                aria-label="Fechar janela de recorte"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Área de Crop */}
            <div className="flex flex-col items-center gap-5 px-6 py-6">
              <div
                ref={cropBoxRef}
                tabIndex={0}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onWheel={handleWheel}
                onKeyDown={handleViewportKeyDown}
                aria-label="Área de recorte da foto. Use arraste ou setas para posicionar."
                className={cn(
                  "relative h-[280px] w-[280px] sm:h-[320px] sm:w-[320px] overflow-hidden rounded-2xl border border-zinc-300 bg-zinc-950 select-none touch-none focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:border-zinc-700 dark:focus:ring-zinc-300",
                  imgReady && !busy
                    ? isDragging
                      ? "cursor-grabbing"
                      : "cursor-grab"
                    : "cursor-default"
                )}
              >
                {/* Fundo xadrez sutil para imagens com transparência */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      "linear-gradient(45deg, #27272a 25%, transparent 25%), linear-gradient(-45deg, #27272a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #27272a 75%), linear-gradient(-45deg, transparent 75%, #27272a 75%)",
                    backgroundSize: "16px 16px",
                    backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                  }}
                />

                {imageSrc && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    ref={imgRef}
                    src={imageSrc}
                    alt="Pré-visualização do recorte do avatar"
                    draggable={false}
                    onLoad={(e) => {
                      const target = e.currentTarget;
                      setImgError(false);
                      setNaturalSize({
                        width: target.naturalWidth || 0,
                        height: target.naturalHeight || 0,
                      });
                    }}
                    onError={() => setImgError(true)}
                    style={
                      metrics
                        ? {
                            width: `${metrics.w * metrics.scale}px`,
                            height: `${metrics.h * metrics.scale}px`,
                            maxWidth: "none",
                            maxHeight: "none",
                            left: "50%",
                            top: "50%",
                            transform: `translate(-50%, -50%) translate(${clampedOffset.x}px, ${clampedOffset.y}px) rotate(${rotation}deg)`,
                          }
                        : { opacity: 0 }
                    }
                    className="pointer-events-none absolute select-none"
                  />
                )}

                {!imgReady && !imgError && (
                  <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/80 text-zinc-400">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                )}

                {imgError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/90 px-6 text-center text-xs text-red-400">
                    <span>Não foi possível carregar a imagem selecionada.</span>
                  </div>
                )}

                {/* Guia visual: máscara circular para mostrar enquadramento + grade ao arrastar */}
                {imgReady && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                  >
                    <div
                      className="absolute inset-2 rounded-full border border-white/60 transition-opacity"
                      style={{
                        boxShadow: "0 0 0 9999px rgba(9, 9, 11, 0.48)",
                      }}
                    />
                    <div
                      className={cn(
                        "absolute inset-0 grid grid-cols-3 grid-rows-3 transition-opacity duration-150",
                        isDragging ? "opacity-45" : "opacity-0"
                      )}
                    >
                      <span className="border-r border-b border-white/50" />
                      <span className="border-r border-b border-white/50" />
                      <span className="border-b border-white/50" />
                      <span className="border-r border-b border-white/50" />
                      <span className="border-r border-b border-white/50" />
                      <span className="border-b border-white/50" />
                      <span className="border-r border-white/50" />
                      <span className="border-r border-white/50" />
                      <span />
                    </div>
                  </div>
                )}

                {/* Dica discreta */}
                {imgReady && (
                  <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-xs">
                    <Move className="h-3 w-3" />
                    Arraste para ajustar
                  </div>
                )}
              </div>

              {/* Controles de Zoom e Rotação */}
              <div className="w-full space-y-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!imgReady || busy || zoom <= MIN_ZOOM}
                    onClick={() => applyZoom(zoom - 0.15)}
                    aria-label="Diminuir zoom"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>

                  <input
                    type="range"
                    min={MIN_ZOOM}
                    max={MAX_ZOOM}
                    step={0.01}
                    value={zoom}
                    disabled={!imgReady || busy}
                    onChange={(e) => applyZoom(parseFloat(e.target.value))}
                    aria-label="Zoom do recorte"
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-zinc-200 accent-zinc-900 dark:bg-zinc-800 dark:accent-zinc-100"
                  />

                  <button
                    type="button"
                    disabled={!imgReady || busy || zoom >= MAX_ZOOM}
                    onClick={() => applyZoom(zoom + 0.15)}
                    aria-label="Aumentar zoom"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>

                  <span className="w-11 text-right font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {zoom.toFixed(1)}x
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!imgReady || busy}
                      onClick={handleRotate}
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      Girar 90°
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!imgReady || busy}
                      onClick={handleReset}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Resetar
                    </Button>
                  </div>

                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Saída {AVATAR_OUTPUT_SIZE}×{AVATAR_OUTPUT_SIZE}px
                  </span>
                </div>
              </div>
            </div>

            {/* Rodapé */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 border-t border-zinc-200/80 bg-zinc-50/70 px-6 py-4 dark:border-zinc-800/80 dark:bg-zinc-900/40">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => onClose?.()}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={!imgReady || busy}
                onClick={handleConfirm}
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {savingLabel}
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    {confirmLabel}
                  </>
                )}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
