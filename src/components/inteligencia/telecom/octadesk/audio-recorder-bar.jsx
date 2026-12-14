"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Loader2,
  Mic,
  Pause,
  Send,
  Square,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  blobToBase64,
  formatDurationSeconds,
  formatFileSize,
} from "./octadesk-utils";
import { remuxWebmOpusBlobToOgg } from "./webm-to-ogg-opus";

const MAX_RECORDING_SECONDS = 300; // 5 minutos
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
const WAVEFORM_BARS = 18;
const IDLE_BARS = Array.from({ length: WAVEFORM_BARS }, () => 18);

// Ordem priorizando SEMPRE OGG/Opus (padrão de nota de voz do Octadesk / WhatsApp):
// 1) OGG/Opus nativo (Firefox -> grava direto em audio/ogg com codec Opus)
// 2) WebM/Opus (Chrome / Edge -> grava frames Opus nativos e remuxa para OGG/Opus em JS puro)
// 3) Fallback MP4/AAC apenas para navegadores legados sem suporte algum a Opus no MediaRecorder
const RECORDING_FORMAT_CANDIDATES = [
  {
    recorderMime: "audio/ogg;codecs=opus",
    sendMime: "audio/ogg",
    ext: "ogg",
    needsRemux: false,
  },
  {
    recorderMime: "audio/webm;codecs=opus",
    sendMime: "audio/ogg",
    ext: "ogg",
    needsRemux: true,
  },
  {
    recorderMime: "audio/webm",
    sendMime: "audio/ogg",
    ext: "ogg",
    needsRemux: true,
  },
  {
    recorderMime: "audio/mp4;codecs=mp4a.40.2",
    sendMime: "audio/mp4",
    ext: "m4a",
    needsRemux: false,
  },
  {
    recorderMime: "audio/mp4",
    sendMime: "audio/mp4",
    ext: "m4a",
    needsRemux: false,
  },
];

function selectBestAudioFormat() {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function"
  ) {
    return {
      recorderMime: "",
      sendMime: "audio/ogg",
      ext: "ogg",
      needsRemux: true,
    };
  }

  for (const candidate of RECORDING_FORMAT_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.recorderMime)) {
        return candidate;
      }
    } catch {
      // ignora formato não suportado
    }
  }

  return {
    recorderMime: "",
    sendMime: "audio/ogg",
    ext: "ogg",
    needsRemux: true,
  };
}

function buildAudioFileName(ext) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
    now.getDate()
  )}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `audio-${stamp}.${ext || "ogg"}`;
}

export function AudioRecorderBar({
  isInternalMode = false,
  sending = false,
  onCancel,
  onSendAudio,
}) {
  const [phase, setPhase] = useState("starting"); // "starting" | "recording" | "paused" | "preview"
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [bars, setBars] = useState(IDLE_BARS);
  const [recordedPreview, setRecordedPreview] = useState(null); // { blob, objectUrl, mimeType, ext, size, duration }
  const [processingSend, setProcessingSend] = useState(false);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const timerRef = useRef(null);
  const formatRef = useRef({
    recorderMime: "",
    sendMime: "audio/ogg",
    ext: "ogg",
    needsRemux: true,
  });
  const stopIntentRef = useRef("preview"); // "preview" | "send" | "cancel"
  const elapsedRef = useRef(0);
  const objectUrlRef = useRef("");
  const onSendAudioRef = useRef(onSendAudio);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onSendAudioRef.current = onSendAudio;
  }, [onSendAudio]);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  const stopHardware = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignora
        }
      });
      streamRef.current = null;
    }
  }, []);

  const revokePreviewUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = "";
    }
  }, []);

  const dispatchBlob = useCallback(async (blob, sendMime, ext) => {
    if (!blob || blob.size === 0) {
      toast.error("O áudio gravado ficou vazio. Tente gravar novamente.");
      onCancelRef.current?.();
      return;
    }
    if (blob.size > MAX_AUDIO_BYTES) {
      toast.error("O áudio gravado excede o limite de 10 MB.");
      return;
    }

    setProcessingSend(true);
    try {
      const base64 = await blobToBase64(blob);
      const ok = await onSendAudioRef.current?.({
        name: buildAudioFileName(ext),
        base64,
        mimeType: sendMime,
      });
      if (ok) {
        revokePreviewUrl();
      }
    } catch {
      toast.error("Não foi possível preparar o áudio para envio.");
    } finally {
      setProcessingSend(false);
    }
  }, [revokePreviewUrl]);

  const finishRecording = useCallback((intent) => {
    stopIntentRef.current = intent;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        stopHardware();
        if (intent === "cancel") onCancelRef.current?.();
      }
    } else {
      stopHardware();
      if (intent === "cancel") {
        revokePreviewUrl();
        onCancelRef.current?.();
      }
    }
  }, [revokePreviewUrl, stopHardware]);

  // Inicia captura do microfone ao abrir a barra de gravação
  useEffect(() => {
    let isCancelled = false;

    async function startRecording() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        toast.error("Gravação de áudio não suportada", {
          description:
            "Seu navegador ou contexto atual não permite acesso ao microfone.",
        });
        onCancelRef.current?.();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        if (isCancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const chosenFormat = selectBestAudioFormat();
        formatRef.current = chosenFormat;
        chunksRef.current = [];
        elapsedRef.current = 0;

        const recorderOptions = chosenFormat.recorderMime
          ? {
              mimeType: chosenFormat.recorderMime,
              audioBitsPerSecond: 48000,
            }
          : { audioBitsPerSecond: 48000 };

        const recorder = new MediaRecorder(stream, recorderOptions);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = async () => {
          stopHardware();
          const intent = stopIntentRef.current;
          if (intent === "cancel" || isCancelled) {
            chunksRef.current = [];
            return;
          }

          const actualRecorderMime = (
            recorder.mimeType ||
            chosenFormat.recorderMime ||
            ""
          ).toLowerCase();
          const rawBlob = new Blob(chunksRef.current, {
            type: actualRecorderMime || "audio/webm",
          });
          chunksRef.current = [];

          if (rawBlob.size === 0) {
            toast.error("Nenhum áudio capturado. Tente novamente.");
            onCancelRef.current?.();
            return;
          }

          let finalBlob = rawBlob;
          let finalMime = chosenFormat.sendMime || "audio/ogg";
          let finalExt = chosenFormat.ext || "ogg";

          const shouldRemuxToOgg =
            actualRecorderMime.includes("webm") ||
            (chosenFormat.needsRemux &&
              !actualRecorderMime.includes("ogg") &&
              !actualRecorderMime.includes("mp4"));

          if (shouldRemuxToOgg) {
            if (intent === "send") setProcessingSend(true);
            try {
              finalBlob = await remuxWebmOpusBlobToOgg(rawBlob);
              finalMime = "audio/ogg";
              finalExt = "ogg";
            } catch (remuxErr) {
              if (!isCancelled) {
                setProcessingSend(false);
                toast.error("Não foi possível converter o áudio para OGG/Opus.", {
                  description:
                    remuxErr?.message ||
                    "Tente gravar novamente em um navegador com suporte a Opus.",
                });
                onCancelRef.current?.();
              }
              return;
            }
          } else if (
            actualRecorderMime.includes("ogg") ||
            actualRecorderMime.includes("opus")
          ) {
            finalBlob = new Blob([rawBlob], { type: "audio/ogg" });
            finalMime = "audio/ogg";
            finalExt = "ogg";
          } else if (actualRecorderMime.includes("mp4")) {
            finalMime = "audio/mp4";
            finalExt = "m4a";
          }

          if (isCancelled) return;

          if (intent === "send") {
            await dispatchBlob(finalBlob, finalMime, finalExt);
            return;
          }

          revokePreviewUrl();
          const url = URL.createObjectURL(finalBlob);
          objectUrlRef.current = url;
          setRecordedPreview({
            blob: finalBlob,
            objectUrl: url,
            mimeType: finalMime,
            ext: finalExt,
            size: finalBlob.size,
            duration: elapsedRef.current,
          });
          setBars(IDLE_BARS);
          setPhase("preview");
        };

        // Visualizador de nível sonoro em tempo real (Web Audio AnalyserNode)
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            audioCtxRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            analyser.smoothingTimeConstant = 0.72;
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            let lastFrameMs = 0;

            const animateWaveform = (ts) => {
              if (isCancelled || !streamRef.current) return;
              if (ts - lastFrameMs > 75) {
                lastFrameMs = ts;
                if (mediaRecorderRef.current?.state === "recording") {
                  analyser.getByteFrequencyData(dataArray);
                  const nextBars = [];
                  for (let i = 0; i < WAVEFORM_BARS; i += 1) {
                    const binIdx = Math.min(
                      dataArray.length - 1,
                      Math.floor((i * dataArray.length) / WAVEFORM_BARS)
                    );
                    const normalized = dataArray[binIdx] / 255;
                    nextBars.push(Math.max(16, Math.round(normalized * 100)));
                  }
                  setBars(nextBars);
                } else {
                  setBars(IDLE_BARS);
                }
              }
              rafRef.current = requestAnimationFrame(animateWaveform);
            };
            rafRef.current = requestAnimationFrame(animateWaveform);
          }
        } catch {
          // Visualizador é opcional; gravação segue normalmente sem ele
        }

        recorder.start(250);
        setPhase("recording");

        timerRef.current = setInterval(() => {
          if (mediaRecorderRef.current?.state !== "recording") return;
          elapsedRef.current += 1;
          setElapsedSeconds(elapsedRef.current);
          if (elapsedRef.current >= MAX_RECORDING_SECONDS) {
            toast.info("Limite de 5 minutos atingido. Áudio pronto para envio.");
            finishRecording("preview");
          }
        }, 1000);
      } catch (err) {
        if (isCancelled) return;
        stopHardware();
        const isDenied =
          err?.name === "NotAllowedError" ||
          err?.name === "PermissionDeniedError";
        const isNotFound = err?.name === "NotFoundError";
        toast.error(
          isDenied
            ? "Permissão do microfone negada"
            : isNotFound
              ? "Nenhum microfone encontrado"
              : "Não foi possível iniciar a gravação",
          {
            description: isDenied
              ? "Libere o acesso ao microfone no cadeado da barra de endereços."
              : isNotFound
                ? "Conecte um microfone e tente novamente."
                : "Verifique o dispositivo de áudio do sistema.",
          }
        );
        onCancelRef.current?.();
      }
    }

    startRecording();

    return () => {
      isCancelled = true;
      stopIntentRef.current = "cancel";
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // ignora
        }
      }
      stopHardware();
      revokePreviewUrl();
    };
  }, [dispatchBlob, finishRecording, revokePreviewUrl, stopHardware]);

  const handleTogglePause = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    try {
      if (recorder.state === "recording" && typeof recorder.pause === "function") {
        recorder.pause();
        setPhase("paused");
        setBars(IDLE_BARS);
      } else if (
        recorder.state === "paused" &&
        typeof recorder.resume === "function"
      ) {
        recorder.resume();
        setPhase("recording");
      }
    } catch {
      // alguns navegadores não suportam pause/resume
    }
  };

  const handleDiscard = () => {
    finishRecording("cancel");
    revokePreviewUrl();
    onCancel?.();
  };

  const handleSendFromPreview = async () => {
    if (!recordedPreview || sending || processingSend) return;
    await dispatchBlob(
      recordedPreview.blob,
      recordedPreview.mimeType,
      recordedPreview.ext
    );
  };

  const isBusy = sending || processingSend;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16 }}
      className={cn(
        "flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-xl border px-3 py-2",
        isInternalMode
          ? "border-amber-400/60 bg-white dark:border-amber-500/40 dark:bg-zinc-950"
          : "border-blue-500/35 bg-blue-50/50 dark:border-blue-500/35 dark:bg-zinc-900/90"
      )}
    >
      {/* Descartar */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={isBusy}
        onClick={handleDiscard}
        aria-label="Descartar gravação"
        title="Descartar gravação"
        className="h-8.5 w-8.5 shrink-0 text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/15"
      >
        <Trash2 className="h-4 w-4" />
      </Button>

      {phase === "preview" && recordedPreview ? (
        <>
          <div className="flex flex-1 min-w-0 items-center gap-2.5">
            <audio
              controls
              src={recordedPreview.objectUrl}
              className="h-8.5 flex-1 min-w-[160px]"
            />
            <span className="hidden sm:inline shrink-0 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {formatDurationSeconds(recordedPreview.duration)} &bull;{" "}
              {formatFileSize(recordedPreview.size)}
              {recordedPreview.ext === "ogg" ? " • Opus" : ""}
            </span>
          </div>

          <Button
            type="button"
            disabled={isBusy}
            onClick={handleSendFromPreview}
            className={cn(
              "h-9 shrink-0 px-4 text-xs font-semibold",
              isInternalMode
                ? "bg-amber-500 text-zinc-950 hover:bg-amber-600 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400"
                : "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
            )}
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">Enviar áudio</span>
          </Button>
        </>
      ) : (
        <>
          {/* Indicador de gravação + timer + barras de áudio em tempo real */}
          <div className="flex flex-1 min-w-0 items-center gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <span className="relative flex h-2.5 w-2.5">
                {phase === "recording" && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                )}
                <span
                  className={cn(
                    "relative inline-flex h-2.5 w-2.5 rounded-full",
                    phase === "paused" ? "bg-amber-500" : "bg-red-500"
                  )}
                />
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {phase === "starting"
                  ? "Iniciando..."
                  : formatDurationSeconds(elapsedSeconds)}
              </span>
            </div>

            <div
              aria-hidden="true"
              className="flex h-7 flex-1 items-center gap-1 overflow-hidden px-1"
            >
              {bars.map((heightPct, idx) => (
                <span
                  key={idx}
                  style={{ height: `${heightPct}%` }}
                  className={cn(
                    "w-1 flex-1 rounded-full transition-[height] duration-75",
                    phase === "paused"
                      ? "bg-amber-400/70 dark:bg-amber-500/60"
                      : isInternalMode
                        ? "bg-amber-500 dark:bg-amber-400"
                        : "bg-blue-500 dark:bg-blue-400"
                  )}
                />
              ))}
            </div>
          </div>

          {/* Controles da gravação: Pausar/Retomar, Parar para ouvir, Enviar direto */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={isBusy || phase === "starting"}
              onClick={handleTogglePause}
              aria-label={
                phase === "paused" ? "Retomar gravação" : "Pausar gravação"
              }
              title={phase === "paused" ? "Retomar" : "Pausar"}
              className="h-8.5 w-8.5"
            >
              {phase === "paused" ? (
                <Mic className="h-3.5 w-3.5 text-red-500" />
              ) : (
                <Pause className="h-3.5 w-3.5 text-zinc-700 dark:text-zinc-300" />
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={isBusy || phase === "starting"}
              onClick={() => finishRecording("preview")}
              aria-label="Parar e ouvir áudio antes de enviar"
              title="Parar e ouvir antes de enviar"
              className="h-8.5 w-8.5"
            >
              <Square className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            </Button>

            <Button
              type="button"
              disabled={isBusy || phase === "starting"}
              onClick={() => finishRecording("send")}
              className={cn(
                "h-8.5 px-3.5 text-xs font-semibold",
                isInternalMode
                  ? "bg-amber-500 text-zinc-950 hover:bg-amber-600 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400"
                  : "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
              )}
            >
              {isBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Enviar</span>
            </Button>
          </div>
        </>
      )}
    </motion.div>
  );
}
